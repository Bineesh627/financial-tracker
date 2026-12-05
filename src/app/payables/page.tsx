"use client";

import { useMemo, useState } from "react";
import { CalendarClock, ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { payableSummary } from "@/lib/calc";
import { cn, fmtDate, money, todayISO } from "@/lib/format";
import type { Payable, PayablePayment } from "@/lib/types";
import { Badge, Card, Confirm, Empty, Field, Input, PageHeader, Progress, Select, Sheet, Textarea } from "@/components/ui";
import { num } from "@/components/pickers";

const INTEREST_CATEGORY = "Interest & Fees";

export default function PayablesPage() {
  const { db, insert, update, remove } = useStore();
  const { canWrite } = useAuth();
  const [editing, setEditing] = useState<Payable | "new" | null>(null);
  const [paying, setPaying] = useState<Payable | null>(null);
  const [del, setDel] = useState<Payable | null>(null);
  const [delPay, setDelPay] = useState<PayablePayment | null>(null);
  const today = todayISO();

  const acc = (id: string | null | undefined) => db.accounts.find((a) => a.id === id)?.name ?? "—";
  const rows = useMemo(() => db.payables.map((p) => ({ p, s: payableSummary(p, db.payable_payments, today) })), [db.payables, db.payable_payments, today]);
  const active = rows.filter((r) => !r.s.cleared).sort((a, b) => (a.p.due_date ?? "9999") < (b.p.due_date ?? "9999") ? -1 : 1);
  const cleared = rows.filter((r) => r.s.cleared);

  const totalRemaining = active.reduce((t, r) => t + r.s.remaining, 0);
  const totalPaid = rows.reduce((t, r) => t + r.s.principalPaid, 0);
  const totalInterest = rows.reduce((t, r) => t + r.s.interestPaid, 0);
  const upcoming = active.filter((r) => r.p.due_date).slice(0, 3);
  const lateCount = active.filter((r) => r.s.overdue).length;

  async function savePayment(p: Payable, v: { date: string; account_id: string; amount: number; interest: number; notes: string }) {
    let expenseId: string | null = null;
    if (v.interest > 0) {
      // interest is a real expense; make sure its category exists
      if (!db.categories.some((c) => c.kind === "Expense" && c.name === INTEREST_CATEGORY)) {
        await insert("categories", { name: INTEREST_CATEGORY, kind: "Expense", color: "#FF9E64" });
      }
      const kind = db.accounts.find((a) => a.id === v.account_id)?.kind;
      const exp = await insert("expenses", {
        expense_date: v.date, category: INTEREST_CATEGORY, amount: v.interest, method: kind === "Cash Wallet" ? "Cash" : kind === "UPI Account" ? "UPI" : "Bank Transfer",
        account_id: v.account_id, vendor: p.lender_name, notes: `Interest on ${p.lender_name}`, is_bill: false, due_date: null, paid: true,
      });
      expenseId = exp.id;
    }
    try {
      await insert("payable_payments", {
        payable_id: p.id, payment_date: v.date, account_id: v.account_id, amount: v.amount, interest_portion: v.interest,
        notes: v.notes, interest_expense_id: expenseId,
      });
    } catch (e) {
      if (expenseId) await remove("expenses", expenseId); // do not leave an orphan interest expense behind
      throw e;
    }
  }

  async function deletePayment(x: PayablePayment) {
    await remove("payable_payments", x.id);
    if (x.interest_expense_id) await remove("expenses", x.interest_expense_id);
  }

  async function deletePayable(p: Payable) {
    for (const x of db.payable_payments.filter((q) => q.payable_id === p.id)) {
      if (x.interest_expense_id) await remove("expenses", x.interest_expense_id);
    }
    await remove("payables", p.id);
  }

  const DebtCard = ({ p, s }: { p: Payable; s: ReturnType<typeof payableSummary> }) => {
    const pays = db.payable_payments.filter((x) => x.payable_id === p.id).sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1));
    const tone = s.cleared ? "good" : s.overdue ? "bad" : s.daysToDue !== null && s.daysToDue <= 30 ? "warn" : "neutral";
    return (
      <Card key={p.id} className="flex flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-medium">{p.lender_name}</p>
            <p className="truncate text-xs text-muted">
              Borrowed {fmtDate(p.start_date)}{p.interest_rate > 0 ? ` · ${p.interest_rate}% interest` : " · no interest"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Badge tone={tone}>{s.cleared ? "Cleared" : s.overdue ? `${-(s.daysToDue ?? 0)} days late` : s.daysToDue !== null && s.daysToDue <= 30 ? `Due in ${s.daysToDue}d` : "Active"}</Badge>
            {canWrite && <button className="btn-ghost !min-h-[34px] !px-2" aria-label={`Edit ${p.lender_name}`} onClick={() => setEditing(p)}><Pencil size={14} /></button>}
          </div>
        </div>

        <div className="mt-4 flex items-end justify-between gap-2">
          <div><p className="text-xs text-muted">Remaining balance</p><p className={cn("num text-xl font-semibold", s.cleared ? "text-aqua" : "text-amber")}>{money(s.remaining)}</p></div>
          <div className="text-right"><p className="text-xs text-muted">Total borrowed</p><p className="num text-sm font-medium">{money(p.principal)}</p></div>
        </div>
        <div className="mt-2"><Progress value={s.paidPct} tone="aqua" /></div>
        <div className="mt-1.5 flex items-center justify-between text-xs text-muted">
          <span className="num">{s.paidPct.toFixed(s.paidPct > 0 && s.paidPct < 10 ? 1 : 0)}% paid back</span>
          <span className="num">{money(s.principalPaid)} repaid</span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-ink/70 p-2">
            <p className="flex items-center justify-center gap-1 text-xs text-muted"><CalendarClock size={12} /> Target payoff</p>
            <p className="text-sm font-medium">{fmtDate(p.due_date)}</p>
          </div>
          <div className="rounded-xl bg-ink/70 p-2">
            <p className="text-xs text-muted">{p.emi ? "Monthly EMI" : "Suggested monthly"}</p>
            <p className="num text-sm font-semibold">{p.emi ? money(p.emi) : s.cleared || !p.due_date ? "—" : money(s.suggestedMonthly)}</p>
          </div>
        </div>
        {s.interestPaid > 0 && <p className="mt-2 text-xs text-muted">Interest paid so far: <span className="num text-coral">{money(s.interestPaid)}</span></p>}
        {p.notes && <p className="mt-2 line-clamp-2 text-xs text-muted">{p.notes}</p>}

        {pays.length > 0 && (
          <details className="group mt-3">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-xs text-muted hover:text-text">
              <ChevronDown size={14} className="transition group-open:rotate-180" /> Payment history ({pays.length})
            </summary>
            <ul className="mt-2 divide-y divide-edge/50">
              {pays.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <div className="min-w-0">
                    <p><span className="num font-medium">{money(x.amount)}</span> <span className="text-xs text-muted">on {fmtDate(x.payment_date)}</span></p>
                    <p className="truncate text-xs text-muted">
                      {x.interest_portion > 0 ? `${money(x.amount - x.interest_portion)} principal + ${money(x.interest_portion)} interest` : "All principal"} · {acc(x.account_id)}{x.notes ? ` · ${x.notes}` : ""}
                    </p>
                  </div>
                  {canWrite && <button className="btn-ghost !min-h-[32px] !px-2" aria-label="Delete payment" onClick={() => setDelPay(x)}><Trash2 size={14} /></button>}
                </li>
              ))}
            </ul>
          </details>
        )}

        {canWrite && !s.cleared && (
          <div className="mt-auto pt-4"><button className="btn-primary w-full !min-h-[38px]" onClick={() => setPaying(p)}><Plus size={15} /> Record payment</button></div>
        )}
      </Card>
    );
  };

  return (
    <div>
      <PageHeader title="Loans & Payables" subtitle="Money you borrowed and still have to pay back. Repaying principal is not a lifestyle expense; only the interest part counts as one."
        actions={canWrite ? <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add payable</button> : undefined} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5"><p className="text-xs text-muted">Total remaining debt</p><p className="num text-lg font-semibold text-amber">{money(totalRemaining)}</p><p className="text-xs text-muted">{active.length} active {active.length === 1 ? "debt" : "debts"}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Total paid back</p><p className="num text-lg font-semibold text-aqua">{money(totalPaid)}</p><p className="text-xs text-muted">{totalInterest > 0 ? `plus ${money(totalInterest)} interest` : "principal repaid"}</p></Card>
        <Card className="col-span-2 p-3.5">
          <p className="flex items-center gap-2 text-xs text-muted">Upcoming due dates {lateCount > 0 && <Badge tone="bad">{lateCount} overdue</Badge>}</p>
          {upcoming.length === 0 ? <p className="mt-1 text-sm text-muted">Nothing due.</p> : (
            <ul className="mt-1 space-y-1">
              {upcoming.map(({ p, s }) => (
                <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">{p.lender_name}</span>
                  <span className={cn("num shrink-0 text-xs", s.overdue ? "text-coral" : "text-muted")}>{fmtDate(p.due_date)} · {money(s.remaining)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {active.length === 0 ? (
        <Empty title="No debts to pay back" hint="Add money you borrowed from a friend or a bank loan to track what is left."
          action={canWrite ? <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add payable</button> : undefined} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{active.map(({ p, s }) => DebtCard({ p, s }))}</div>
      )}

      {cleared.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-muted">Cleared debts ({cleared.length})</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cleared.map(({ p, s }) => DebtCard({ p, s }))}</div>
        </details>
      )}

      {editing && (
        <PayableForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onDelete={editing !== "new" ? () => { setDel(editing); setEditing(null); } : undefined}
          onSave={async (v) => { editing === "new" ? await insert("payables", v) : await update("payables", editing.id, v); setEditing(null); }} />
      )}
      {paying && (
        <PaymentForm payable={paying} onClose={() => setPaying(null)} onSave={async (v) => { await savePayment(paying, v); setPaying(null); }} />
      )}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={() => del && deletePayable(del)} title={`Delete ${del?.lender_name}?`}
        message="Its payment history and the interest expenses it created are deleted too, and account balances change to match. If you only finished paying it off, leave it: it moves to Cleared on its own." />
      <Confirm open={!!delPay} onClose={() => setDelPay(null)} onConfirm={() => delPay && deletePayment(delPay)} title="Delete this payment?"
        message="The remaining balance goes back up and the account balance is restored. Any interest expense created with it is removed too." />
    </div>
  );
}

function PayableForm({ initial, onClose, onSave, onDelete }: {
  initial: Payable | null; onClose: () => void; onSave: (v: Omit<Payable, "id">) => Promise<void>; onDelete?: () => void;
}) {
  const { db } = useStore();
  const paid = initial ? payableSummary(initial, db.payable_payments).principalPaid : 0;
  const [f, setF] = useState({
    lender_name: initial?.lender_name ?? "", principal: String(initial?.principal ?? ""), interest_rate: String(initial?.interest_rate ?? 0),
    start_date: initial?.start_date ?? todayISO(), due_date: initial?.due_date ?? "", emi: initial?.emi ? String(initial.emi) : "",
    credit: initial ? !!initial.credited_account_id : db.accounts.length > 0, account_id: initial?.credited_account_id ?? db.accounts[0]?.id ?? "",
    notes: initial?.notes ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const principal = num(f.principal);
  const tooLow = principal > 0 && principal < paid;
  const valid = f.lender_name.trim() && principal > 0 && !tooLow && f.start_date && (!f.credit || f.account_id) && num(f.interest_rate) >= 0;

  return (
    <Sheet open onClose={onClose} title={initial ? "Edit payable" : "Add borrowed money"}
      footer={<>
        {onDelete && <button className="btn-danger mr-auto" onClick={onDelete}><Trash2 size={15} /> Delete</button>}
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!valid || busy} onClick={async () => {
          setBusy(true);
          await onSave({
            lender_name: f.lender_name.trim(), principal, interest_rate: num(f.interest_rate), start_date: f.start_date, due_date: f.due_date || null,
            emi: num(f.emi) > 0 ? num(f.emi) : null, credited_account_id: f.credit ? f.account_id : null, notes: f.notes,
          });
        }}>Save</button>
      </>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Lender name"><Input value={f.lender_name} onChange={(e) => set("lender_name", e.target.value)} placeholder="e.g. Friend - Rahul, HDFC Car Loan" autoFocus /></Field></div>
        <Field label="Total amount borrowed (₹)" hint={paid > 0 ? `${money(paid)} already repaid, so it can’t go below that.` : undefined}>
          <Input type="number" inputMode="decimal" min="0" value={f.principal} onChange={(e) => set("principal", e.target.value)} />
        </Field>
        <Field label="Interest rate % (optional)"><Input type="number" inputMode="decimal" min="0" step="0.01" value={f.interest_rate} onChange={(e) => set("interest_rate", e.target.value)} /></Field>
        <Field label="Start date"><Input type="date" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} /></Field>
        <Field label="Target payoff date"><Input type="date" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Monthly EMI (optional)"><Input type="number" inputMode="decimal" min="0" value={f.emi} onChange={(e) => set("emi", e.target.value)} placeholder="Leave empty for a friend or family loan" /></Field></div>
        <div className="space-y-2 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-violet" checked={f.credit} onChange={(e) => set("credit", e.target.checked)} />
            Credit the borrowed amount to one of my accounts
          </label>
          {f.credit && (
            <Select aria-label="Account to credit" value={f.account_id} onChange={(e) => set("account_id", e.target.value)}>
              {db.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          )}
          <p className="text-xs text-muted">{f.credit ? "The money is added to that account as a Loan Inflow. It is not counted as income." : "Pick this only if the money never reached your accounts here, such as a loan you already had before using this app."}</p>
        </div>
        <div className="sm:col-span-2"><Field label="Note (optional)"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field></div>
        {tooLow && <p role="alert" className="text-xs text-coral sm:col-span-2">Amount borrowed can’t be less than the {money(paid)} already repaid.</p>}
      </div>
    </Sheet>
  );
}

function PaymentForm({ payable, onClose, onSave }: {
  payable: Payable; onClose: () => void;
  onSave: (v: { date: string; account_id: string; amount: number; interest: number; notes: string }) => Promise<void>;
}) {
  const { db } = useStore();
  const s = payableSummary(payable, db.payable_payments);
  const [f, setF] = useState({
    account_id: db.accounts.find((a) => a.id === payable.credited_account_id)?.id ?? db.accounts[0]?.id ?? "",
    amount: payable.emi ? String(payable.emi) : "", interest: "", date: todayISO(), notes: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const amount = num(f.amount), interest = num(f.interest);
  const principal = amount - interest;
  const problem =
    amount <= 0 ? null :
    interest < 0 ? "Interest can’t be negative." :
    interest > amount ? "Interest can’t be more than the amount paid." :
    principal > s.remaining + 0.005 ? `Only ${money(s.remaining)} of principal is left. Lower the amount, or raise the interest portion.` : null;
  const valid = amount > 0 && !problem && !!f.account_id;

  return (
    <Sheet open onClose={onClose} title={`Record payment: ${payable.lender_name}`}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!valid || busy} onClick={async () => {
          setBusy(true); setErr(null);
          try { await onSave({ date: f.date, account_id: f.account_id, amount, interest, notes: f.notes.trim() }); }
          catch (e) { setErr((e as Error).message); setBusy(false); }
        }}>Save payment</button></>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Pay from account">
            <Select value={f.account_id} onChange={(e) => setF({ ...f, account_id: e.target.value })}>{db.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
          </Field>
        </div>
        <Field label="Amount paid (₹)" hint="The total that leaves your account."><Input type="number" inputMode="decimal" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} autoFocus /></Field>
        <Field label="Interest portion (₹, optional)" hint="The part of it that is interest."><Input type="number" inputMode="decimal" min="0" value={f.interest} onChange={(e) => setF({ ...f, interest: e.target.value })} placeholder="0" /></Field>
        <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Note"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. March EMI" /></Field>

        {amount > 0 && !problem && (
          <div className="space-y-1 rounded-xl border border-edge/70 bg-ink/60 p-3 text-sm sm:col-span-2">
            <p className="flex justify-between"><span className="text-muted">Principal repaid (Debt Repayment)</span><span className="num">{money(principal)}</span></p>
            {interest > 0 && <p className="flex justify-between"><span className="text-muted">Interest (Expense: Interest &amp; Fees)</span><span className="num text-coral">{money(interest)}</span></p>}
            <p className="flex justify-between border-t border-edge/50 pt-1"><span className="text-muted">Remaining debt after this</span><span className="num font-medium text-amber">{money(Math.max(s.remaining - principal, 0))}</span></p>
          </div>
        )}
        {problem && <p role="alert" className="text-xs text-coral sm:col-span-2">{problem}</p>}
        {err && <p role="alert" className="text-xs text-coral sm:col-span-2">{err}</p>}
      </div>
    </Sheet>
  );
}
