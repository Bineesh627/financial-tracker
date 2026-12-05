"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight, ArrowUpRight, Banknote, Coins, HandCoins, Landmark, PiggyBank, Scale, TrendingUp, Wallet, Receipt,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { dashboard, rangeFor, type RangeKey } from "@/lib/calc";
import { cn, fmtDate, money, moneyShort, pct } from "@/lib/format";
import { Badge, Card, CardTitle, Empty, PageHeader } from "@/components/ui";
import { CashFlowChart, Donut, IncomeVsExpenses, PerformanceChart } from "@/components/charts-lazy";
import { LegendList, NoData } from "@/components/chart-kit";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "year", label: "This year" },
  { key: "custom", label: "Custom" },
];

function Kpi({
  label, value, icon: Icon, tone = "violet", sub, trend,
}: { label: string; value: string; icon: React.ElementType; tone?: "violet" | "aqua" | "coral" | "amber"; sub?: string; trend?: number }) {
  const c = { violet: "text-violet-soft bg-violet/15", aqua: "text-aqua bg-aqua/10", coral: "text-coral bg-coral/10", amber: "text-amber bg-amber/10" }[tone];
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted">{label}</p>
        <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg", c)}><Icon size={16} /></span>
      </div>
      <p className="num mt-2 truncate text-xl font-semibold tracking-tight sm:text-2xl" title={value}>{value}</p>
      {(sub || trend !== undefined) && (
        <p className="mt-1 flex items-center gap-1 text-xs text-muted">
          {trend !== undefined && (trend >= 0 ? <ArrowUpRight size={13} className="text-aqua" /> : <ArrowDownRight size={13} className="text-coral" />)}
          {sub}
        </p>
      )}
    </Card>
  );
}

