"use client";

import { useMemo, useState } from "react";
import { CalendarClock, Check, MessageCircle, Phone } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { followUpState, incomeSummary, type FollowUpState } from "@/lib/calc";
import { cn, fmtDate, money, telLink, todayISO, waLink } from "@/lib/format";
import type { FollowUp } from "@/lib/types";
import { Badge, Card, Empty } from "@/components/ui";
import { CompleteFollowUp, ScheduleFollowUp } from "@/components/followups";
import { SectionBar } from "@/components/crm/section-bar";


type Kind = "all" | "lead" | "payment";

export function FollowUpsView({ goTo }: { goTo: (tab: string) => void }) {
  const { db } = useStore();
  const { canWrite } = useAuth();
  const [kind, setKind] = useState<Kind>("all");
  const [completing, setCompleting] = useState<FollowUp | null>(null);
  const [rescheduling, setRescheduling] = useState<FollowUp | null>(null);
  const today = todayISO();

  const rows = useMemo(() => db.follow_ups
    .filter((f) => kind === "all" || (kind === "lead" ? !!f.lead_id : !!f.income_id))
    .map((f) => {
      const lead = db.leads.find((l) => l.id === f.lead_id);
      const inc = db.incomes.find((i) => i.id === f.income_id);
      const client = db.contacts.find((c) => c.id === inc?.client_id);
      const remaining = inc ? incomeSummary(inc, db.income_payments).remaining : 0;
      const phone = lead?.phone ?? client?.phone;
      const who = lead ? lead.name : client?.name ?? "Unknown client";
      const what = lead ? lead.interest || "Lead" : `${inc?.project_name ?? "Payment"} · ${money(remaining)} pending`;
      const msg = lead
        ? `Hi ${lead.name.split(" ")[0]}, following up on ${lead.interest || "our conversation"}.`
        : `Hi ${who.split(" ")[0]}, a gentle reminder about the pending ${money(remaining)} for ${inc?.project_name ?? "our project"}. Could you share when I can expect it?`;
      return { f, who, what, phone, wa: waLink(phone, msg), tel: telLink(phone), state: followUpState(f, today), isLead: !!lead };
    }), [db, kind, today]);

  const groups: { key: FollowUpState; title: string; tone: "bad" | "warn" | "neutral" }[] = [
    { key: "overdue", title: "Overdue", tone: "bad" },
    { key: "today", title: "Today", tone: "warn" },
    { key: "upcoming", title: "Upcoming", tone: "neutral" },
  ];
  const by = (s: FollowUpState) => rows.filter((r) => r.state === s).sort((a, b) => (a.f.due_date < b.f.due_date ? -1 : 1));
  const done = rows.filter((r) => r.state === "done").sort((a, b) => ((a.f.done_date ?? "") < (b.f.done_date ?? "") ? 1 : -1)).slice(0, 15);
  const openCount = rows.filter((r) => r.state !== "done").length;

  return (
    <div>
      <SectionBar subtitle="Everyone you need to contact, in date order. Lead and payment reminders live together here." />

      <div role="tablist" aria-label="Show" className="mb-4 inline-flex gap-1 rounded-xl border border-edge bg-ink/70 p-1">
        {([["all", "Everything"], ["lead", "Leads"], ["payment", "Payments"]] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
            className={cn("min-h-[36px] rounded-lg px-4 text-sm", kind === k ? "bg-violet text-void" : "text-muted hover:text-text")}>{label}</button>
        ))}
      </div>

      {openCount === 0 && (
        <Empty title="You’re all caught up" hint="Schedule follow-ups from a lead, or from Pending Payments when a client is late."
          action={<div className="flex gap-2"><button className="btn-ghost" onClick={() => goTo("leads")}>Open leads</button><button className="btn-ghost" onClick={() => goTo("pending")}>Pending payments</button></div>} />
      )}

      <div className="space-y-5">
        {groups.map((g) => {
          const items = by(g.key);
          if (!items.length) return null;
          return (
            <section key={g.key} aria-label={g.title}>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-medium">{g.title} <Badge tone={g.tone}>{items.length}</Badge></h2>
              <Card className="p-0">
                <ul className="divide-y divide-edge/50">
                  {items.map((r) => (
                    <li key={r.f.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-medium">{r.who} <Badge tone={r.isLead ? "info" : "warn"}>{r.isLead ? "Lead" : "Payment"}</Badge></p>
                        <p className="truncate text-sm text-muted">{r.what}</p>
                        <p className="mt-1 text-sm">{r.f.note || "Follow up"}</p>
                        <p className={cn("mt-1 text-xs", g.key === "overdue" ? "text-coral" : "text-muted")}>{r.f.channel} · {g.key === "today" ? "Today" : fmtDate(r.f.due_date)}</p>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        {r.wa && <a className="btn-ghost !min-h-[36px] !px-3" href={r.wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${r.who}`}><MessageCircle size={15} /></a>}
                        {r.tel && <a className="btn-ghost !min-h-[36px] !px-3" href={r.tel} aria-label={`Call ${r.who}`}><Phone size={15} /></a>}
                        {canWrite && <>
                          <button className="btn-ghost !min-h-[36px]" onClick={() => setRescheduling(r.f)}><CalendarClock size={15} /> Reschedule</button>
                          <button className="btn-primary !min-h-[36px]" onClick={() => setCompleting(r.f)}><Check size={15} /> Done</button>
                        </>}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          );
        })}

        {done.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm text-muted">Recently completed ({done.length})</summary>
            <Card className="mt-2 p-0">
              <ul className="divide-y divide-edge/50">
                {done.map((r) => (
                  <li key={r.f.id} className="p-4 text-sm">
                    <p className="font-medium">{r.who} <span className="font-normal text-muted">· {r.what}</span></p>
                    <p className="text-xs text-muted">{r.f.channel} · {fmtDate(r.f.done_date)}{r.f.outcome ? ` · ${r.f.outcome}` : ""}</p>
                  </li>
                ))}
              </ul>
            </Card>
          </details>
        )}
      </div>

      {completing && <CompleteFollowUp followUp={completing} onClose={() => setCompleting(null)} />}
      {rescheduling && (
        <ScheduleFollowUp existing={rescheduling} target={rescheduling.lead_id ? { lead_id: rescheduling.lead_id } : { income_id: rescheduling.income_id! }} onClose={() => setRescheduling(null)} />
      )}
    </div>
  );
}
