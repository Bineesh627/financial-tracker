"use client";

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { money } from "@/lib/format";
import type { Expense } from "@/lib/types";
import { Field, Input, Select, Sheet, Textarea } from "./ui";
import { ACCOUNT_KINDS, type AccountKind } from "@/lib/types";
import { AccountSelect } from "./pickers";

type Row = { line: number; date: string; category: string; amount: number; method: string; notes: string; problem?: string; dup?: boolean };

function splitLine(line: string, sep: string): string[] {
  if (sep === "\t") return line.split("\t").map((c) => c.trim());
  const out: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === "," && !q) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function toISO(s: string): string | null {
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // day first (Indian format)
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

function toMethod(s: string): string {
  const x = s.toLowerCase();
  if (/upi|gpay|google pay|phonepe|paytm/.test(x)) return "UPI";
  if (/card|debit|credit/.test(x)) return "Card";
  if (/cash/.test(x)) return "Cash";
  if (/cheque|check/.test(x)) return "Cheque";
  if (/bank|neft|imps|rtgs|transfer/.test(x)) return "Bank Transfer";
  return "Other";
}

/** Paste rows from a sheet (or upload a CSV) with columns: Date, Category, Amount, Method, Notes. */
export function ImportExpenses({ onClose }: { onClose: () => void }) {
  const { db, insert } = useStore();
  const [newAcc, setNewAcc] = useState({ name: "", kind: "Bank Account" as AccountKind, opening: "0" });
  const [creating, setCreating] = useState(false);
  const [text, setText] = useState("");
  const [account, setAccount] = useState<string | null>(db.accounts[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const cats = useMemo(() => new Map(db.categories.filter((c) => c.kind === "Expense").map((c) => [c.name.toLowerCase(), c.name])), [db.categories]);
  const existing = useMemo(() => new Set(db.expenses.map((e) => `${e.expense_date}|${e.category}|${e.amount}|${e.notes ?? ""}`)), [db.expenses]);

  const rows = useMemo<Row[]>(() => {
    const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim());
    const sep = lines.some((l) => l.includes("\t")) ? "\t" : ",";
    const seen = new Set<string>();
    const out: Row[] = [];
    lines.forEach((l, i) => {
      let c = splitLine(l, sep);
      if (/^\d+$/.test(c[0] ?? "") && toISO(c[1] ?? "")) c = c.slice(1); // ignore a leading row-number column
      const date = toISO(c[0] ?? "");
      if (!date && i === 0) return; // header row
      const amount = parseFloat((c[2] ?? "").replace(/[₹,\s]|rs\.?|inr/gi, ""));
      const cat = cats.get((c[1] ?? "").toLowerCase());
      const r: Row = { line: i + 1, date: date ?? "", category: cat ?? c[1] ?? "", amount, method: toMethod(c[3] ?? ""), notes: c[4] ?? "" };
      if (!date) r.problem = "Date not understood";
      else if (!Number.isFinite(amount) || amount <= 0) r.problem = "Amount not understood";
      else if (!cat) r.problem = `Unknown category “${c[1] ?? ""}”`;
      else {
        const key = `${r.date}|${r.category}|${r.amount}|${r.notes}`;
        // skip rows already in the app (a re-import) but allow genuine repeats inside the pasted list
        if (existing.has(key) && !seen.has(key)) r.dup = true;
        seen.add(key);
      }
      out.push(r);
    });
    return out;
  }, [text, cats, existing]);

  const good = rows.filter((r) => !r.problem && !r.dup);
  const bad = rows.filter((r) => r.problem);
  const dups = rows.filter((r) => r.dup);

  async function createAccount() {
    setCreating(true); setErr(null);
    try {
      const a = await insert("accounts", { name: newAcc.name.trim(), kind: newAcc.kind, opening_balance: Math.max(0, parseFloat(newAcc.opening) || 0) });
      setAccount(a.id);
    } catch (x) { setErr((x as Error).message); }
    setCreating(false);
  }

  async function run() {
    if (!account) return;
    setBusy(true); setErr(null);
    let n = 0;
    try {
      for (const r of good) {
        const e: Omit<Expense, "id"> = {
          expense_date: r.date, category: r.category, amount: r.amount, method: r.method, account_id: account,
          vendor: "", reference: "", notes: r.notes, is_bill: false, due_date: null, paid: true,
        };
        await insert("expenses", e);
        n++;
      }
      setDone(`Imported ${n} expenses.`);
    } catch (x) {
      setErr(`Stopped after ${n} of ${good.length}: ${(x as Error).message}`);
    }
    setBusy(false);
  }

  return (
    <Sheet open wide onClose={onClose} title="Import expenses"
      footer={done ? <button className="btn-primary" onClick={onClose}>Close</button> : <>
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={busy || !account || good.length === 0} onClick={run}>
          {busy ? "Importing…" : `Import ${good.length} expenses`}
        </button>
      </>}>
      {done ? <p role="status" className="text-sm text-aqua">{done}</p> : (
        <div className="space-y-3.5">
          <p className="text-sm text-muted">Paste rows copied from a spreadsheet, or choose a CSV file. Columns in order: <strong>Date, Category, Amount, Method, Notes</strong> (a leading row-number column is ignored). Dates can be 2026-08-19 or 19/08/2026.</p>
          {db.accounts.length === 0 ? (
            <div className="space-y-3 rounded-xl border border-amber/30 bg-amber/10 p-3.5">
              <p className="text-sm"><strong>You have no accounts yet.</strong> Create the one these expenses were paid from; you can add more later in Bank Accounts &amp; Wallets.</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Account name"><Input value={newAcc.name} placeholder="e.g. HDFC Savings" onChange={(e) => setNewAcc({ ...newAcc, name: e.target.value })} /></Field>
                <Field label="Type"><Select value={newAcc.kind} onChange={(e) => setNewAcc({ ...newAcc, kind: e.target.value as AccountKind })}>{ACCOUNT_KINDS.map((k) => <option key={k}>{k}</option>)}</Select></Field>
                <Field label="Balance before these (₹)"><Input type="number" inputMode="decimal" min="0" value={newAcc.opening} onChange={(e) => setNewAcc({ ...newAcc, opening: e.target.value })} /></Field>
              </div>
              <button className="btn-primary" disabled={!newAcc.name.trim() || creating} onClick={createAccount}>{creating ? "Creating…" : "Create account"}</button>
            </div>
          ) : (
            <Field label="Account these were paid from" hint="All imported rows are recorded against this account, so its balance goes down by their total.">
              <AccountSelect value={account} onChange={setAccount} required />
            </Field>
          )}
          <Field label="CSV file (optional)">
            <input type="file" accept=".csv,text/csv,text/plain" className="field" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
          </Field>
          <Field label="Or paste rows here"><Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"2026-08-19\tFood & Dining\t₹ 40.00\tUPI / GPay\tSprite"} /></Field>
          {rows.length > 0 && (
            <div className="rounded-xl border border-edge/70 p-3 text-sm">
              <p><span className="font-medium text-aqua">{good.length}</span> ready · <span className="num">{money(good.reduce((s, r) => s + r.amount, 0))}</span>
                {dups.length > 0 && <> · <span className="text-amber">{dups.length} already in the app (skipped)</span></>}
                {bad.length > 0 && <> · <span className="text-coral">{bad.length} need fixing</span></>}</p>
              {bad.length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-coral">{bad.slice(0, 8).map((r) => <li key={r.line}>Row {r.line}: {r.problem}</li>)}</ul>}
            </div>
          )}
          {err && <p role="alert" className="text-sm text-coral">{err}</p>}
        </div>
      )}
    </Sheet>
  );
}
