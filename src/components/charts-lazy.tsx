"use client";

import dynamic from "next/dynamic";

// recharts is large: load it after the page shell renders instead of blocking first paint
const Skeleton = () => <div className="h-[220px] animate-pulse rounded-xl bg-edge/30" aria-hidden />;
const lazy = <K extends string>(name: K) =>
  dynamic(() => import("./charts").then((m) => m[name as keyof typeof m] as React.ComponentType<never>), { ssr: false, loading: Skeleton });

export const IncomeVsExpenses = lazy("IncomeVsExpenses") as typeof import("./charts").IncomeVsExpenses;
export const CashFlowChart = lazy("CashFlowChart") as typeof import("./charts").CashFlowChart;
export const Donut = lazy("Donut") as typeof import("./charts").Donut;
export const PerformanceChart = lazy("PerformanceChart") as typeof import("./charts").PerformanceChart;
export const ValueLine = lazy("ValueLine") as typeof import("./charts").ValueLine;
