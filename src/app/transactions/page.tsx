"use client";

import { useMemo, useState } from "react";
import { ArrowRightLeft, Gift as GiftIcon, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { buildLedger } from "@/lib/calc";
import { cn, fmtDate, money, todayISO } from "@/lib/format";
import { GIFT_KINDS, TXN_TYPES, type GiftKind, type LedgerRow } from "@/lib/types";
import { Badge, Card, Confirm, DataTable, Empty, ExportMenu, Field, Input, PageHeader, Select, Sheet, type Col } from "@/components/ui";
import { AccountSelect, num } from "@/components/pickers";

export default function TransactionsPage() {
  const { db, insert, remove } = useStore();
  const { canWrite } = useAuth();
  const [f, setF] = useState({ type: "", account: "", from: "", to: "", q: "" });
  const [transfer, setTransfer] = useState(false);
  const [gift, setGift] = useState(false);
  const [delGift, setDelGift] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);

  const ledger = useMemo(() => buildLedger(db), [db]);
  const acc = (id?: string | null) => db.accounts.find((a) => a.id === id)?.name ?? "—";
  const rows = ledger.filter((r) =>
    (!f.type || r.type === f.type) && (!f.account || r.account_id === f.account || r.to_account_id === f.account) &&
    (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to) && (!f.q || r.description.toLowerCase().includes(f.q.toLowerCase())));

  const moneyIn = rows.filter((r) => r.type !== "Account Transfer" && r.signed > 0).reduce((s, r) => s + r.signed, 0);
  const moneyOut = rows.filter((r) => r.type !== "Account Transfer" && r.signed < 0).reduce((s, r) => s - r.signed, 0);

  const cols: Col<LedgerRow>[] = [
    { key: "d", header: "Date", primary: true, render: (r) => <span>{fmtDate(r.date)} · {r.description}</span> },
    { key: "desc", header: "Description", hideOnCard: true, render: (r) => r.description },
    { key: "t", header: "Type", render: (r) => <Badge tone={r.type === "Account Transfer" ? "neutral" : r.signed >= 0 ? "good" : "bad"}>{r.type}</Badge> },
    { key: "a", header: "Account", render: (r) => r.type === "Account Transfer" ? `${acc(r.account_id)} → ${acc(r.to_account_id)}` : acc(r.account_id) },
    { key: "m", header: "Amount", align: "right", render: (r) => (
      <span className={cn("whitespace-nowrap font-medium", r.type === "Account Transfer" ? "text-muted" : r.signed >= 0 ? "text-aqua" : "text-coral")}>
        {r.type === "Account Transfer" ? "" : r.signed >= 0 ? "+" : "−"}{money(r.amount)}
      </span>) },
    { key: "ref", header: "Reference", render: (r) => r.reference || "—" },
    { key: "x", header: "Source", render: (r) => <span className="text-muted">{r.source}</span> },
    ...(canWrite ? [{ key: "del", header: "", align: "right" as const, hideOnCard: true, render: (r: LedgerRow) => r.source === "Transfer"
      ? <button className="btn-ghost !min-h-[32px] !px-2" aria-label="Delete transfer" onClick={() => setDel(r.key.slice(3))}><Trash2 size={14} /></button>
      : r.source === "Gift" ? <button className="btn-ghost !min-h-[32px] !px-2" aria-label="Delete entry" onClick={() => setDelGift(r.key.slice(3))}><Trash2 size={14} /></button> : null }] : []),
  ];

  return (
    <div>
      <PageHeader title="Transactions" subtitle="Every rupee in and out, in one list. Entries come from Income, Expenses, Loans and Investments, so nothing is counted twice. Transfers move money between your accounts and never count as income or spending."
        actions={<>
          <ExportMenu table={() => ({
            title: "Transactions",
            columns: ["Date", "Type", "Description", "Account", "To account", "Amount", "Reference", "Source"],
            rows: rows.map((r) => [r.date, r.type, r.description, acc(r.account_id), r.to_account_id ? acc(r.to_account_id) : "", r.type === "Account Transfer" ? r.amount : r.signed, r.reference ?? "", r.source]),
          })} />
          {canWrite && <button className="btn-ghost" onClick={() => setGift(true)} disabled={db.accounts.length < 1}><GiftIcon size={15} /> Money received</button>}
          {canWrite && <button className="btn-primary" onClick={() => setTransfer(true)} disabled={db.accounts.length < 2}><ArrowRightLeft size={16} /> New transfer</button>}
        </>} />

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Card className="p-3.5"><p className="text-xs text-muted">Money in</p><p className="num text-lg font-semibold text-aqua">{money(moneyIn)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Money out</p><p className="num text-lg font-semibold text-coral">{money(moneyOut)}</p></Card>
      </div>

      <Card>
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Input placeholder="Search description" aria-label="Search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
          <Select aria-label="Type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="">All types</option>{TXN_TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
          <Select aria-label="Account" value={f.account} onChange={(e) => setF({ ...f, account: e.target.value })}><option value="">All accounts</option>{db.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
          <Input type="date" aria-label="From" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
          <Input type="date" aria-label="To" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        </div>
        <DataTable rows={rows} cols={cols} empty={<Empty title="No transactions match" hint="Change the filters, or record income or an expense." />} />
      </Card>

      {transfer && <TransferForm onClose={() => setTransfer(false)} onSave={async (v) => { await insert("transfers", v); setTransfer(false); }} />}
      {gift && <GiftForm onClose={() => setGift(false)} onSave={async (v) => { await insert("gifts", v); setGift(false); }} />}
      <Confirm open={!!delGift} onClose={() => setDelGift(null)} onConfirm={() => delGift && remove("gifts", delGift)} title="Delete this entry?" message="The account balance goes back down by this amount." />
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={() => del && remove("transfers", del)} title="Delete this transfer?" message="Both account balances go back to what they were before the transfer." />
    </div>
  );
}

function TransferForm({ onClose, onSave }: { onClose: () => void; onSave: (v: { txn_date: string; from_account_id: string; to_account_id: string; amount: number; notes: string }) => Promise<void> }) {
  const { db } = useStore();
  const [f, setF] = useState({ txn_date: todayISO(), from: db.accounts[0]?.id ?? "", to: db.accounts[1]?.id ?? "", amount: "", notes: "" });
  const same = f.from === f.to;
  return (
    <Sheet open onClose={onClose} title="New account transfer"
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={same || num(f.amount) <= 0} onClick={() => onSave({ txn_date: f.txn_date, from_account_id: f.from, to_account_id: f.to, amount: num(f.amount), notes: f.notes })}>Save transfer</button></>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="From"><Select value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })}>{db.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
        <Field label="To"><Select value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })}>{db.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
        <Field label="Date"><Input type="date" value={f.txn_date} onChange={(e) => setF({ ...f, txn_date: e.target.value })} /></Field>
        <Field label="Amount (₹)"><Input type="number" inputMode="decimal" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label="Note"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
        {same && <p role="alert" className="text-xs text-coral sm:col-span-2">Pick two different accounts.</p>}
      </div>
    </Sheet>
  );
}

