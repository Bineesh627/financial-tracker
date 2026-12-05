"use client";

// light chart helpers: no recharts, so they can load with the page
export const PALETTE = ["#8B7CFF", "#3DE0C5", "#FFB547", "#FF6B81", "#5BC0FF", "#C792EA", "#7EE787", "#FF9E64", "#9AA5FF", "#F78FB3", "#6EE7B7"];

export function NoData({ label = "No data in this period" }: { label?: string }) {
  return <div className="grid h-full min-h-[160px] place-items-center text-sm text-muted">{label}</div>;
}

export function LegendList({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  return (
    <ul className="mt-3 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
      {data.map((d, i) => (
        <li key={d.name} className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2 text-muted">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="truncate">{d.name}</span>
          </span>
          <span className="num text-text">{((d.value / total) * 100).toFixed(0)}%</span>
        </li>
      ))}
    </ul>
  );
}
