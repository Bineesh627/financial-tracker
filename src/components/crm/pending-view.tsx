"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, MessageCircle, Phone } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { AGE_BUCKETS, pendingPayments, type AgeBucket } from "@/lib/calc";
import { cn, fmtDate, money, moneyShort, telLink, todayISO, waLink } from "@/lib/format";
import { Badge, Card, Empty, ExportMenu, Select } from "@/components/ui";
import { ScheduleFollowUp } from "@/components/followups";
import { SectionBar } from "@/components/crm/section-bar";


const BUCKET_TONE: Record<AgeBucket, string> = {
  "Not due yet": "text-text", "1–30 days late": "text-amber", "31–60 days late": "text-coral", "60+ days late": "text-coral",
};

export function PendingView() {
  const { db } = useStore();
  const { canWrite } = useAuth();
  const [bucket, setBucket] = useState<string>("");
  const [scheduling, setScheduling] = useState<{ income_id: string; suggestion: string } | null>(null);

  const all = useMemo(() => pendingPayments(db), [db]);
  const rows = all.filter((r) => !bucket || r.bucket === bucket);
  const total = all.reduce((s, r) => s + r.remaining, 0);

  // group by client, biggest total first
  const groups = useMemo(() => {
    const m = new Map<string, { name: string; phone?: string; items: typeof rows; total: number; worst: number }>();
    for (const r of rows) {
      const key = r.client?.id ?? "none";
      const g = m.get(key) ?? { name: r.client?.name ?? "No client assigned", phone: r.client?.phone, items: [], total: 0, worst: 0 };
      g.items.push(r); g.total += r.remaining; g.worst = Math.max(g.worst, r.daysLate);
      m.set(key, g);
    }
    return Array.from(m.values()).sort((a, b) => b.worst - a.worst || b.total - a.total);
  }, [rows]);

  const reminder = (name: string, items: typeof rows) => {
    const first = name.split(" ")[0];
    if (items.length === 1) return `Hi ${first}, a gentle reminder about the pending ${money(items[0].remaining)} for ${items[0].income.project_name}. Could you share when I can expect it?`;
    return `Hi ${first}, a gentle reminder about these pending payments:\n${items.map((i) => `• ${i.income.project_name}: ${money(i.remaining)}`).join("\n")}\nTotal: ${money(items.reduce((s, i) => s + i.remaining, 0))}. Could you share when I can expect it?`;
  };

  return (
    <div>
      <SectionBar subtitle="Money clients still owe you for confirmed work, oldest first. Work marked “Upcoming / Possible” isn’t counted here." actions={<ExportMenu table={() => ({
          title: "Pending payments",
          columns: ["Client", "Project", "Due date", "Agreed", "Received", "Pending", "Days late", "Ageing", "Next follow-up"],
          rows: all.map((r) => [r.client?.name ?? "", r.income.project_name, r.income.due_date ?? "", r.income.agreed_value, r.received, r.remaining, r.daysLate, r.bucket, r.next?.due_date ?? ""]),
        })} />} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="col-span-2 p-3.5 lg:col-span-1"><p className="text-xs text-muted">Total pending</p><p className="num text-xl font-semibold text-amber">{money(total)}</p><p className="text-xs text-muted">{all.length} records</p></Card>
        {AGE_BUCKETS.map((b) => {
          const sum = all.filter((r) => r.bucket === b).reduce((s, r) => s + r.remaining, 0);
          return (
            <button key={b} onClick={() => setBucket(bucket === b ? "" : b)} aria-pressed={bucket === b}
              className={cn("glass p-3.5 text-left transition", bucket === b && "border-violet shadow-glow")}>
              <p className="text-xs text-muted">{b}</p>
              <p className={cn("num text-lg font-semibold", BUCKET_TONE[b])}>{moneyShort(sum)}</p>
            </button>
          );
        })}
      </div>

      <div className="mb-4 max-w-xs sm:hidden">
        <Select aria-label="Filter by ageing" value={bucket} onChange={(e) => setBucket(e.target.value)}>
          <option value="">All ageing</option>{AGE_BUCKETS.map((b) => <option key={b}>{b}</option>)}
        </Select>
      </div>

      {groups.length === 0 && <Empty title={bucket ? `Nothing ${bucket.toLowerCase()}` : "No pending payments"} hint="When a client owes you money, it shows up here." />}

      <div className="space-y-4">
        {groups.map((g) => {
          const wa = waLink(g.phone, reminder(g.name, g.items));
          const tel = telLink(g.phone);
          return (
            <Card key={g.name} className="p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge/60 p-4">
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold">{g.name}</p>
                  <p className="text-sm text-muted">Owes <span className="num font-medium text-amber">{money(g.total)}</span> across {g.items.length} {g.items.length === 1 ? "record" : "records"}</p>
                </div>
                <div className="flex gap-2">
                  {wa ? <a className="btn-ghost !min-h-[36px]" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> Remind on WhatsApp</a>
                    : <span className="self-center text-xs text-muted">No phone number saved</span>}
                  {tel && <a className="btn-ghost !min-h-[36px] !px-3" href={tel} aria-label={`Call ${g.name}`}><Phone size={15} /></a>}
                </div>
              </div>
              <ul className="divide-y divide-edge/50">
                {g.items.map((r) => (
                  <li key={r.income.id} className="grid gap-3 p-4 md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-center">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{r.income.project_name}</p>
                      <p className="text-xs text-muted">{r.income.income_type} · {money(r.received)} of {money(r.income.agreed_value)} paid</p>
                    </div>
                    <div>
                      <p className="num font-semibold">{money(r.remaining)}</p>
                      <p className="text-xs text-muted">Due {fmtDate(r.income.due_date)}</p>
                      {r.daysLate > 0 ? <Badge tone={r.daysLate > 30 ? "bad" : "warn"}>{r.daysLate} days late</Badge> : <Badge tone="neutral">Not late</Badge>}
                    </div>
                    <div className="text-xs text-muted">
                      <p>Last contact: {r.last ? `${fmtDate(r.last.done_date)}${r.last.outcome ? ` · ${r.last.outcome}` : ""}` : "none yet"}</p>
                      <p className={cn(r.next ? (r.next.due_date < todayISO() ? "text-coral" : "") : "text-amber")}>
                        {r.next ? `Next: ${r.next.channel} ${fmtDate(r.next.due_date)}` : "No follow-up planned"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canWrite && <button className="btn-ghost !min-h-[36px]" onClick={() => setScheduling({ income_id: r.income.id, suggestion: `Ask when ${money(r.remaining)} for ${r.income.project_name} will be paid` })}><CalendarClock size={15} /> Follow up</button>}
                      <Link className="btn-primary !min-h-[36px]" href={`/income?open=${r.income.id}`}>Log payment</Link>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>

      {scheduling && <ScheduleFollowUp target={{ income_id: scheduling.income_id }} suggestion={scheduling.suggestion} onClose={() => setScheduling(null)} />}
    </div>
  );
}
