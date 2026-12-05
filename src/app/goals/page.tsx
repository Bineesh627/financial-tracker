"use client";

import { useMemo, useState } from "react";
import { CalendarClock, Pencil, Plus, ShoppingBag, Target, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { goalSummary } from "@/lib/calc";
import { cn, fmtDate, money, todayISO } from "@/lib/format";
import type { Goal } from "@/lib/types";
import { Badge, Card, Confirm, Empty, Field, Input, PageHeader, Progress, Select, Sheet, Textarea } from "@/components/ui";
import { MethodSelect, num } from "@/components/pickers";

const ICONS = ["🎯", "🚗", "🏠", "✈️", "🏖️", "💍", "📱", "💻", "🎓", "🛵", "👶", "🎁"];

export default function GoalsPage() {
  const { db, insert, update, remove } = useStore();
  const { canWrite } = useAuth();
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  const [funding, setFunding] = useState<Goal | null>(null);
  const [spending, setSpending] = useState<Goal | null>(null);
  const [del, setDel] = useState<Goal | null>(null);
  const today = todayISO();

  const acc = (id: string) => db.accounts.find((a) => a.id === id)?.name ?? "—";
  const rows = useMemo(() => db.goals.map((g) => ({ g, s: goalSummary(g, db.transfers, today) })), [db.goals, db.transfers, today]);
  const active = rows.filter((r) => !r.g.purchased).sort((a, b) => (a.g.target_date < b.g.target_date ? -1 : 1));
  const done = rows.filter((r) => r.g.purchased).sort((a, b) => ((a.g.purchase_date ?? "") < (b.g.purchase_date ?? "") ? 1 : -1));

  const totalSaved = active.reduce((t, r) => t + r.s.saved, 0);
  const totalTarget = active.reduce((t, r) => t + r.g.target_amount, 0);
  const monthlyAll = active.reduce((t, r) => t + r.s.monthly, 0);

  return (
    <div>
      <PageHeader title="Savings Goals" subtitle="Set money aside for something specific. Adding funds is an account transfer, so it never counts as spending. Spending a goal records the real expense."
        actions={canWrite ? <button className="btn-primary" onClick={() => setEditing("new")} disabled={db.accounts.length === 0}><Plus size={16} /> New goal</button> : undefined} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5"><p className="text-xs text-muted">Active goals</p><p className="num text-lg font-semibold">{active.length}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Saved so far</p><p className="num text-lg font-semibold text-aqua">{money(totalSaved)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Total target</p><p className="num text-lg font-semibold">{money(totalTarget)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Needed per month</p><p className="num text-lg font-semibold text-amber">{money(monthlyAll)}</p><p className="text-xs text-muted">across all goals</p></Card>
      </div>

      {active.length === 0 ? (
        <Empty title="No savings goals yet" hint="Create one for a car, a trip, a gadget or an emergency cushion."
          action={canWrite ? <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> New goal</button> : undefined} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {active.map(({ g, s }) => (
            <Card key={g.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet/15 text-2xl" aria-hidden>{g.icon || "🎯"}</span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{g.name}</p>
                    <p className="truncate text-xs text-muted">Kept in {acc(g.account_id)}</p>
                  </div>
                </div>
                {canWrite && <button className="btn-ghost !min-h-[34px] !px-2" aria-label={`Edit ${g.name}`} onClick={() => setEditing(g)}><Pencil size={14} /></button>}
              </div>

              <div className="mt-4 flex items-end justify-between gap-2">
                <p className="num text-xl font-semibold text-aqua">{money(s.saved)}</p>
                <p className="num text-sm text-muted">of {money(g.target_amount)}</p>
              </div>
              <div className="mt-2"><Progress value={s.pct} tone={s.reached ? "aqua" : "violet"} /></div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-muted">
                <span className="num">{s.pct.toFixed(s.pct > 0 && s.pct < 10 ? 1 : 0)}% saved</span>
                <span className="num">{s.reached ? "Target reached" : `${money(s.remaining)} to go`}</span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-ink/70 p-2">
                  <p className="flex items-center justify-center gap-1 text-xs text-muted"><CalendarClock size={12} /> Target date</p>
                  <p className="text-sm font-medium">{fmtDate(g.target_date)}</p>
                  <p className={cn("text-xs", s.overdue ? "text-coral" : "text-muted")}>
                    {s.reached ? "Done saving" : s.overdue ? `${-s.daysLeft} days past` : s.daysLeft === 0 ? "Today" : `${s.monthsLeft} ${s.monthsLeft === 1 ? "month" : "months"} left`}
                  </p>
                </div>
                <div className="rounded-xl bg-ink/70 p-2">
                  <p className="text-xs text-muted">Monthly saving needed</p>
                  <p className={cn("num text-sm font-semibold", s.reached ? "text-aqua" : "text-amber")}>{s.reached ? "₹0" : money(s.monthly)}</p>
                  <p className="text-xs text-muted">{s.reached ? "Ready to buy" : s.overdue ? "date has passed" : "per month"}</p>
                </div>
              </div>

              {g.notes && <p className="mt-3 line-clamp-2 text-xs text-muted">{g.notes}</p>}

              {canWrite && (
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <button className="btn-primary !min-h-[38px] flex-1" onClick={() => setFunding(g)}><Plus size={15} /> Add funds</button>
                  <button className={cn("!min-h-[38px] flex-1", s.reached ? "btn-primary" : "btn-ghost")} onClick={() => setSpending(g)}><ShoppingBag size={15} /> Spend goal</button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm text-muted">Purchased goals ({done.length})</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {done.map(({ g, s }) => (
              <Card key={g.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-2 font-medium"><span aria-hidden>{g.icon || "🎯"}</span><span className="truncate">{g.name}</span></p>
                  <Badge tone="good">Purchased</Badge>
                </div>
                <p className="mt-2 text-sm text-muted">Spent <span className="num font-medium text-coral">{money(g.purchase_amount ?? 0)}</span> on {fmtDate(g.purchase_date)} from {acc(g.account_id)}</p>
                <p className="text-xs text-muted">Saved <span className="num">{money(s.saved)}</span> towards a target of <span className="num">{money(g.target_amount)}</span></p>
                {canWrite && <button className="btn-ghost mt-3 !min-h-[34px]" onClick={() => setDel(g)}><Trash2 size={14} /> Remove from list</button>}
              </Card>
            ))}
          </div>
        </details>
      )}

      {editing && (
        <GoalForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onDelete={editing !== "new" ? () => { setDel(editing); setEditing(null); } : undefined}
          onSave={async (v) => { editing === "new" ? await insert("goals", v) : await update("goals", editing.id, v); setEditing(null); }} />
      )}
      {funding && (
        <AddFundsForm goal={funding} onClose={() => setFunding(null)}
          onSave={async (v) => { await insert("transfers", { ...v, to_account_id: funding.account_id, goal_id: funding.id }); setFunding(null); }} />
      )}
      {spending && (
        <SpendForm goal={spending} saved={goalSummary(spending, db.transfers, today).saved} onClose={() => setSpending(null)}
          onSave={async (v) => {
            const exp = await insert("expenses", {
              expense_date: v.date, category: v.category, amount: v.amount, method: v.method, account_id: spending.account_id,
              vendor: spending.name, notes: v.notes, is_bill: false, due_date: null, paid: true,
            });
            await update("goals", spending.id, { purchased: true, purchase_date: v.date, purchase_amount: v.amount, expense_id: exp.id });
            setSpending(null);
          }} />
      )}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={() => del && remove("goals", del.id)}
        title={`Delete ${del?.name}?`}
        message="Money you already moved stays in the account, and the transfers stay in Transactions. They just stop counting towards a goal. If you bought the item, the expense is kept too." />
    </div>
  );
}

function GoalForm({ initial, onClose, onSave, onDelete }: {
  initial: Goal | null; onClose: () => void; onSave: (v: Omit<Goal, "id">) => Promise<void>; onDelete?: () => void;
}) {
  const { db } = useStore();
  const hasDeposits = !!initial && db.transfers.some((t) => t.goal_id === initial.id);
  const [f, setF] = useState({
    name: initial?.name ?? "", target_amount: String(initial?.target_amount ?? ""), target_date: initial?.target_date ?? "",
    account_id: initial?.account_id ?? db.accounts.find((a) => /sav/i.test(a.name))?.id ?? db.accounts[0]?.id ?? "",
    icon: initial?.icon ?? "🎯", notes: initial?.notes ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: string) => setF((p) => ({ ...p, [k]: v }));
  const valid = f.name.trim() && num(f.target_amount) > 0 && f.target_date && f.account_id;

  return (
    <Sheet open onClose={onClose} title={initial ? "Edit goal" : "New savings goal"}
      footer={<>
        {onDelete && <button className="btn-danger mr-auto" onClick={onDelete}><Trash2 size={15} /> Delete</button>}
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!valid || busy} onClick={async () => {
          setBusy(true);
          await onSave({
            ...(initial ?? {}), name: f.name.trim(), target_amount: num(f.target_amount), target_date: f.target_date,
            account_id: f.account_id, icon: f.icon, notes: f.notes,
          });
        }}>Save goal</button>
      </>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Goal name"><Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. New Car" autoFocus /></Field></div>
        <Field label="Target amount (₹)"><Input type="number" inputMode="decimal" min="0" value={f.target_amount} onChange={(e) => set("target_amount", e.target.value)} /></Field>
        <Field label="Target date"><Input type="date" value={f.target_date} onChange={(e) => set("target_date", e.target.value)} /></Field>
        <div className="sm:col-span-2">
          <Field label="Linked destination account" hint={hasDeposits ? "Locked, because money has already been moved into this account for this goal." : "Deposits for this goal are transferred into this account."}>
            <Select value={f.account_id} disabled={hasDeposits} onChange={(e) => set("account_id", e.target.value)}>
              {db.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Icon (optional)">
            <div className="flex flex-wrap gap-1.5">
              {ICONS.map((i) => (
                <button key={i} type="button" aria-pressed={f.icon === i} aria-label={`Icon ${i}`} onClick={() => set("icon", i)}
                  className={cn("grid h-10 w-10 place-items-center rounded-xl border text-xl transition", f.icon === i ? "border-violet bg-violet/15" : "border-edge bg-ink/60 hover:border-violet/50")}>{i}</button>
              ))}
            </div>
          </Field>
        </div>
        <div className="sm:col-span-2"><Field label="Note (optional)"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field></div>
      </div>
    </Sheet>
  );
}

function AddFundsForm({ goal, onClose, onSave }: {
  goal: Goal; onClose: () => void; onSave: (v: { txn_date: string; from_account_id: string; amount: number; notes: string }) => Promise<void>;
}) {
  const { db } = useStore();
  const sources = db.accounts.filter((a) => a.id !== goal.account_id);
  const [f, setF] = useState({ txn_date: todayISO(), from: sources[0]?.id ?? "", amount: "", notes: `Transfer to ${goal.name}` });
  const [busy, setBusy] = useState(false);
  const dest = db.accounts.find((a) => a.id === goal.account_id);
  const s = goalSummary(goal, db.transfers, todayISO());
  const over = num(f.amount) > s.remaining && s.remaining > 0;

  return (
    <Sheet open onClose={onClose} title={`Add funds to ${goal.name}`}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!f.from || num(f.amount) <= 0 || busy} onClick={async () => {
          setBusy(true);
          await onSave({ txn_date: f.txn_date, from_account_id: f.from, amount: num(f.amount), notes: f.notes.trim() || `Transfer to ${goal.name}` });
        }}>Save transfer</button></>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="From account">
          <Select value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })}>{sources.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
        </Field>
        <Field label="To account" hint="The goal’s linked account.">
          <Select value={goal.account_id} disabled><option value={goal.account_id}>{dest?.name}</option></Select>
        </Field>
        <Field label="Date"><Input type="date" value={f.txn_date} onChange={(e) => setF({ ...f, txn_date: e.target.value })} /></Field>
        <Field label="Amount (₹)"><Input type="number" inputMode="decimal" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} autoFocus /></Field>
        <div className="sm:col-span-2"><Field label="Note"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
        <p className="flex items-center gap-2 text-xs text-muted sm:col-span-2"><Target size={13} /> Tagged to <Badge tone="info">{goal.name}</Badge></p>
        {over && <p className="text-xs text-amber sm:col-span-2">This is more than the {money(s.remaining)} still needed. That’s fine, the goal will just show as reached.</p>}
        {sources.length === 0 && <p role="alert" className="text-xs text-coral sm:col-span-2">Add another account to move money from.</p>}
        <p className="text-xs text-muted sm:col-span-2">Recorded as an internal transfer. It won’t count as an expense and won’t change your net worth.</p>
      </div>
    </Sheet>
  );
}

function SpendForm({ goal, saved, onClose, onSave }: {
  goal: Goal; saved: number; onClose: () => void;
  onSave: (v: { date: string; amount: number; category: string; method: string; notes: string }) => Promise<void>;
}) {
  const { db } = useStore();
  const cats = db.categories.filter((c) => c.kind === "Expense");
  const [f, setF] = useState({
    date: todayISO(), amount: String(saved || goal.target_amount), method: "UPI",
    category: cats.find((c) => c.name === "Miscellaneous")?.name ?? cats[0]?.name ?? "Miscellaneous", notes: `Purchased: ${goal.name}`,
  });
  const [busy, setBusy] = useState(false);
  const dest = db.accounts.find((a) => a.id === goal.account_id);
  const amt = num(f.amount);

  return (
    <Sheet open onClose={onClose} title={`Spend goal: ${goal.name}`}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={amt <= 0 || busy} onClick={async () => {
          setBusy(true);
          await onSave({ date: f.date, amount: amt, category: f.category, method: f.method, notes: f.notes });
        }}>Mark as purchased</button></>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <p className="text-sm text-muted sm:col-span-2">Record the real purchase. This creates an <span className="text-text">Expense</span> from <span className="text-text">{dest?.name}</span> and moves the goal to Purchased.</p>
        <Field label="Final amount paid (₹)"><Input type="number" inputMode="decimal" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} autoFocus /></Field>
        <Field label="Purchase date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Category"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{cats.map((c) => <option key={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Payment method"><MethodSelect value={f.method} onChange={(v) => setF({ ...f, method: v })} /></Field>
        <div className="sm:col-span-2"><Field label="Note"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
        <p className="text-xs text-muted sm:col-span-2">You saved <span className="num">{money(saved)}</span> towards this goal.
          {amt > saved && <> The extra <span className="num text-amber">{money(amt - saved)}</span> comes from the same account.</>}
          {amt < saved && <> The leftover <span className="num">{money(saved - amt)}</span> stays in {dest?.name}.</>}</p>
      </div>
    </Sheet>
  );
}
