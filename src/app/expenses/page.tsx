"use client";

import { useMemo, useState } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { CalendarPlus, Paperclip, Upload, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { fmtDate, money, todayISO } from "@/lib/format";
import { PAYMENT_METHODS, type Expense } from "@/lib/types";
import { receiptHref, saveReceipt } from "@/lib/receipts";
import { Badge, Card, Confirm, DataTable, Empty, ExportMenu, Field, Input, PageHeader, Select, Sheet, Textarea, type Col } from "@/components/ui";
import { AccountSelect, MethodSelect, num } from "@/components/pickers";
import { ImportExpenses } from "@/components/import-expenses";

export default function ExpensesPage() {
  const { db, insert, update, remove } = useStore();
  const { canWrite } = useAuth();
  const [f, setF] = useState({ from: "", to: "", category: "", method: "", account: "" });
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [billForm, setBillForm] = useState<Expense | "new" | null>(null);
  const [del, setDel] = useState<Expense | null>(null);
  const [importing, setImporting] = useState(false);

  const rows = useMemo(() => db.expenses
    .filter((e) => !(e.is_bill && !e.paid))
    .filter((e) => (!f.from || e.expense_date >= f.from) && (!f.to || e.expense_date <= f.to) &&
      (!f.category || e.category === f.category) && (!f.method || e.method === f.method) && (!f.account || e.account_id === f.account))
    .sort((a, b) => (a.expense_date < b.expense_date ? 1 : -1)), [db.expenses, f]);

  const bills = db.expenses.filter((e) => e.is_bill && !e.paid).sort((a, b) => ((a.due_date ?? "9") < (b.due_date ?? "9") ? -1 : 1));
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const billsTotal = bills.reduce((s, b) => s + b.amount, 0);
  const acc = (id: string | null) => db.accounts.find((a) => a.id === id)?.name ?? "—";

  const cols: Col<Expense>[] = [
    { key: "d", header: "Date", primary: true, render: (r) => <span>{fmtDate(r.expense_date)} · {r.vendor || r.category}</span> },
    { key: "c", header: "Category", render: (r) => r.category },
    { key: "v", header: "Vendor / notes", hideOnCard: true, render: (r) => r.vendor || r.notes || "—" },
    { key: "a", header: "Amount", align: "right", render: (r) => <span className="text-coral">{money(r.amount)}</span> },
    { key: "m", header: "Method", render: (r) => r.method },
    { key: "ac", header: "Account", render: (r) => acc(r.account_id) },
    { key: "r", header: "Receipt", render: (r) => r.receipt_url ? <ReceiptLink value={r.receipt_url} /> : "—" },
  ];

  return (
    <div>
      <PageHeader
        title="Expenses"
        subtitle="Everything you spend, by category and account. Unpaid bills wait in the list below until you mark them paid."
        actions={<>
          <ExportMenu table={() => ({
            title: "Expenses",
            columns: ["Date", "Category", "Vendor", "Amount", "Method", "Account", "Reference", "Notes"],
            rows: rows.map((r) => [r.expense_date, r.category, r.vendor ?? "", r.amount, r.method, acc(r.account_id), r.reference ?? "", r.notes ?? ""]),
          })} />
          {canWrite && <button className="btn-ghost" onClick={() => setImporting(true)}><Upload size={15} /> Import</button>}
          {canWrite && <button className="btn-ghost" onClick={() => setBillForm("new")}><CalendarPlus size={15} /> Add bill</button>}
          {canWrite && <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={15} /> Add expense</button>}
        </>}
      />

      <Card className="mb-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="From"><Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
          <Field label="Category"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">All</option>{db.categories.filter((c) => c.kind === "Expense").map((c) => <option key={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Payment method"><Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="">All</option>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</Select></Field>
          <Field label="Account"><Select value={f.account} onChange={(e) => setF({ ...f, account: e.target.value })}><option value="">All</option>{db.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
        </div>
        <p className="mt-3 text-sm text-muted">{rows.length} expenses · <span className="num font-medium text-coral">{money(total)}</span></p>
      </Card>

      {(bills.length > 0 || canWrite) && (
        <Card className="mb-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-muted">Upcoming bills{bills.length > 0 && <> · <span className="num">{money(billsTotal)}</span></>}</h2>
            {canWrite && <button className="btn-ghost !min-h-[34px]" onClick={() => setBillForm("new")}><Plus size={15} /> Add bill</button>}
          </div>
          {bills.length === 0 ? (
            <p className="py-3 text-sm text-muted">No unpaid bills. Add rent, internet, hosting or anything due soon so it doesn’t slip.</p>
          ) : (
            <ul className="divide-y divide-edge/50">
              {bills.map((b) => {
                const days = b.due_date ? differenceInCalendarDays(parseISO(b.due_date), parseISO(todayISO())) : null;
                return (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm">{b.vendor || b.category}
                        {days !== null && days < 0 && <Badge tone="bad">{-days} {-days === 1 ? "day" : "days"} overdue</Badge>}
                        {days === 0 && <Badge tone="warn">Due today</Badge>}
                        {days !== null && days > 0 && days <= 3 && <Badge tone="warn">Due in {days} {days === 1 ? "day" : "days"}</Badge>}
                      </p>
                      <p className="text-xs text-muted">Due {fmtDate(b.due_date)} · {b.category}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="num text-sm font-medium">{money(b.amount)}</span>
                      {canWrite && <>
                        <button className="btn-ghost !min-h-[34px] !px-2.5" aria-label={`Edit ${b.vendor || b.category}`} onClick={() => setBillForm(b)}><Pencil size={14} /></button>
                        <button className="btn-ghost !min-h-[34px]" onClick={() => update("expenses", b.id, { paid: true, expense_date: todayISO() })}>Mark paid</button>
                      </>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      <Card>
        <DataTable rows={rows} cols={cols} onRowClick={canWrite ? (r) => setEditing(r) : undefined}
          empty={<Empty title="No expenses match these filters" hint="Clear a filter or add an expense." />} />
      </Card>

      {importing && <ImportExpenses onClose={() => setImporting(false)} />}
      {editing && (
        <ExpenseForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onDelete={editing !== "new" ? () => { setDel(editing); setEditing(null); } : undefined}
          onSave={async (v) => { editing === "new" ? await insert("expenses", v) : await update("expenses", editing.id, v); setEditing(null); }} />
      )}
      {billForm && (
        <BillForm initial={billForm === "new" ? null : billForm} onClose={() => setBillForm(null)}
          onDelete={billForm !== "new" ? () => { setDel(billForm); setBillForm(null); } : undefined}
          onSave={async (v) => { billForm === "new" ? await insert("expenses", v) : await update("expenses", billForm.id, v); setBillForm(null); }} />
      )}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={() => del && remove("expenses", del.id)} title={del?.is_bill && !del.paid ? "Delete this bill?" : "Delete this expense?"} message={del?.is_bill && !del.paid ? "This bill is removed from your upcoming list. No account balance changes." : "The account balance will go back up by this amount."} />
    </div>
  );
}

function ReceiptLink({ value }: { value: string }) {
  return (
    <button className="inline-flex items-center gap-1 text-violet-soft hover:underline" onClick={async (e) => {
      e.stopPropagation();
      const href = await receiptHref(value);
      if (href) window.open(href, "_blank", "noopener");
    }}><Paperclip size={14} /> View</button>
  );
}

function ExpenseForm({ initial, onClose, onSave, onDelete }: {
  initial: Expense | null; onClose: () => void; onSave: (v: Omit<Expense, "id">) => Promise<void>; onDelete?: () => void;
}) {
  const { db } = useStore();
  const [f, setF] = useState({
    expense_date: initial?.expense_date ?? todayISO(), category: initial?.category ?? "Food & Dining", amount: String(initial?.amount ?? ""),
    method: initial?.method ?? "UPI", account_id: initial?.account_id ?? (null as string | null), vendor: initial?.vendor ?? "", reference: initial?.reference ?? "",
    notes: initial?.notes ?? "", receipt_url: initial?.receipt_url ?? "", is_bill: initial?.is_bill ?? false, due_date: initial?.due_date ?? "",
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const valid = num(f.amount) > 0 && f.account_id && (!f.is_bill || f.due_date);

  return (
    <Sheet open onClose={onClose} title={initial ? "Edit expense" : "Add expense"}
      footer={<>
        {onDelete && <button className="btn-danger mr-auto" onClick={onDelete}><Trash2 size={15} /> Delete</button>}
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!valid || busy} onClick={async () => {
          setBusy(true);
          await onSave({
            expense_date: f.expense_date, category: f.category, amount: num(f.amount), method: f.method, account_id: f.account_id,
            vendor: f.vendor, reference: f.reference, notes: f.notes, receipt_url: f.receipt_url || undefined,
            is_bill: f.is_bill, due_date: f.is_bill ? f.due_date : null, paid: f.is_bill ? initial?.paid ?? false : true,
          });
        }}>Save expense</button>
      </>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Expense date"><Input type="date" value={f.expense_date} onChange={(e) => set("expense_date", e.target.value)} /></Field>
        <Field label="Amount (₹)"><Input type="number" inputMode="decimal" min="0" value={f.amount} onChange={(e) => set("amount", e.target.value)} /></Field>
        <Field label="Category"><Select value={f.category} onChange={(e) => set("category", e.target.value)}>{db.categories.filter((c) => c.kind === "Expense").map((c) => <option key={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Merchant / vendor"><Input value={f.vendor} onChange={(e) => set("vendor", e.target.value)} /></Field>
        <Field label="Payment method"><MethodSelect value={f.method} onChange={(v) => set("method", v)} /></Field>
        <Field label="Account"><AccountSelect value={f.account_id} onChange={(v) => set("account_id", v)} required /></Field>
        <Field label="Transaction reference"><Input value={f.reference} onChange={(e) => set("reference", e.target.value)} /></Field>
        <Field label="Receipt" hint={f.receipt_url ? "Receipt attached." : "Image or PDF."}>
          <Input type="file" accept="image/*,application/pdf" onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try { setErr(null); set("receipt_url", await saveReceipt(file)); } catch (x) { setErr((x as Error).message); e.target.value = ""; }
          }} />
        </Field>
        {err && <p role="alert" className="text-xs text-coral sm:col-span-2">{err}</p>}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="h-4 w-4 accent-violet" checked={f.is_bill} onChange={(e) => set("is_bill", e.target.checked)} />
          This is an upcoming bill I haven’t paid yet
        </label>
        {f.is_bill && <Field label="Bill due date"><Input type="date" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} /></Field>}
        <div className="sm:col-span-2"><Field label="Notes"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field></div>
      </div>
      {initial?.is_bill && !initial.paid && <div className="mt-3"><Badge tone="warn">Unpaid bill</Badge></div>}
    </Sheet>
  );
}

/** A bill is an unpaid expense with a due date. No money moves until it is marked paid. */
function BillForm({ initial, onClose, onSave, onDelete }: {
  initial: Expense | null; onClose: () => void; onSave: (v: Omit<Expense, "id">) => Promise<void>; onDelete?: () => void;
}) {
  const { db } = useStore();
  const [f, setF] = useState({
    vendor: initial?.vendor ?? "", amount: String(initial?.amount ?? ""), due_date: initial?.due_date ?? "",
    category: initial?.category ?? "Utilities & Bills", method: initial?.method ?? "UPI", account_id: initial?.account_id ?? (null as string | null),
    notes: initial?.notes ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const cats = db.categories.filter((c) => c.kind === "Expense");
  const valid = f.vendor.trim() && num(f.amount) > 0 && f.due_date && f.account_id;

  return (
    <Sheet open onClose={onClose} title={initial ? "Edit bill" : "Add bill"}
      footer={<>
        {onDelete && <button className="btn-danger mr-auto" onClick={onDelete}><Trash2 size={15} /> Delete</button>}
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!valid || busy} onClick={async () => {
          setBusy(true);
          await onSave({
            expense_date: initial?.expense_date ?? f.due_date, category: f.category, amount: num(f.amount), method: f.method, account_id: f.account_id,
            vendor: f.vendor.trim(), reference: initial?.reference, notes: f.notes, receipt_url: initial?.receipt_url,
            is_bill: true, due_date: f.due_date, paid: false,
          });
        }}>Save bill</button>
      </>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Bill name"><Input value={f.vendor} onChange={(e) => set("vendor", e.target.value)} placeholder="e.g. Broadband, Office rent" autoFocus /></Field>
        <Field label="Amount (₹)"><Input type="number" inputMode="decimal" min="0" value={f.amount} onChange={(e) => set("amount", e.target.value)} /></Field>
        <Field label="Due date"><Input type="date" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} /></Field>
        <Field label="Category">
          <Select value={f.category} onChange={(e) => set("category", e.target.value)}>
            {!cats.some((c) => c.name === f.category) && <option>{f.category}</option>}
            {cats.map((c) => <option key={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Pay from account"><AccountSelect value={f.account_id} onChange={(v) => set("account_id", v)} required /></Field>
        <Field label="Payment method"><MethodSelect value={f.method} onChange={(v) => set("method", v)} /></Field>
        <div className="sm:col-span-2"><Field label="Notes"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field></div>
      </div>
      <p className="mt-3 text-xs text-muted">Nothing is deducted from your account until you tap “Mark paid”.</p>
    </Sheet>
  );
}