export default function DashboardPage() {
  const { db } = useStore();
  const [key, setKey] = useState<RangeKey>("month");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const range = useMemo(() => rangeFor(key, custom), [key, custom]);
  const d = useMemo(() => dashboard(db, range), [db, range]);

  const followUps = useMemo(() => db.follow_ups
    .filter((f) => !f.done && f.due_date <= d.today)
    .map((f) => {
      const lead = db.leads.find((l) => l.id === f.lead_id);
      const inc = db.incomes.find((i) => i.id === f.income_id);
      return { f, who: lead?.name ?? db.contacts.find((c) => c.id === inc?.client_id)?.name ?? "Payment reminder", late: f.due_date < d.today };
    })
    .sort((a, b) => (a.f.due_date < b.f.due_date ? -1 : 1)), [db, d.today]);

  const gainPct = d.invested ? (d.unrealized / d.invested) * 100 : 0;
  const allocTotal = d.allocation.reduce((s, a) => s + a.value, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard"
        subtitle="Flows follow the date range below. Balances, receivables, loans and portfolio show where things stand today."
      />

      {/* range filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Date range">
          <div className="inline-flex gap-1 rounded-xl border border-edge bg-ink/70 p-1">
            {RANGES.map((r) => (
              <button
                key={r.key} role="tab" aria-selected={key === r.key} onClick={() => setKey(r.key)}
                className={cn("min-h-[36px] whitespace-nowrap rounded-lg px-3 text-sm transition", key === r.key ? "bg-violet text-void" : "text-muted hover:text-text")}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        {key === "custom" && (
          <div className="flex items-center gap-2">
            <input type="date" aria-label="From date" className="field !w-auto" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            <span className="text-muted">to</span>
            <input type="date" aria-label="To date" className="field !w-auto" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
          </div>
        )}
      </div>

      {/* hero: net worth + allocation ring */}
      <section className="glass relative overflow-hidden p-5 shadow-glow sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet/20 blur-3xl" />
        <div className="relative grid items-center gap-6 md:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="text-sm text-muted">Estimated net worth</p>
            <p className="num mt-1 bg-gradient-to-r from-text via-violet-soft to-aqua bg-[length:200%_auto] bg-clip-text text-4xl font-semibold tracking-tight text-transparent motion-safe:animate-sweep sm:text-6xl">
              {money(d.netWorth)}
            </p>
            <p className="mt-2 max-w-md text-sm text-muted">
              Cash {moneyShort(d.cash)} + portfolio {moneyShort(d.portfolio)} + loans owed to you {moneyShort(d.outstandingLoans)}{d.outstandingDebt > 0 && <> − debts you owe {moneyShort(d.outstandingDebt)}</>}. Receivables are not counted until they are paid.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge tone={d.netCashFlow >= 0 ? "good" : "bad"}>Cash flow {moneyShort(d.netCashFlow)}</Badge>
              <Badge tone={d.unrealized >= 0 ? "good" : "bad"}>Unrealized {pct(gainPct)}</Badge>
            </div>
          </div>
          <div className="mx-auto w-full max-w-[280px]">
            <Donut
              data={d.allocation} height={230}
              center={<div><p className="text-xs text-muted">Portfolio</p><p className="num text-lg font-semibold">{moneyShort(allocTotal)}</p></div>}
            />
          </div>
        </div>
      </section>

      {/* KPI grid */}
      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Total income received" value={moneyShort(d.incomeReceived)} icon={Banknote} tone="aqua" />
        <Kpi label="Total expenses" value={moneyShort(d.expenses)} icon={Receipt} tone="coral" />
        <Kpi label="Net cash flow" value={moneyShort(d.netCashFlow)} icon={Scale} tone={d.netCashFlow >= 0 ? "aqua" : "coral"} trend={d.netCashFlow} sub={d.netCashFlow >= 0 ? "Saved this period" : "Overspent this period"} />
        <Kpi label="Available cash" value={moneyShort(d.cash)} icon={Wallet} sub="Across all accounts" />
        <Kpi label="Outstanding receivables" value={moneyShort(d.receivables)} icon={Coins} tone="amber" sub="Unpaid client balances" />
        <Kpi label="Outstanding receivable" value={moneyShort(d.outstandingLoans)} icon={HandCoins} tone="amber" sub="Owed to you" />
        <Kpi label="Invested capital" value={moneyShort(d.invested)} icon={PiggyBank} sub="Active holdings" />
        <Kpi label="Portfolio value" value={moneyShort(d.portfolio)} icon={TrendingUp} tone="aqua" />
        <Kpi label="Investment gain / loss" value={moneyShort(d.unrealized)} icon={TrendingUp} tone={d.unrealized >= 0 ? "aqua" : "coral"} trend={d.unrealized} sub={`${pct(gainPct)} unrealized · ${moneyShort(d.realized)} realized`} />
        <Kpi label="Estimated net worth" value={moneyShort(d.netWorth)} icon={Landmark} />
      </section>

      {/* charts */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card><CardTitle>Monthly income vs expenses</CardTitle><IncomeVsExpenses data={d.monthly} /></Card>
        <Card><CardTitle>Monthly cash flow</CardTitle><CashFlowChart data={d.monthly} /></Card>
        <Card>
          <CardTitle>Expense breakdown by category</CardTitle>
          <Donut data={d.byCategory} /><LegendList data={d.byCategory} />
        </Card>
        <Card>
          <CardTitle>Income sources</CardTitle>
          <Donut data={d.bySource} /><LegendList data={d.bySource} />
        </Card>
        <Card>
          <CardTitle>Investment portfolio allocation</CardTitle>
          <Donut data={d.allocation} /><LegendList data={d.allocation} />
        </Card>
        <Card><CardTitle>Investment performance</CardTitle><PerformanceChart data={d.performance} /></Card>
      </section>

      {/* widgets */}
      <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardTitle aside={<Link href="/transactions" className="text-xs text-violet-soft hover:underline">View all</Link>}>Recent transactions</CardTitle>
          {d.recent.length ? (
            <ul className="divide-y divide-edge/50">
              {d.recent.map((r) => (
                <li key={r.key} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm">{r.description}</p>
                    <p className="text-xs text-muted">{r.type} · {fmtDate(r.date)}</p>
                  </div>
                  <span className={cn("num shrink-0 text-sm font-medium", r.type === "Account Transfer" ? "text-muted" : r.signed >= 0 ? "text-aqua" : "text-coral")}>
                    {r.type === "Account Transfer" ? money(r.amount) : `${r.signed >= 0 ? "+" : "−"}${money(Math.abs(r.signed))}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : <Empty title="No transactions yet" hint="Record income or an expense and it appears here." />}
        </Card>

        <Card>
          <CardTitle aside={<Link href="/crm?tab=followups" className="text-xs text-violet-soft hover:underline">Open</Link>}>Follow-ups due</CardTitle>
          {followUps.length ? (
            <ul className="divide-y divide-edge/50">
              {followUps.slice(0, 6).map(({ f, who, late }) => (
                <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm">{who}</p>
                    <p className="truncate text-xs text-muted">{f.channel} · {f.note || "Follow up"}</p>
                  </div>
                  <Badge tone={late ? "bad" : "warn"}>{late ? "Overdue" : "Today"}</Badge>
                </li>
              ))}
            </ul>
          ) : <Empty title="Nothing due today" hint="Follow-ups for leads and late payments appear here." />}
        </Card>

        <Card>
          <CardTitle aside={<Link href="/crm?tab=pending" className="text-xs text-violet-soft hover:underline">Open</Link>}>Upcoming receivables</CardTitle>
          {d.upcomingReceivables.length ? (
            <ul className="divide-y divide-edge/50">
              {d.upcomingReceivables.slice(0, 6).map(({ i, remaining }) => {
                const late = i.due_date! < d.today;
                return (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm">{i.project_name}</p>
                      <p className="text-xs text-muted">Due {fmtDate(i.due_date)}</p>
                    </div>
                    <div className="text-right"><p className="num text-sm font-medium">{money(remaining)}</p>{late && <Badge tone="bad">Overdue</Badge>}</div>
                  </li>
                );
              })}
            </ul>
          ) : <Empty title="Nothing due in the next 30 days" />}
        </Card>

        <Card>
          <CardTitle aside={<Link href="/loans" className="text-xs text-violet-soft hover:underline">Open</Link>}>Pending loan repayments</CardTitle>
          {d.pendingLoans.length ? (
            <ul className="divide-y divide-edge/50">
              {d.pendingLoans.slice(0, 6).map(({ l, outstanding, overdue }) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm">{l.borrower_name}</p>
                    <p className="text-xs text-muted">Expected {fmtDate(l.expected_date)}</p>
                  </div>
                  <div className="text-right"><p className="num text-sm font-medium">{money(outstanding)}</p>{overdue > 0 && <Badge tone="bad">{overdue}d overdue</Badge>}</div>
                </li>
              ))}
            </ul>
          ) : <Empty title="No loans outstanding" />}
        </Card>

        <Card>
          <CardTitle aside={<Link href="/expenses" className="text-xs text-violet-soft hover:underline">Open</Link>}>Upcoming bills</CardTitle>
          {d.upcomingBills.length ? (
            <ul className="divide-y divide-edge/50">
              {d.upcomingBills.slice(0, 6).map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm">{b.vendor || b.category}</p>
                    <p className="text-xs text-muted">Due {fmtDate(b.due_date)}</p>
                  </div>
                  <p className="num text-sm font-medium">{money(b.amount)}</p>
                </li>
              ))}
            </ul>
          ) : <Empty title="No bills coming up" hint="Add an expense and mark it as an upcoming bill." />}
        </Card>

        <Card className="xl:col-span-2">
          <CardTitle aside={<Link href="/investments" className="text-xs text-violet-soft hover:underline">Open</Link>}>Recent investments</CardTitle>
          {d.recentInvestments.length ? (
            <ul className="grid gap-x-6 sm:grid-cols-2 sm:divide-y-0">
              {d.recentInvestments.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 border-b border-edge/50 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm">{i.name}</p>
                    <p className="text-xs text-muted">{i.asset_type} · {fmtDate(i.investment_date)}</p>
                  </div>
                  <p className="num text-sm font-medium">{money(i.invested_capital)}</p>
                </li>
              ))}
            </ul>
          ) : <NoData label="No investments yet" />}
        </Card>
      </section>
    </div>
  );
}
