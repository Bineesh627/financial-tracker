"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { moneyShort, money } from "@/lib/format";
import { NoData, PALETTE } from "./chart-kit";

const AXIS = { fontSize: 11, fill: "#8E96C4" };
const GRID = "#242C57";

function Tip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color?: string; payload?: { fill?: string } }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-edge bg-ink/95 px-3 py-2 text-xs shadow-glow backdrop-blur">
      {label && <p className="mb-1 font-medium text-text">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="num flex items-center gap-2 text-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color ?? p.payload?.fill }} />
          {p.name}: <span className="text-text">{money(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function IncomeVsExpenses({ data }: { data: { month: string; income: number; expenses: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} barGap={4}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="month" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={moneyShort} width={52} />
        <Tooltip content={<Tip />} cursor={{ fill: "rgba(139,124,255,.08)" }} />
        <Legend wrapperStyle={{ fontSize: 12, color: "#8E96C4" }} />
        <Bar dataKey="income" name="Income" fill="#3DE0C5" radius={[5, 5, 0, 0]} />
        <Bar dataKey="expenses" name="Expenses" fill="#FF6B81" radius={[5, 5, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CashFlowChart({ data }: { data: { month: string; cashflow: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data}>
        <defs>
          <linearGradient id="cf" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8B7CFF" stopOpacity={0.5} />
            <stop offset="100%" stopColor="#8B7CFF" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="month" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={moneyShort} width={52} />
        <Tooltip content={<Tip />} />
        <Area type="monotone" dataKey="cashflow" name="Net cash flow" stroke="#8B7CFF" strokeWidth={2.5} fill="url(#cf)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, height = 220, center }: { data: { name: string; value: number }[]; height?: number; center?: React.ReactNode }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <NoData />;
  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none">
            {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
          </Pie>
          <Tooltip content={<Tip />} />
        </PieChart>
      </ResponsiveContainer>
      {center && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{center}</div>}
    </div>
  );
}


export function PerformanceChart({ data }: { data: { name: string; invested: number; value: number }[] }) {
  if (!data.length) return <NoData label="No active investments" />;
  return (
    <ResponsiveContainer width="100%" height={Math.max(240, data.length * 44)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8 }}>
        <CartesianGrid stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={moneyShort} />
        <YAxis type="category" dataKey="name" tick={AXIS} axisLine={false} tickLine={false} width={96} />
        <Tooltip content={<Tip />} cursor={{ fill: "rgba(139,124,255,.08)" }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="invested" name="Invested" fill="#4A5390" radius={[0, 5, 5, 0]} />
        <Bar dataKey="value" name="Current value" fill="#8B7CFF" radius={[0, 5, 5, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ValueLine({ data }: { data: { date: string; value: number }[] }) {
  if (data.length < 2) return <NoData label="Add at least two valuations to see a trend" />;
  return (
    <ResponsiveContainer width="100%" height={180}>
      <LineChart data={data}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={moneyShort} width={52} domain={["auto", "auto"]} />
        <Tooltip content={<Tip />} />
        <Line type="monotone" dataKey="value" name="Value" stroke="#3DE0C5" strokeWidth={2.5} dot={{ r: 3 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