function GiftForm({ onClose, onSave }: { onClose: () => void; onSave: (v: { received_date: string; amount: number; account_id: string; kind: GiftKind; from_name: string; notes: string }) => Promise<void> }) {
  const { db } = useStore();
  const [f, setF] = useState({ received_date: todayISO(), amount: "", account_id: (db.accounts[0]?.id ?? null) as string | null, kind: "Gift" as GiftKind, from_name: "", notes: "" });
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} title="Money received (not income)"
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={busy || num(f.amount) <= 0 || !f.account_id} onClick={async () => {
          setBusy(true);
          try { await onSave({ ...f, account_id: f.account_id!, amount: num(f.amount), from_name: f.from_name.trim(), notes: f.notes.trim() }); } catch { setBusy(false); }
        }}>{busy ? "Saving…" : "Save"}</button></>}>
      <p className="mb-3.5 text-sm text-muted">For money you received that you don’t have to repay and didn’t earn: a gift, a refund, someone covering a cost. It goes into the account balance but is <strong>not counted as income</strong>.</p>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Type"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as GiftKind })}>{GIFT_KINDS.map((k) => <option key={k}>{k}</option>)}</Select></Field>
        <Field label="Amount (₹)"><Input type="number" inputMode="decimal" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Received into"><AccountSelect value={f.account_id} onChange={(v) => setF({ ...f, account_id: v })} required /></Field>
        <Field label="Date"><Input type="date" value={f.received_date} onChange={(e) => setF({ ...f, received_date: e.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label="From (optional)"><Input value={f.from_name} onChange={(e) => setF({ ...f, from_name: e.target.value })} placeholder="Who gave it" /></Field></div>
        <div className="sm:col-span-2"><Field label="Note (optional)"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
      </div>
    </Sheet>
  );
}
