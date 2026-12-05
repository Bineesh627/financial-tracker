"use client";

import { useMemo, useState } from "react";
import { CalendarClock, MessageCircle, Phone, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { followUpState } from "@/lib/calc";
import { cn, fmtDate, money, moneyShort, telLink, todayISO, waLink } from "@/lib/format";
import { LEAD_SOURCES, LEAD_STAGES, type Lead, type LeadStage } from "@/lib/types";
import { Badge, Card, Confirm, Empty, Field, Input, Select, Sheet, Textarea } from "@/components/ui";
import { CompleteFollowUp, ScheduleFollowUp } from "@/components/followups";
import { num } from "@/components/pickers";
import { SectionBar } from "@/components/crm/section-bar";


const STAGE_TONE: Record<LeadStage, "neutral" | "info" | "warn" | "good" | "bad"> = {
  New: "neutral", Contacted: "info", "Proposal Sent": "info", Negotiation: "warn", Won: "good", Lost: "bad",
};
const OPEN: LeadStage[] = ["New", "Contacted", "Proposal Sent", "Negotiation"];

export function LeadsView() {
  const { db, insert, update } = useStore();
  const { canWrite } = useAuth();
  const [editing, setEditing] = useState<Lead | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<LeadStage>("New");
  const [q, setQ] = useState("");

  const today = todayISO();
  const leads = useMemo(() => db.leads.filter((l) => !q || `${l.name} ${l.company ?? ""} ${l.interest}`.toLowerCase().includes(q.toLowerCase())), [db.leads, q]);
  const nextFor = (id: string) => db.follow_ups.filter((f) => f.lead_id === id && !f.done).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))[0];

  const open = db.leads.filter((l) => OPEN.includes(l.stage));
  const pipeline = open.reduce((s, l) => s + l.expected_value, 0);
  const won = db.leads.filter((l) => l.stage === "Won").reduce((s, l) => s + l.expected_value, 0);
  const decided = db.leads.filter((l) => l.stage === "Won" || l.stage === "Lost").length;
  const winRate = decided ? (db.leads.filter((l) => l.stage === "Won").length / decided) * 100 : 0;
  const due = db.follow_ups.filter((f) => f.lead_id && !f.done && f.due_date <= today).length;
  const current = db.leads.find((l) => l.id === openId) ?? null;

  const LeadCard = ({ l }: { l: Lead }) => {
    const nf = nextFor(l.id);
    const st = nf ? followUpState(nf, today) : null;
    return (
      <button onClick={() => setOpenId(l.id)} className="w-full rounded-xl border border-edge/70 bg-ink/60 p-3.5 text-left transition hover:border-violet/50 hover:bg-violet/5">
        <p className="truncate font-medium">{l.name}</p>
        <p className="truncate text-xs text-muted">{l.company || "No company"} · {l.interest || "No project yet"}</p>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="num text-sm font-semibold">{money(l.expected_value)}</span>
          <span className="text-xs text-muted">{l.source}</span>
        </div>
        {nf ? (
          <div className="mt-2"><Badge tone={st === "overdue" ? "bad" : st === "today" ? "warn" : "neutral"}>
            {st === "overdue" ? `Overdue · ${nf.channel}` : st === "today" ? `Today · ${nf.channel}` : `${nf.channel} · ${fmtDate(nf.due_date).slice(0, 6)}`}
          </Badge></div>
        ) : OPEN.includes(l.stage) ? <div className="mt-2"><Badge tone="warn">No follow-up planned</Badge></div> : null}
      </button>
    );
  };

  return (
    <div>
      <SectionBar subtitle="People who might hire you. Move each one through the stages, and always keep a follow-up planned." actions={canWrite ? <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add lead</button> : undefined} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5"><p className="text-xs text-muted">Open leads</p><p className="num text-lg font-semibold">{open.length}</p><p className="text-xs text-muted">{moneyShort(pipeline)} potential</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Follow-ups due</p><p className={cn("num text-lg font-semibold", due && "text-amber")}>{due}</p><p className="text-xs text-muted">today or overdue</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Won so far</p><p className="num text-lg font-semibold text-aqua">{moneyShort(won)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Win rate</p><p className="num text-lg font-semibold">{winRate.toFixed(0)}%</p><p className="text-xs text-muted">of decided leads</p></Card>
      </div>

      <Input className="mb-4 sm:max-w-sm" placeholder="Search name, company or project" aria-label="Search leads" value={q} onChange={(e) => setQ(e.target.value)} />

      {/* wide screens: board */}
      <div className="hidden gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-5">
        {(["New", "Contacted", "Proposal Sent", "Negotiation", "Won"] as LeadStage[]).map((s) => {
          const items = leads.filter((l) => l.stage === s);
          return (
            <section key={s} aria-label={s} className="min-w-[210px] rounded-2xl border border-edge/60 bg-panel/40 p-2.5">
              <div className="mb-2 flex items-center justify-between px-1.5">
                <h2 className="text-sm font-medium">{s}</h2>
                <span className="num text-xs text-muted">{items.length} · {moneyShort(items.reduce((t, l) => t + l.expected_value, 0))}</span>
              </div>
              <div className="space-y-2">{items.length ? items.map((l) => <LeadCard key={l.id} l={l} />) : <p className="px-2 py-6 text-center text-xs text-muted">Nothing here</p>}</div>
            </section>
          );
        })}
      </div>
      {leads.some((l) => l.stage === "Lost") && (
        <details className="mt-3 hidden lg:block">
          <summary className="cursor-pointer text-sm text-muted">Lost leads ({leads.filter((l) => l.stage === "Lost").length})</summary>
          <div className="mt-2 grid grid-cols-3 gap-2">{leads.filter((l) => l.stage === "Lost").map((l) => <LeadCard key={l.id} l={l} />)}</div>
        </details>
      )}

      {/* phones and tablets: one stage at a time */}
      <div className="lg:hidden">
        <div role="tablist" aria-label="Stage" className="-mx-4 mb-3 overflow-x-auto px-4">
          <div className="inline-flex gap-1 rounded-xl border border-edge bg-ink/70 p-1">
            {LEAD_STAGES.map((s) => (
              <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)}
                className={cn("min-h-[36px] whitespace-nowrap rounded-lg px-3 text-sm", tab === s ? "bg-violet text-void" : "text-muted")}>
                {s} <span className="num text-xs opacity-80">{leads.filter((l) => l.stage === s).length}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {leads.filter((l) => l.stage === tab).map((l) => <LeadCard key={l.id} l={l} />)}
        </div>
        {!leads.some((l) => l.stage === tab) && <Empty title={`No leads in ${tab}`} hint={tab === "New" ? "Add a lead to start your pipeline." : "Move a lead here from its details."} />}
      </div>

      {editing && <LeadForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSave={async (v) => {
          if (editing === "new") {
            const created = await insert("leads", v);
            // every new lead gets a first follow-up so nothing is forgotten
            await insert("follow_ups", { lead_id: created.id, income_id: null, due_date: todayISO(), channel: "Call", note: "First contact", done: false });
          } else await update("leads", editing.id, v);
          setEditing(null);
        }} />}
      {current && <LeadSheet lead={current} canWrite={canWrite} onClose={() => setOpenId(null)} onEdit={() => { setEditing(current); setOpenId(null); }} />}
    </div>
  );
}

