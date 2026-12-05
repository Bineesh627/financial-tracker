"use client";

import { useMemo, useState } from "react";
import { History, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { impliedCagr, investmentSummary } from "@/lib/calc";
import { fmtDate, money, moneyShort, pct, todayISO } from "@/lib/format";
import { ASSET_TYPES, type AssetType, type Investment } from "@/lib/types";
import { Badge, Card, CardTitle, Confirm, DataTable, Empty, ExportMenu, Field, Input, PageHeader, Select, Sheet, Textarea, type Col } from "@/components/ui";
import { AccountSelect, num } from "@/components/pickers";
import { Donut, ValueLine } from "@/components/charts-lazy";
import { LegendList } from "@/components/chart-kit";

type Row = Investment & ReturnType<typeof investmentSummary> & { cagr: number };

export default function InvestmentsPage() {
  const { db, insert, update, remove } = useStore();
  const { canWrite } = useAuth();
  const [tab, setTab] = useState<"held" | "sold">("held");
  const [type, setType] = useState("");
  const [editing, setEditing] = useState<Investment | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const all: Row[] = useMemo(() => db.investments.map((i) => ({ ...i, ...investmentSummary(i), cagr: impliedCagr(i) })), [db.investments]);
  const held = all.filter((i) => !i.sold);
  const sold = all.filter((i) => i.sold);
  const rows = (tab === "held" ? held : sold).filter((i) => !type || i.asset_type === type);

  const invested = held.reduce((s, i) => s + i.invested_capital, 0);
  const value = held.reduce((s, i) => s + i.current_value, 0);
  const unrealized = value - invested;
  const realized = sold.reduce((s, i) => s + i.realized, 0);
  const alloc = Object.entries(held.reduce<Record<string, number>>((m, i) => ({ ...m, [i.asset_type]: (m[i.asset_type] ?? 0) + i.current_value }), {})).map(([name, v]) => ({ name, value: v }));
  const open = all.find((i) => i.id === openId) ?? null;

  const cols: Col<Row>[] = [
    { key: "n", header: "Asset", primary: true, render: (r) => <div><p className="font-medium">{r.name}</p><p className="text-xs text-muted">{r.asset_type}</p></div> },
    { key: "d", header: "Bought", render: (r) => fmtDate(r.investment_date) },
    { key: "i", header: "Invested", align: "right", render: (r) => money(r.invested_capital) },
    tab === "held"
      ? { key: "v", header: "Current value", align: "right", render: (r) => money(r.current_value) }
      : { key: "v", header: "Sale proceeds", align: "right", render: (r) => money(r.sale_proceeds ?? 0) },
    { key: "g", header: tab === "held" ? "Unrealized" : "Realized", align: "right", render: (r) => {
        const g = tab === "held" ? r.unrealized : r.realized;
        return <span className={g >= 0 ? "text-aqua" : "text-coral"}>{g >= 0 ? "+" : "−"}{money(Math.abs(g))} ({pct(r.gainPct)})</span>;
      } },
    { key: "t", header: "Target CAGR", align: "right", render: (r) => pct(r.target_cagr) },
    ...(tab === "held" ? [{ key: "c", header: "Actual CAGR", align: "right" as const, render: (r: Row) => <span className={r.cagr >= r.target_cagr ? "text-aqua" : "text-amber"}>{pct(r.cagr)}</span> }] : []),
  ];

  return (
    <div>
      <PageHeader title="Investments & Portfolio" subtitle="Values are updated by you, never fetched from markets. Add a valuation whenever you want a fresh snapshot."
        actions={<>
          <ExportMenu table={() => ({
            title: "Investments",
            columns: ["Asset", "Type", "Date", "Invested", "Units", "Purchase price", "Current price", "Current value", "Unrealized", "Realized", "Target CAGR %", "Status"],
            rows: all.map((r) => [r.name, r.asset_type, r.investment_date, r.invested_capital, r.units, r.purchase_price, r.current_price, r.current_value, r.unrealized, r.realized, r.target_cagr, r.sold ? "Sold" : "Held"]),
          })} />
          {canWrite && <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add investment</button>}
        </>} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5"><p className="text-xs text-muted">Invested capital</p><p className="num text-lg font-semibold">{money(invested)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Portfolio value</p><p className="num text-lg font-semibold">{money(value)}</p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Unrealized gain (still held)</p><p className={`num text-lg font-semibold ${unrealized >= 0 ? "text-aqua" : "text-coral"}`}>{money(unrealized)} <span className="text-xs">{pct(invested ? (unrealized / invested) * 100 : 0)}</span></p></Card>
        <Card className="p-3.5"><p className="text-xs text-muted">Realized gain (sold)</p><p className={`num text-lg font-semibold ${realized >= 0 ? "text-aqua" : "text-coral"}`}>{money(realized)}</p></Card>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card><CardTitle>Allocation</CardTitle><Donut data={alloc} height={200} center={<p className="num text-base font-semibold">{moneyShort(value)}</p>} /><LegendList data={alloc} /></Card>
        <Card>
          <div role="tablist" className="mb-3 inline-flex gap-1 rounded-xl border border-edge bg-ink/70 p-1">
            {(["held", "sold"] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={`min-h-[36px] rounded-lg px-4 text-sm ${tab === t ? "bg-violet text-void" : "text-muted hover:text-text"}`}>
                {t === "held" ? `Holdings (${held.length})` : `Sold (${sold.length})`}
              </button>
            ))}
          </div>
          <Select aria-label="Filter by asset type" className="mb-3" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All asset types</option>{ASSET_TYPES.map((a) => <option key={a}>{a}</option>)}
          </Select>
          <DataTable rows={rows} cols={cols} onRowClick={(r) => setOpenId(r.id)} empty={<Empty title={tab === "held" ? "No active holdings" : "Nothing sold yet"} hint="Gains on sold assets are realized; gains on held assets are unrealized." />} />
        </Card>
      </div>

      {editing && <InvestmentForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSave={async (v) => {
          if (editing === "new") {
            const created = await insert("investments", v);
            await insert("valuations", { investment_id: created.id, valuation_date: v.investment_date, price: v.current_price, value: v.current_value });
          } else await update("investments", editing.id, v);
          setEditing(null);
        }} />}
      {open && <DetailSheet inv={open} canWrite={canWrite} onClose={() => setOpenId(null)} onEdit={() => { setEditing(open); setOpenId(null); }}
        onDelete={async () => { await remove("investments", open.id); setOpenId(null); }} />}
    </div>
  );
}

