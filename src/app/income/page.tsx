"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { derivedIncomeStatus, incomeSummary } from "@/lib/calc";
import { fmtDate, money, pct, todayISO } from "@/lib/format";
import { INCOME_TYPES, PAYMENT_STATUSES, type Income, type IncomeType, type PaymentStatus } from "@/lib/types";
import {
  Badge, Card, Confirm, DataTable, Empty, ExportMenu, Field, Input, PageHeader, Progress, Select, Sheet, Textarea,
  statusTone, type Col,
} from "@/components/ui";
import { AccountSelect, MethodSelect, num } from "@/components/pickers";

type Row = Income & { received: number; remaining: number; completion: number; shown: PaymentStatus; client: string };

export default function IncomePage() {
  const { db, insert, update, remove } = useStore();
  const { canWrite } = useAuth();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [editing, setEditing] = useState<Income | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const rows: Row[] = useMemo(() => db.incomes.map((i) => {
    const s = incomeSummary(i, db.income_payments);
    return { ...i, ...s, shown: derivedIncomeStatus(i, s.received), client: db.contacts.find((c) => c.id === i.client_id)?.name ?? "—" };
  }).filter((r) =>
    (!status || r.shown === status) && (!type || r.income_type === type) &&
    (!q || `${r.project_name} ${r.client}`.toLowerCase().includes(q.toLowerCase())),
  ).sort((a, b) => ((a.due_date ?? "9") < (b.due_date ?? "9") ? -1 : 1)), [db, q, status, type]);

  const totals = rows.reduce((t, r) => ({ agreed: t.agreed + r.agreed_value, received: t.received + r.received, remaining: t.remaining + r.remaining }), { agreed: 0, received: 0, remaining: 0 });
  const open = rows.find((r) => r.id === openId) ?? null;

  // links such as /income?open=<id> (from Pending Payments) jump straight to that record
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("open");
    if (id) setOpenId(id);
  }, []);

  const cols: Col<Row>[] = [
    { key: "p", header: "Project", primary: true, render: (r) => <div><p className="font-medium">{r.project_name}</p><p className="text-xs text-muted">{r.client}</p></div> },
    { key: "t", header: "Type", render: (r) => r.income_type },
    { key: "a", header: "Agreed", align: "right", render: (r) => money(r.agreed_value) },
    { key: "r", header: "Received", align: "right", render: (r) => <span className="text-aqua">{money(r.received)}</span> },
    { key: "b", header: "Remaining", align: "right", render: (r) => money(r.remaining) },
    { key: "c", header: "Progress", render: (r) => <div className="w-28"><Progress value={r.completion} tone="aqua" /><span className="text-xs text-muted">{pct(r.completion, 0)}</span></div> },
    { key: "d", header: "Due", render: (r) => fmtDate(r.due_date) },
    { key: "s", header: "Status", render: (r) => <Badge tone={statusTone(r.shown)}>{r.shown}</Badge> },
  ];

  return (
    <div>
      <PageHeader
        title="Income & Receivables"
        subtitle="Record what you’ve agreed to earn, then log each payment as it lands. Totals and status update on their own."
        actions={<>
          <ExportMenu table={() => ({
            title: "Income and receivables",
            columns: ["Project", "Client", "Type", "Agreed", "Received", "Remaining", "Completion %", "Due date", "Status"],
            rows: rows.map((r) => [r.project_name, r.client, r.income_type, r.agreed_value, r.received, r.remaining, Math.round(r.completion), r.due_date ?? "", r.shown]),
          })} />
          {canWrite && <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add income</button>}
        </>}
      />

      <div className="mb-4 grid grid-cols-3 gap-3">
        <Card className="p-3.5"><p className="text-xs text-muted">Agreed</p><p className="num text-lg font-semibold">{money(totals.agreed)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Received</p><p className="num text-lg font-semibold text-aqua">{money(totals.received)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Remaining</p><p className="num text-lg font-semibold text-amber">{money(totals.remaining)}</p></Card>
      </div>

      <Card>
        <div className="mb-4 grid gap-2 sm:grid-cols-3">
          <Input placeholder="Search project or client" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>{PAYMENT_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </Select>
          <Select aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All income types</option>{INCOME_TYPES.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </div>
        <DataTable rows={rows} cols={cols} onRowClick={(r) => setOpenId(r.id)}
          empty={<Empty title="No income records match" hint="Add an income record to start tracking what clients owe you." />} />
      </Card>

      {editing && <IncomeForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSave={async (v) => { editing === "new" ? await insert("incomes", v) : await update("incomes", editing.id, v); setEditing(null); }} />}

      {open && (
        <PaymentsSheet
          income={open}
          onClose={() => setOpenId(null)}
          onEdit={() => { setEditing(open); setOpenId(null); }}
          onDelete={async () => { await remove("incomes", open.id); setOpenId(null); }}
          canWrite={canWrite}
          syncStatus={async (id: string) => {
            // status follows the money, so recompute after any payment change
            const inc = db.incomes.find((i) => i.id === id)!;
            const received = db.income_payments.filter((p) => p.income_id === id).reduce((s, p) => s + p.amount, 0);
            await update("incomes", id, { status: derivedIncomeStatus(inc, received) });
          }}
        />
      )}
    </div>
  );
}

/** Paid and Partial are worked out from logged payments, so only these three are chosen by hand. */
const MANUAL_STAGES: { value: PaymentStatus; label: string }[] = [
  { value: "Fully Unpaid", label: "Confirmed, waiting for payment" },
  { value: "Upcoming / Possible", label: "Upcoming / Possible (not confirmed yet)" },
  { value: "Pending Clearance", label: "Pending clearance (sent, not received yet)" },
];
const NEW_CLIENT = "__new__";

function IncomeForm({ initial, onClose, onSave }: { initial: Income | null; onClose: () => void; onSave: (v: Omit<Income, "id">) => Promise<void> }) {
  const { db, insert } = useStore();
  const [f, setF] = useState({
    client_id: initial?.client_id ?? "", project_name: initial?.project_name ?? "", income_type: (initial?.income_type ?? "Project Installment") as IncomeType,
    agreed_value: String(initial?.agreed_value ?? ""), due_date: initial?.due_date ?? "",
    stage: (initial?.status === "Upcoming / Possible" || initial?.status === "Pending Clearance" ? initial.status : "Fully Unpaid") as PaymentStatus,
    notes: initial?.notes ?? "", new_name: "", new_phone: "",
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const adding = f.client_id === NEW_CLIENT;
  const valid = f.project_name.trim() && num(f.agreed_value) > 0 && (!adding || f.new_name.trim());
  const typeHint: Record<string, string> = {
    "Project Installment": "A part-payment of a bigger project.", "Final Milestone": "The last payment that completes a project.",
    "Monthly Retainer": "A fixed amount every month.", "Hourly Gig": "Paid by the hour.", "Passive / Royalty": "Money that arrives without new work.", Other: "Anything else.",
  };

  return (
    <Sheet open onClose={onClose} title={initial ? "Edit income" : "Add income"}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!valid || busy} onClick={async () => {
          setBusy(true);
          let client_id: string | null = f.client_id || null;
          if (adding) {
            const c = await insert("contacts", { name: f.new_name.trim(), kind: "Client", phone: f.new_phone.trim() || undefined });
            client_id = c.id;
          }
          await onSave({
            client_id, project_name: f.project_name.trim(), income_type: f.income_type,
            agreed_value: num(f.agreed_value), due_date: f.due_date || null, status: f.stage, notes: f.notes,
          });
        }}>Save income</button>
      </>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Client">
          <Select value={f.client_id} onChange={(e) => set("client_id", e.target.value)}>
            <option value="">No client</option>
            {db.contacts.filter((c) => c.kind === "Client").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value={NEW_CLIENT}>＋ Add a new client…</option>
          </Select>
        </Field>
        <Field label="Project name"><Input value={f.project_name} onChange={(e) => set("project_name", e.target.value)} /></Field>
        {adding && (
          <div className="grid gap-3.5 rounded-xl border border-violet/30 bg-violet/5 p-3.5 sm:col-span-2 sm:grid-cols-2">
            <Field label="New client name"><Input value={f.new_name} onChange={(e) => set("new_name", e.target.value)} /></Field>
            <Field label="Phone / WhatsApp" hint="Used for payment reminders."><Input type="tel" value={f.new_phone} onChange={(e) => set("new_phone", e.target.value)} /></Field>
          </div>
        )}
        <Field label="Income type" hint={typeHint[f.income_type]}>
          <Select value={f.income_type} onChange={(e) => set("income_type", e.target.value as IncomeType)}>{INCOME_TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
        </Field>
        <Field label="Total agreed value (₹)" hint="The full amount the client will pay."><Input type="number" inputMode="decimal" min="0" value={f.agreed_value} onChange={(e) => set("agreed_value", e.target.value)} /></Field>
        <Field label="Payment due date"><Input type="date" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} /></Field>
        <Field label="Where does this stand?" hint="“Partial” and “Fully Paid” appear on their own once you log payments.">
          <Select value={f.stage} onChange={(e) => set("stage", e.target.value as PaymentStatus)}>{MANUAL_STAGES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select>
        </Field>
        <div className="sm:col-span-2"><Field label="Notes"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field></div>
      </div>
    </Sheet>
  );
}

function PaymentsSheet({ income, onClose, onEdit, onDelete, canWrite, syncStatus }: {
  income: Row; onClose: () => void; onEdit: () => void; onDelete: () => Promise<void>; canWrite: boolean; syncStatus: (id: string) => Promise<void>;
}) {
  const { db, insert, remove } = useStore();
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [p, setP] = useState({ payment_date: todayISO(), amount: "", method: "UPI", account_id: null as string | null, reference: "" });
  const payments = db.income_payments.filter((x) => x.income_id === income.id).sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1));
  const amt = num(p.amount);
  const over = amt > income.remaining + 0.001;

  async function add() {
    await insert("income_payments", { income_id: income.id, payment_date: p.payment_date, amount: amt, method: p.method, account_id: p.account_id, reference: p.reference });
    setAdding(false);
    setP({ ...p, amount: "", reference: "" });
  }

  return (
    <Sheet open onClose={onClose} title={income.project_name}
      footer={canWrite ? <>
        <button className="btn-danger" onClick={() => setConfirm(true)}><Trash2 size={15} /> Delete</button>
        <button className="btn-ghost" onClick={onEdit}>Edit details</button>
        <button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Log payment</button>
      </> : undefined}>
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-ink/70 p-2.5"><p className="text-xs text-muted">Agreed</p><p className="num text-sm font-semibold">{money(income.agreed_value)}</p></div>
        <div className="rounded-xl bg-ink/70 p-2.5"><p className="text-xs text-muted">Received</p><p className="num text-sm font-semibold text-aqua">{money(income.received)}</p></div>
        <div className="rounded-xl bg-ink/70 p-2.5"><p className="text-xs text-muted">Remaining</p><p className="num text-sm font-semibold text-amber">{money(income.remaining)}</p></div>
      </div>
      <Progress value={income.completion} tone="aqua" />
      <p className="mb-4 mt-1 text-xs text-muted">{pct(income.completion, 0)} complete · {income.client} · <Badge tone={statusTone(income.shown)}>{income.shown}</Badge></p>

      {adding && (
        <div className="mb-4 space-y-3 rounded-xl border border-violet/30 bg-violet/5 p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Payment date"><Input type="date" value={p.payment_date} onChange={(e) => setP({ ...p, payment_date: e.target.value })} /></Field>
            <Field label="Amount received (₹)"><Input type="number" inputMode="decimal" min="0" value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} /></Field>
            <Field label="Payment method"><MethodSelect value={p.method} onChange={(v) => setP({ ...p, method: v })} /></Field>
            <Field label="Account"><AccountSelect value={p.account_id} onChange={(v) => setP({ ...p, account_id: v })} required /></Field>
            <div className="sm:col-span-2"><Field label="Transaction reference"><Input value={p.reference} onChange={(e) => setP({ ...p, reference: e.target.value })} /></Field></div>
          </div>
          {over && <p className="text-xs text-amber">This is more than the remaining balance. The record will show as fully paid.</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
            <button className="btn-primary" disabled={amt <= 0 || !p.account_id} onClick={async () => { await add(); }}>Save payment</button>
          </div>
        </div>
      )}

      <h3 className="mb-2 text-sm font-medium text-muted">Payment history</h3>
      {payments.length ? (
        <ul className="divide-y divide-edge/50">
          {payments.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="num font-medium text-aqua">{money(x.amount)}</p>
                <p className="truncate text-xs text-muted">{fmtDate(x.payment_date)} · {x.method} · {db.accounts.find((a) => a.id === x.account_id)?.name ?? "No account"}{x.reference ? ` · ${x.reference}` : ""}</p>
              </div>
              {canWrite && <button className="btn-ghost !min-h-[34px] !px-2" aria-label="Delete payment" onClick={async () => { await remove("income_payments", x.id); }}><Trash2 size={14} /></button>}
            </li>
          ))}
        </ul>
      ) : <Empty title="No payments yet" hint="Log a payment when money arrives." />}

      <SyncOnChange id={income.id} count={payments.length} total={income.received} run={syncStatus} />
      <Confirm open={confirm} onClose={() => setConfirm(false)} onConfirm={onDelete} title="Delete this income record?" message="Its payment history goes with it, and account balances will drop by those payments." />
    </Sheet>
  );
}

import { useEffect, useRef } from "react";
/** keeps the stored status aligned with payments after any add or delete */
function SyncOnChange({ id, count, total, run }: { id: string; count: number; total: number; run: (id: string) => Promise<void> }) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    run(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, total]);
  return null;
}
