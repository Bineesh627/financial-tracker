"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { loanSummary } from "@/lib/calc";
import { fmtDate, money, pct, todayISO } from "@/lib/format";
import { LOAN_STATUSES, type Loan } from "@/lib/types";
import { Badge, Card, Confirm, DataTable, Empty, ExportMenu, Field, Input, PageHeader, Progress, Select, Sheet, statusTone, type Col } from "@/components/ui";
import { AccountSelect, MethodSelect, num } from "@/components/pickers";

type Row = Loan & ReturnType<typeof loanSummary>;

export default function LoansPage() {
  const { db, insert, update, remove } = useStore();
  const { canWrite } = useAuth();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Loan | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const all: Row[] = useMemo(() => db.loans.map((l) => ({ ...l, ...loanSummary(l, db.loan_repayments) })), [db.loans, db.loan_repayments]);
  const rows = all.filter((r) => (!status || r.status === status) && (!q || r.borrower_name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => b.overdue - a.overdue || (a.loan_date < b.loan_date ? 1 : -1));
  const tot = all.reduce((t, r) => ({ p: t.p + r.principal, r: t.r + r.repaid, o: t.o + r.outstanding }), { p: 0, r: 0, o: 0 });
  const open = all.find((r) => r.id === openId) ?? null;

  const cols: Col<Row>[] = [
    { key: "b", header: "Borrower", primary: true, render: (r) => <div><p className="font-medium">{r.borrower_name}</p><p className="text-xs text-muted">{r.purpose || "—"}</p></div> },
    { key: "d", header: "Loan date", render: (r) => fmtDate(r.loan_date) },
    { key: "p", header: "Principal", align: "right", render: (r) => money(r.principal) },
    { key: "r", header: "Repaid", align: "right", render: (r) => <span className="text-aqua">{money(r.repaid)}</span> },
    { key: "o", header: "Outstanding", align: "right", render: (r) => <span className="font-medium">{money(r.outstanding)}</span> },
    { key: "e", header: "Expected by", render: (r) => fmtDate(r.expected_date) },
    { key: "v", header: "Overdue", render: (r) => r.overdue ? <Badge tone="bad">{r.overdue} days</Badge> : "—" },
    { key: "s", header: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
  ];

  return (
    <div>
      <PageHeader title="Receivable" subtitle="Money you’ve lent out. Status follows repayments, and a loan is only settled when nothing is left to pay."
        actions={<>
          <ExportMenu table={() => ({
            title: "Receivable",
            columns: ["Borrower", "Contact", "Loan date", "Principal", "Repaid", "Outstanding", "Interest %", "Expected by", "Overdue days", "Status"],
            rows: rows.map((r) => [r.borrower_name, r.contact_number ?? "", r.loan_date, r.principal, r.repaid, r.outstanding, r.interest_rate, r.expected_date ?? "", r.overdue, r.status]),
          })} />
          {canWrite && <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add loan</button>}
        </>} />

      <div className="mb-4 grid grid-cols-3 gap-3">
        <Card className="p-3.5"><p className="text-xs text-muted">Lent</p><p className="num text-lg font-semibold">{money(tot.p)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Repaid</p><p className="num text-lg font-semibold text-aqua">{money(tot.r)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Outstanding</p><p className="num text-lg font-semibold text-amber">{money(tot.o)}</p></Card>
      </div>

      <Card>
        <div className="mb-4 grid gap-2 sm:grid-cols-2">
          <Input placeholder="Search borrower" aria-label="Search borrower" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{LOAN_STATUSES.map((s) => <option key={s}>{s}</option>)}</Select>
        </div>
        <DataTable rows={rows} cols={cols} onRowClick={(r) => setOpenId(r.id)} empty={<Empty title="No loans recorded" hint="Add a loan to track who owes you and how much." />} />
      </Card>

      {editing && <LoanForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSave={async (v) => { editing === "new" ? await insert("loans", v) : await update("loans", editing.id, v); setEditing(null); }} />}
      {open && <RepaymentSheet loan={open} canWrite={canWrite} onClose={() => setOpenId(null)} onEdit={() => { setEditing(open); setOpenId(null); }}
        onDelete={async () => { await remove("loans", open.id); setOpenId(null); }} />}
    </div>
  );
}

function LoanForm({ initial, onClose, onSave }: { initial: Loan | null; onClose: () => void; onSave: (v: Omit<Loan, "id">) => Promise<void> }) {
  const [f, setF] = useState({
    borrower_name: initial?.borrower_name ?? "", contact_number: initial?.contact_number ?? "", loan_date: initial?.loan_date ?? todayISO(),
    amount: String(initial?.amount ?? ""), expected_date: initial?.expected_date ?? "", interest_rate: String(initial?.interest_rate ?? 0),
    purpose: initial?.purpose ?? "", account_id: initial?.account_id ?? (null as string | null),
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const valid = f.borrower_name.trim() && num(f.amount) > 0 && f.account_id;
  return (
    <Sheet open onClose={onClose} title={initial ? "Edit loan" : "Add loan"}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!valid} onClick={() => onSave({
          borrower_name: f.borrower_name.trim(), contact_number: f.contact_number, loan_date: f.loan_date, amount: num(f.amount),
          expected_date: f.expected_date || null, interest_rate: num(f.interest_rate), purpose: f.purpose, status: initial?.status ?? "Pending", account_id: f.account_id,
        })}>Save loan</button></>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Borrower’s name"><Input value={f.borrower_name} onChange={(e) => set("borrower_name", e.target.value)} /></Field>
        <Field label="Contact number"><Input type="tel" value={f.contact_number} onChange={(e) => set("contact_number", e.target.value)} /></Field>
        <Field label="Loan date"><Input type="date" value={f.loan_date} onChange={(e) => set("loan_date", e.target.value)} /></Field>
        <Field label="Loan amount (₹)"><Input type="number" inputMode="decimal" min="0" value={f.amount} onChange={(e) => set("amount", e.target.value)} /></Field>
        <Field label="Expected repayment date"><Input type="date" value={f.expected_date} onChange={(e) => set("expected_date", e.target.value)} /></Field>
        <Field label="Interest rate (% per year)"><Input type="number" inputMode="decimal" min="0" step="0.1" value={f.interest_rate} onChange={(e) => set("interest_rate", e.target.value)} /></Field>
        <Field label="Paid out from"><AccountSelect value={f.account_id} onChange={(v) => set("account_id", v)} required /></Field>
        <Field label="Purpose"><Input value={f.purpose} onChange={(e) => set("purpose", e.target.value)} /></Field>
      </div>
    </Sheet>
  );
}

function RepaymentSheet({ loan, canWrite, onClose, onEdit, onDelete }: { loan: Row; canWrite: boolean; onClose: () => void; onEdit: () => void; onDelete: () => Promise<void> }) {
  const { db, insert, update, remove } = useStore();
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [p, setP] = useState({ payment_date: todayISO(), amount: "", method: "UPI", account_id: null as string | null, reference: "" });
  const reps = db.loan_repayments.filter((r) => r.loan_id === loan.id).sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1));
  const amt = num(p.amount);
  const tooMuch = amt > loan.outstanding + 0.001;

  // keep stored status in step with repayments
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (loan.status !== db.loans.find((l) => l.id === loan.id)?.status) update("loans", loan.id, { status: loan.status });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loan.status]);

  return (
    <Sheet open onClose={onClose} title={loan.borrower_name}
      footer={canWrite ? <>
        <button className="btn-danger" onClick={() => setConfirm(true)}><Trash2 size={15} /> Delete</button>
        <button className="btn-ghost" onClick={onEdit}>Edit details</button>
        {loan.outstanding > 0 && <button className="btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Log repayment</button>}
      </> : undefined}>
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-ink/70 p-2.5"><p className="text-xs text-muted">Principal</p><p className="num text-sm font-semibold">{money(loan.principal)}</p></div>
        <div className="rounded-xl bg-ink/70 p-2.5"><p className="text-xs text-muted">Repaid</p><p className="num text-sm font-semibold text-aqua">{money(loan.repaid)}</p></div>
        <div className="rounded-xl bg-ink/70 p-2.5"><p className="text-xs text-muted">Outstanding</p><p className="num text-sm font-semibold text-amber">{money(loan.outstanding)}</p></div>
      </div>
      <Progress value={(loan.repaid / loan.principal) * 100} tone="aqua" />
      <p className="mb-4 mt-1 text-xs text-muted">{pct((loan.repaid / loan.principal) * 100, 0)} repaid · {loan.contact_number || "No contact number"} · <Badge tone={statusTone(loan.status)}>{loan.status}</Badge>{loan.overdue > 0 && <> <Badge tone="bad">{loan.overdue} days overdue</Badge></>}</p>

      {adding && (
        <div className="mb-4 space-y-3 rounded-xl border border-violet/30 bg-violet/5 p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Repayment date"><Input type="date" value={p.payment_date} onChange={(e) => setP({ ...p, payment_date: e.target.value })} /></Field>
            <Field label="Amount (₹)" hint={`Up to ${money(loan.outstanding)}`}><Input type="number" inputMode="decimal" min="0" value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} /></Field>
            <Field label="Payment method"><MethodSelect value={p.method} onChange={(v) => setP({ ...p, method: v })} /></Field>
            <Field label="Received into"><AccountSelect value={p.account_id} onChange={(v) => setP({ ...p, account_id: v })} required /></Field>
          </div>
          {tooMuch && <p role="alert" className="text-xs text-coral">That is more than the outstanding balance of {money(loan.outstanding)}.</p>}
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
            <button className="btn-primary" disabled={amt <= 0 || tooMuch || !p.account_id} onClick={async () => {
              await insert("loan_repayments", { loan_id: loan.id, payment_date: p.payment_date, amount: amt, method: p.method, account_id: p.account_id, reference: p.reference });
              setAdding(false); setP({ ...p, amount: "" });
            }}>Save repayment</button>
          </div>
        </div>
      )}

      <h3 className="mb-2 text-sm font-medium text-muted">Repayment history</h3>
      {reps.length ? (
        <ul className="divide-y divide-edge/50">
          {reps.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div><p className="num font-medium text-aqua">{money(r.amount)}</p>
                <p className="text-xs text-muted">{fmtDate(r.payment_date)} · {r.method} · {db.accounts.find((a) => a.id === r.account_id)?.name ?? "No account"}</p></div>
              {canWrite && <button className="btn-ghost !min-h-[34px] !px-2" aria-label="Delete repayment" onClick={() => remove("loan_repayments", r.id)}><Trash2 size={14} /></button>}
            </li>
          ))}
        </ul>
      ) : <Empty title="No repayments yet" />}
      <Confirm open={confirm} onClose={() => setConfirm(false)} onConfirm={onDelete} title="Delete this loan?" message="Its repayment history is deleted too, and account balances change to match." />
    </Sheet>
  );
}
