"use client";

import { useMemo, useState } from "react";
import { startOfMonth, startOfYear, format } from "date-fns";
import { useStore } from "@/lib/store";
import { money, cn } from "@/lib/format";
import { REPORTS, buildReport, type ReportId } from "@/lib/reports";
import { Card, Empty, ExportMenu, Field, Input, PageHeader, Select } from "@/components/ui";

export default function ReportsPage() {
  const { db } = useStore();
  const now = new Date();
  const [id, setId] = useState<ReportId>("monthly");
  const [p, setP] = useState({
    from: format(startOfYear(now), "yyyy-MM-dd"), to: format(now, "yyyy-MM-dd"),
    month: format(startOfMonth(now), "yyyy-MM"), year: String(now.getFullYear()),
  });

  const meta = REPORTS.find((r) => r.id === id)!;
  const report = useMemo(() => buildReport(id, db, p), [id, db, p]);
  const fmt = (v: string | number, col: number) => (typeof v === "number" && report.moneyCols.includes(col) ? money(v) : String(v));
  const years = Array.from({ length: 6 }, (_, i) => String(now.getFullYear() - i));

  return (
    <div>
      <PageHeader title="Analytics & Reports" subtitle="Pick a report, set the period, and export it for your accountant."
        actions={<ExportMenu table={() => ({
          title: report.title, columns: report.columns,
          rows: [...report.rows, ...(report.footer ? [report.footer] : [])],
        })} />} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="min-w-0 p-2 lg:self-start">
          <nav aria-label="Reports" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {REPORTS.map((r) => (
              <button key={r.id} onClick={() => setId(r.id)} aria-current={id === r.id}
                className={cn("min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-3 text-left text-sm transition", id === r.id ? "bg-violet/15 text-text shadow-[inset_2px_0_0_#8B7CFF]" : "text-muted hover:bg-edge/40 hover:text-text")}>
                {r.label}
              </button>
            ))}
          </nav>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <h2 className="mb-3 text-lg font-semibold">{meta.label}</h2>
            {meta.control === "range" && (
              <div className="grid max-w-md grid-cols-2 gap-3">
                <Field label="From"><Input type="date" value={p.from} onChange={(e) => setP({ ...p, from: e.target.value })} /></Field>
                <Field label="To"><Input type="date" value={p.to} onChange={(e) => setP({ ...p, to: e.target.value })} /></Field>
              </div>
            )}
            {meta.control === "month" && <div className="max-w-xs"><Field label="Month"><Input type="month" value={p.month} onChange={(e) => setP({ ...p, month: e.target.value })} /></Field></div>}
            {meta.control === "year" && <div className="max-w-xs"><Field label="Year"><Select value={p.year} onChange={(e) => setP({ ...p, year: e.target.value })}>{years.map((y) => <option key={y}>{y}</option>)}</Select></Field></div>}
            {meta.control === "none" && <p className="text-sm text-muted">This report shows where things stand today.</p>}
          </Card>

          <Card>
            {report.rows.length ? (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b border-edge text-left text-xs text-muted">
                      {report.columns.map((c, i) => <th key={c} className={cn("px-3 py-2.5 font-medium", report.moneyCols.includes(i) && "text-right")}>{c}</th>)}
                    </tr></thead>
                    <tbody>
                      {report.rows.map((r, ri) => (
                        <tr key={ri} className="border-b border-edge/50">
                          {r.map((v, ci) => <td key={ci} className={cn("num px-3 py-2.5", report.moneyCols.includes(ci) && "text-right")}>{fmt(v, ci)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                    {report.footer && (
                      <tfoot><tr className="font-semibold">
                        {report.footer.map((v, ci) => <td key={ci} className={cn("num px-3 py-3", report.moneyCols.includes(ci) && "text-right")}>{fmt(v, ci)}</td>)}
                      </tr></tfoot>
                    )}
                  </table>
                </div>
                <ul className="space-y-2.5 md:hidden">
                  {[...report.rows, ...(report.footer ? [report.footer] : [])].map((r, ri) => (
                    <li key={ri} className="rounded-xl border border-edge/70 bg-ink/50 p-3.5">
                      <p className="mb-2 font-medium">{fmt(r[0], 0)}</p>
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                        {r.slice(1).map((v, ci) => v === "" ? null : (
                          <div key={ci} className="min-w-0"><dt className="text-xs text-muted">{report.columns[ci + 1]}</dt><dd className="num truncate">{fmt(v, ci + 1)}</dd></div>
                        ))}
                      </dl>
                    </li>
                  ))}
                </ul>
              </>
            ) : <Empty title="Nothing to report for this period" hint="Widen the dates, or add records first." />}
          </Card>
        </div>
      </div>
    </div>
  );
}