function LeadForm({ initial, onClose, onSave }: { initial: Lead | null; onClose: () => void; onSave: (v: Omit<Lead, "id">) => Promise<void> }) {
  const [f, setF] = useState({
    name: initial?.name ?? "", company: initial?.company ?? "", phone: initial?.phone ?? "", email: initial?.email ?? "",
    source: initial?.source ?? "Referral", interest: initial?.interest ?? "", expected_value: String(initial?.expected_value ?? ""), notes: initial?.notes ?? "",
  });
  const set = <K extends keyof typeof f>(k: K, v: string) => setF((p) => ({ ...p, [k]: v }));
  return (
    <Sheet open onClose={onClose} title={initial ? "Edit lead" : "Add lead"}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!f.name.trim()} onClick={() => onSave({
          ...f, name: f.name.trim(), expected_value: num(f.expected_value), stage: initial?.stage ?? "New",
          created_date: initial?.created_date ?? todayISO(), lost_reason: initial?.lost_reason, converted_client_id: initial?.converted_client_id,
        })}>Save lead</button></>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Contact name"><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Company"><Input value={f.company} onChange={(e) => set("company", e.target.value)} /></Field>
        <Field label="Phone / WhatsApp"><Input type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="What do they want?"><Input value={f.interest} onChange={(e) => set("interest", e.target.value)} placeholder="e.g. Brand website" /></Field>
        <Field label="Expected value (₹)"><Input type="number" inputMode="decimal" min="0" value={f.expected_value} onChange={(e) => set("expected_value", e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Where did they come from?"><Select value={f.source} onChange={(e) => set("source", e.target.value)}>{LEAD_SOURCES.map((s) => <option key={s}>{s}</option>)}</Select></Field></div>
        <div className="sm:col-span-2"><Field label="Notes"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field></div>
      </div>
    </Sheet>
  );
}

function LeadSheet({ lead, canWrite, onClose, onEdit }: { lead: Lead; canWrite: boolean; onClose: () => void; onEdit: () => void }) {
  const { db, insert, update, remove } = useStore();
  const [scheduling, setScheduling] = useState(false);
  const [completing, setCompleting] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [lost, setLost] = useState<string | null>(null);        // text of the "why lost" box when open
  const [mkIncome, setMkIncome] = useState(lead.expected_value > 0);
  const [dueDate, setDueDate] = useState("");

  const fus = db.follow_ups.filter((f) => f.lead_id === lead.id).sort((a, b) => (a.due_date < b.due_date ? 1 : -1));
  const pending = fus.filter((f) => !f.done).sort((a, b) => (a.due_date < b.due_date ? -1 : 1));
  const history = fus.filter((f) => f.done);
  const wa = waLink(lead.phone, `Hi ${lead.name.split(" ")[0]}, following up on ${lead.interest || "our chat"}.`);
  const tel = telLink(lead.phone);
  const client = db.contacts.find((c) => c.id === lead.converted_client_id);

  async function closeOpenFollowUps(stage: LeadStage) {
    await Promise.all(pending.map((f) => update("follow_ups", f.id, { done: true, done_date: todayISO(), outcome: `Lead marked ${stage}` })));
  }

  async function changeStage(s: LeadStage) {
    if (s === lead.stage) return;
    if (s === "Lost") return setLost("");
    await update("leads", lead.id, { stage: s, lost_reason: undefined });
    if (s === "Won") await closeOpenFollowUps(s);
  }

  async function createClient() {
    const c = await insert("contacts", { name: lead.company || lead.name, kind: "Client", phone: lead.phone, email: lead.email, notes: `Converted from lead ${lead.name}` });
    await update("leads", lead.id, { converted_client_id: c.id });
    if (mkIncome && lead.expected_value > 0) {
      await insert("incomes", {
        client_id: c.id, project_name: lead.interest || `${lead.name} project`, income_type: "Project Installment",
        agreed_value: lead.expected_value, due_date: dueDate || null, status: "Fully Unpaid", notes: "Created from a won lead",
      });
    }
  }

  return (
    <Sheet open onClose={onClose} title={lead.name}
      footer={canWrite ? <>
        <button className="btn-danger" onClick={() => setConfirm(true)}><Trash2 size={15} /> Delete</button>
        <button className="btn-ghost" onClick={onEdit}>Edit</button>
        {OPEN.includes(lead.stage) && <button className="btn-primary" onClick={() => setScheduling(true)}><CalendarClock size={16} /> Schedule follow-up</button>}
      </> : undefined}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone={STAGE_TONE[lead.stage]}>{lead.stage}</Badge>
        <span className="num text-sm font-semibold">{money(lead.expected_value)}</span>
        <span className="text-xs text-muted">{lead.source} · added {fmtDate(lead.created_date)}</span>
      </div>
      <p className="text-sm">{lead.company ? `${lead.company} · ` : ""}{lead.interest || "No project described"}</p>
      {lead.notes && <p className="mt-1 text-sm text-muted">{lead.notes}</p>}
      {lead.stage === "Lost" && lead.lost_reason && <p className="mt-2 rounded-xl border border-coral/30 bg-coral/10 p-2.5 text-sm text-coral">Lost: {lead.lost_reason}</p>}
      {client && <p className="mt-2 rounded-xl border border-aqua/30 bg-aqua/10 p-2.5 text-sm text-aqua">Now a client: {client.name}</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        {wa ? <a className="btn-ghost !min-h-[36px]" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> WhatsApp</a> : null}
        {tel ? <a className="btn-ghost !min-h-[36px]" href={tel}><Phone size={15} /> Call</a> : null}
        {!wa && !tel && <span className="text-xs text-muted">Add a phone number to message or call from here.</span>}
      </div>

      {canWrite && (
        <div className="mt-4">
          <Field label="Move to stage">
            <Select value={lead.stage} onChange={(e) => changeStage(e.target.value as LeadStage)}>{LEAD_STAGES.map((s) => <option key={s}>{s}</option>)}</Select>
          </Field>
        </div>
      )}

      {lost !== null && (
        <div className="mt-3 space-y-2 rounded-xl border border-coral/30 bg-coral/5 p-3.5">
          <Field label="Why was this lead lost?"><Input value={lost} onChange={(e) => setLost(e.target.value)} placeholder="e.g. Budget too low" /></Field>
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setLost(null)}>Cancel</button>
            <button className="btn-danger" disabled={!lost.trim()} onClick={async () => { await update("leads", lead.id, { stage: "Lost", lost_reason: lost.trim() }); await closeOpenFollowUps("Lost"); setLost(null); }}>Mark as lost</button>
          </div>
        </div>
      )}

      {lead.stage === "Won" && !lead.converted_client_id && canWrite && (
        <div className="mt-3 space-y-3 rounded-xl border border-aqua/30 bg-aqua/5 p-3.5">
          <p className="text-sm font-medium text-aqua">You won this lead. Turn it into a client?</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-violet" checked={mkIncome} onChange={(e) => setMkIncome(e.target.checked)} /> Also create an income record for {money(lead.expected_value)}</label>
          {mkIncome && <Field label="Payment due date (optional)"><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>}
          <button className="btn-primary" onClick={createClient}>Create client{mkIncome ? " and income" : ""}</button>
        </div>
      )}

      <h3 className="mb-2 mt-5 text-sm font-medium text-muted">Next follow-ups</h3>
      {pending.length ? (
        <ul className="divide-y divide-edge/50">
          {pending.map((f) => {
            const st = followUpState(f);
            return (
              <li key={f.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0"><p className="truncate">{f.note || "Follow up"}</p>
                  <p className="text-xs text-muted"><Badge tone={st === "overdue" ? "bad" : st === "today" ? "warn" : "neutral"}>{st === "overdue" ? "Overdue" : st === "today" ? "Today" : fmtDate(f.due_date)}</Badge> {f.channel}</p></div>
                {canWrite && <button className="btn-ghost !min-h-[34px]" onClick={() => setCompleting(f.id)}>Done</button>}
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-muted">{OPEN.includes(lead.stage) ? "Nothing planned. Schedule one so this lead doesn’t go cold." : "No open follow-ups."}</p>}

      {history.length > 0 && (<>
        <h3 className="mb-2 mt-5 text-sm font-medium text-muted">History</h3>
        <ul className="divide-y divide-edge/50">
          {history.map((f) => (
            <li key={f.id} className="py-2.5 text-sm"><p>{f.note}</p>
              <p className="text-xs text-muted">{f.channel} · {fmtDate(f.done_date)}{f.outcome ? ` · ${f.outcome}` : ""}</p></li>
          ))}
        </ul></>)}

      {scheduling && <ScheduleFollowUp target={{ lead_id: lead.id }} onClose={() => setScheduling(false)} />}
      {completing && <CompleteFollowUp followUp={fus.find((f) => f.id === completing)!} onClose={() => setCompleting(null)} />}
      <Confirm open={confirm} onClose={() => setConfirm(false)} onConfirm={async () => { await remove("leads", lead.id); onClose(); }} title="Delete this lead?" message="Its follow-ups are deleted too. If you only lost the deal, move it to Lost instead so you keep the history." />
    </Sheet>
  );
}
