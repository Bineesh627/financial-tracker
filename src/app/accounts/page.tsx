"use client";

import { useMemo, useState } from "react";
import { Landmark, Plus, Smartphone, Wallet, CircleDollarSign } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { accountBalances, buildLedger } from "@/lib/calc";
import { cn, money } from "@/lib/format";
import { ACCOUNT_KINDS, type Account, type AccountKind } from "@/lib/types";
import { Card, Confirm, Empty, Field, Input, PageHeader, Select, Sheet, Textarea } from "@/components/ui";
import { num } from "@/components/pickers";

const ICON: Record<AccountKind, React.ElementType> = { "Bank Account": Landmark, "Cash Wallet": Wallet, "UPI Account": Smartphone, Other: CircleDollarSign };

export default function AccountsPage() {
  const { db, insert, update, remove } = useStore();
  const { canWrite } = useAuth();
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [del, setDel] = useState<Account | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);

  const ledger = useMemo(() => buildLedger(db), [db]);
  const bal = useMemo(() => accountBalances(db, ledger), [db, ledger]);
  const total = Array.from(bal.values()).reduce((s, v) => s + v, 0);

  function tryDelete(a: Account) {
    const used = ledger.some((r) => r.account_id === a.id || r.to_account_id === a.id);
    if (used) setBlocked(a.name); else setDel(a);
  }

  return (
    <div>
      <PageHeader title="Bank Accounts & Wallets" subtitle="Balances are the opening balance plus everything posted to the account. You never type a balance in directly."
        actions={canWrite ? <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add account</button> : undefined} />
      <Card className="mb-4 p-4"><p className="text-xs text-muted">Total across accounts</p><p className="num text-2xl font-semibold">{money(total)}</p></Card>

      {db.accounts.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {db.accounts.map((a) => {
            const Icon = ICON[a.kind];
            const b = bal.get(a.id) ?? 0;
            return (
              <Card key={a.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet/15 text-violet-soft"><Icon size={18} /></span>
                    <div className="min-w-0"><p className="truncate font-medium">{a.name}</p><p className="text-xs text-muted">{a.kind}</p></div>
                  </div>
                </div>
                <p className={cn("num mt-4 text-2xl font-semibold", b < 0 && "text-coral")}>{money(b)}</p>
                <p className="text-xs text-muted">Opening {money(a.opening_balance)}</p>
                {canWrite && (
                  <div className="mt-3 flex gap-2">
                    <button className="btn-ghost !min-h-[34px]" onClick={() => setEditing(a)}>Edit</button>
                    <button className="btn-danger !min-h-[34px]" onClick={() => tryDelete(a)}>Delete</button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : <Empty title="No accounts yet" hint="Add a bank account, wallet or UPI account to start posting transactions." />}

      {editing && <AccountForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSave={async (v) => { editing === "new" ? await insert("accounts", v) : await update("accounts", editing.id, v); setEditing(null); }} />}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={() => del && remove("accounts", del.id)} title={`Delete ${del?.name}?`} message="This account has no transactions, so nothing else changes." />
      <Sheet open={!!blocked} onClose={() => setBlocked(null)} title="Can’t delete this account" footer={<button className="btn-primary" onClick={() => setBlocked(null)}>Got it</button>}>
        <p className="text-sm text-muted">{blocked} has transactions posted to it. Move or delete those first, or keep the account and rename it.</p>
      </Sheet>
    </div>
  );
}

function AccountForm({ initial, onClose, onSave }: { initial: Account | null; onClose: () => void; onSave: (v: Omit<Account, "id">) => Promise<void> }) {
  const [f, setF] = useState({ name: initial?.name ?? "", kind: (initial?.kind ?? "Bank Account") as AccountKind, opening: String(initial?.opening_balance ?? 0), notes: initial?.notes ?? "" });
  return (
    <Sheet open onClose={onClose} title={initial ? "Edit account" : "Add account"}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!f.name.trim()} onClick={() => onSave({ name: f.name.trim(), kind: f.kind, opening_balance: num(f.opening), notes: f.notes })}>Save account</button></>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Account name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Type"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as AccountKind })}>{ACCOUNT_KINDS.map((k) => <option key={k}>{k}</option>)}</Select></Field>
        <div className="sm:col-span-2"><Field label="Opening balance (₹)" hint="What the account held before your first recorded transaction."><Input type="number" inputMode="decimal" value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} /></Field></div>
        <div className="sm:col-span-2"><Field label="Notes"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
      </div>
    </Sheet>
  );
}