function InvestmentForm({ initial, onClose, onSave }: { initial: Investment | null; onClose: () => void; onSave: (v: Omit<Investment, "id">) => Promise<void> }) {
  const [f, setF] = useState({
    name: initial?.name ?? "", asset_type: (initial?.asset_type ?? "Mutual Fund") as AssetType, investment_date: initial?.investment_date ?? todayISO(),
    invested_capital: String(initial?.invested_capital ?? ""), units: String(initial?.units ?? 1), purchase_price: String(initial?.purchase_price ?? ""),
    target_cagr: String(initial?.target_cagr ?? ""), current_price: String(initial?.current_price ?? ""), current_value: String(initial?.current_value ?? ""),
    notes: initial?.notes ?? "", account_id: initial?.account_id ?? (null as string | null),
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const units = num(f.units) || 1;
  const valid = f.name.trim() && num(f.invested_capital) > 0 && f.account_id;

  return (
    <Sheet open onClose={onClose} title={initial ? "Edit investment" : "Add investment"}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!valid} onClick={() => onSave({
          name: f.name.trim(), asset_type: f.asset_type, investment_date: f.investment_date, invested_capital: num(f.invested_capital), units,
          purchase_price: num(f.purchase_price) || num(f.invested_capital) / units, target_cagr: num(f.target_cagr),
          current_price: num(f.current_price) || num(f.invested_capital) / units, current_value: num(f.current_value) || num(f.invested_capital),
          notes: f.notes, account_id: f.account_id, sold: initial?.sold ?? false, sale_date: initial?.sale_date ?? null, sale_proceeds: initial?.sale_proceeds,
        })}>Save investment</button></>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Asset / fund name"><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></Field></div>
        <Field label="Asset type"><Select value={f.asset_type} onChange={(e) => set("asset_type", e.target.value as AssetType)}>{ASSET_TYPES.map((a) => <option key={a}>{a}</option>)}</Select></Field>
        <Field label="Investment date"><Input type="date" value={f.investment_date} onChange={(e) => set("investment_date", e.target.value)} /></Field>
        <Field label="Invested capital (₹)"><Input type="number" inputMode="decimal" min="0" value={f.invested_capital} onChange={(e) => set("invested_capital", e.target.value)} /></Field>
        <Field label="Units / quantity"><Input type="number" inputMode="decimal" min="0" step="any" value={f.units} onChange={(e) => set("units", e.target.value)} /></Field>
        <Field label="Purchase price per unit (₹)"><Input type="number" inputMode="decimal" min="0" step="any" value={f.purchase_price} onChange={(e) => set("purchase_price", e.target.value)} /></Field>
        <Field label="Target CAGR (%)"><Input type="number" inputMode="decimal" step="0.1" value={f.target_cagr} onChange={(e) => set("target_cagr", e.target.value)} /></Field>
        <Field label="Current price per unit (₹)"><Input type="number" inputMode="decimal" min="0" step="any" value={f.current_price}
          onChange={(e) => setF((p) => ({ ...p, current_price: e.target.value, current_value: String(Math.round(num(e.target.value) * units * 100) / 100) }))} /></Field>
        <Field label="Current value (₹)"><Input type="number" inputMode="decimal" min="0" value={f.current_value}
          onChange={(e) => setF((p) => ({ ...p, current_value: e.target.value, current_price: String(Math.round((num(e.target.value) / units) * 10000) / 10000) }))} /></Field>
        <div className="sm:col-span-2"><Field label="Paid from"><AccountSelect value={f.account_id} onChange={(v) => set("account_id", v)} required /></Field></div>
        <div className="sm:col-span-2"><Field label="Notes"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field></div>
      </div>
    </Sheet>
  );
}

function DetailSheet({ inv, canWrite, onClose, onEdit, onDelete }: { inv: Row; canWrite: boolean; onClose: () => void; onEdit: () => void; onDelete: () => Promise<void> }) {
  const { db, insert, update, remove } = useStore();
  const [mode, setMode] = useState<"view" | "value" | "sell">("view");
  const [confirm, setConfirm] = useState(false);
  const [v, setV] = useState({ date: todayISO(), value: String(inv.current_value) });
  const [s, setS] = useState({ date: todayISO(), proceeds: String(inv.current_value), account_id: inv.account_id });
  const history = db.valuations.filter((x) => x.investment_id === inv.id).sort((a, b) => (a.valuation_date < b.valuation_date ? -1 : 1));

  async function saveValuation() {
    const value = num(v.value);
    const price = Math.round((value / (inv.units || 1)) * 10000) / 10000;
    const existing = history.find((h) => h.valuation_date === v.date);
    if (existing) await remove("valuations", existing.id); // one valuation per day, last entry wins
    await insert("valuations", { investment_id: inv.id, valuation_date: v.date, price, value });
    const latest = [...history.filter((h) => h.valuation_date !== v.date), { valuation_date: v.date }].sort((a, b) => (a.valuation_date < b.valuation_date ? 1 : -1))[0];
    if (latest.valuation_date === v.date) await update("investments", inv.id, { current_value: value, current_price: price });
    setMode("view");
  }

  return (
    <Sheet open onClose={onClose} title={inv.name}
      footer={canWrite ? <>
        <button className="btn-danger" onClick={() => setConfirm(true)}><Trash2 size={15} /> Delete</button>
        <button className="btn-ghost" onClick={onEdit}>Edit details</button>
        {!inv.sold && <button className="btn-ghost" onClick={() => setMode("sell")}>Record sale</button>}
        {!inv.sold && <button className="btn-primary" onClick={() => setMode("value")}><History size={16} /> Update value</button>}
      </> : undefined}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone="info">{inv.asset_type}</Badge>
        <Badge tone={inv.sold ? "neutral" : "good"}>{inv.sold ? "Sold" : "Held"}</Badge>
        <span className="text-xs text-muted">Bought {fmtDate(inv.investment_date)} · {inv.units} units @ {money(inv.purchase_price, true)}</span>
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-ink/70 p-2.5"><p className="text-xs text-muted">Invested</p><p className="num text-sm font-semibold">{money(inv.invested_capital)}</p></div>
        <div className="rounded-xl bg-ink/70 p-2.5"><p className="text-xs text-muted">{inv.sold ? "Sold for" : "Value now"}</p><p className="num text-sm font-semibold">{money(inv.sold ? inv.sale_proceeds ?? 0 : inv.current_value)}</p></div>
        <div className="rounded-xl bg-ink/70 p-2.5"><p className="text-xs text-muted">{inv.sold ? "Realized" : "Unrealized"}</p>
          <p className={`num text-sm font-semibold ${(inv.sold ? inv.realized : inv.unrealized) >= 0 ? "text-aqua" : "text-coral"}`}>{pct(inv.gainPct)}</p></div>
      </div>

      {mode === "value" && (
        <div className="mb-4 space-y-3 rounded-xl border border-violet/30 bg-violet/5 p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valuation date"><Input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
            <Field label="Current value (₹)"><Input type="number" inputMode="decimal" min="0" value={v.value} onChange={(e) => setV({ ...v, value: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setMode("view")}>Cancel</button><button className="btn-primary" disabled={num(v.value) < 0 || !v.value} onClick={saveValuation}>Save valuation</button></div>
        </div>
      )}
      {mode === "sell" && (
        <div className="mb-4 space-y-3 rounded-xl border border-amber/30 bg-amber/5 p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Sale date"><Input type="date" value={s.date} onChange={(e) => setS({ ...s, date: e.target.value })} /></Field>
            <Field label="Sale proceeds (₹)"><Input type="number" inputMode="decimal" min="0" value={s.proceeds} onChange={(e) => setS({ ...s, proceeds: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="Proceeds received into"><AccountSelect value={s.account_id} onChange={(a) => setS({ ...s, account_id: a })} required /></Field></div>
          </div>
          <p className="text-xs text-muted">Realized gain: <span className="num">{money(num(s.proceeds) - inv.invested_capital)}</span>. This moves the asset out of your unrealized portfolio.</p>
          <div className="flex justify-end gap-2"><button className="btn-ghost" onClick={() => setMode("view")}>Cancel</button>
            <button className="btn-primary" disabled={!s.account_id || !s.proceeds} onClick={async () => { await update("investments", inv.id, { sold: true, sale_date: s.date, sale_proceeds: num(s.proceeds), account_id: s.account_id }); setMode("view"); }}>Record sale</button></div>
        </div>
      )}

      <h3 className="mb-2 text-sm font-medium text-muted">Valuation history</h3>
      <ValueLine data={history.map((h) => ({ date: fmtDate(h.valuation_date), value: h.value }))} />
      {history.length > 0 && (
        <ul className="mt-3 divide-y divide-edge/50 text-sm">
          {[...history].reverse().map((h) => (
            <li key={h.id} className="flex items-center justify-between py-2"><span className="text-muted">{fmtDate(h.valuation_date)}</span><span className="num">{money(h.value)}</span></li>
          ))}
        </ul>
      )}
      {inv.notes && <p className="mt-4 text-sm text-muted">{inv.notes}</p>}
      <Confirm open={confirm} onClose={() => setConfirm(false)} onConfirm={onDelete} title="Delete this investment?" message="Its valuation history goes with it, and account balances change to match." />
    </Sheet>
  );
}
