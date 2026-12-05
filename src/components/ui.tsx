"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/format";

/* ------------------------------ page chrome ------------------------------ */

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-prose text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("glass p-4 sm:p-5", className)} {...rest}>{children}</div>;
}

export function CardTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-sm font-medium text-muted">{children}</h2>
      {aside}
    </div>
  );
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-edge px-4 py-10 text-center">
      <p className="font-medium">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted">{hint}</p>}
      {action}
    </div>
  );
}

/* --------------------------------- badges -------------------------------- */

const TONES = {
  good: "border-aqua/30 bg-aqua/10 text-aqua",
  bad: "border-coral/30 bg-coral/10 text-coral",
  warn: "border-amber/30 bg-amber/10 text-amber",
  info: "border-violet/30 bg-violet/10 text-violet-soft",
  neutral: "border-edge bg-edge/30 text-muted",
} as const;

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", TONES[tone])}>
      {children}
    </span>
  );
}

export function statusTone(s: string): keyof typeof TONES {
  if (/Fully Paid|Fully Settled/.test(s)) return "good";
  if (/Partial/.test(s)) return "info";
  if (/Unpaid|Pending$/.test(s)) return "bad";
  if (/Pending Clearance|Upcoming/.test(s)) return "warn";
  return "neutral";
}

export function Progress({ value, tone = "violet" }: { value: number; tone?: "violet" | "aqua" | "coral" }) {
  const c = { violet: "bg-violet", aqua: "bg-aqua", coral: "bg-coral" }[tone];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-edge/60" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-[width] duration-500", c)} style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }} />
    </div>
  );
}

/* ------------------------------ form controls ----------------------------- */

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted/80">{hint}</span>}
    </label>
  );
}

export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cn("field", p.className)} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea rows={3} {...p} className={cn("field resize-y", p.className)} />
);
export function Select({ children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cn("field appearance-none bg-[length:16px] pr-8", p.className)}>{children}</select>;
}

/* ---------------------------- dialog / bottom sheet ----------------------- */

export function Sheet({
  open, onClose, title, children, footer,
}: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector<HTMLElement>("input,select,textarea,button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" className="absolute inset-0 bg-void/70 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={ref}
        className="glass relative flex max-h-[92dvh] w-full flex-col rounded-b-none border-b-0 bg-ink/95 shadow-glow animate-rise sm:max-w-xl sm:rounded-2xl sm:border-b"
      >
        <div className="flex items-center justify-between border-b border-edge/70 px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="btn-ghost !min-h-[36px] !px-2" aria-label="Close dialog"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div
            className="flex flex-wrap justify-end gap-2.5 border-t border-edge/70 px-5 pt-4 max-sm:[&>button]:flex-1 [&>button]:whitespace-nowrap"
            // extra room below the buttons, plus the phone's home-indicator inset when there is one
            style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom, 0px))" }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Confirm({
  open, onClose, onConfirm, title, message,
}: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; message: string }) {
  return (
    <Sheet
      open={open} onClose={onClose} title={title}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Keep it</button>
        <button className="btn-danger" onClick={() => { onConfirm(); onClose(); }}>Delete</button>
      </>}
    >
      <p className="text-sm text-muted">{message}</p>
    </Sheet>
  );
}

/* ---------------------------- responsive table ---------------------------- */
/** On md+ it renders a table; on phones every row becomes a labelled card. */

export interface Col<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  align?: "right";
  /** hide on phone cards (e.g. duplicate info) */
  hideOnCard?: boolean;
  primary?: boolean;
}

export function DataTable<T extends { id?: string; key?: string }>({
  rows, cols, onRowClick, empty,
}: { rows: T[]; cols: Col<T>[]; onRowClick?: (r: T) => void; empty?: React.ReactNode }) {
  if (!rows.length) return <>{empty ?? <Empty title="Nothing here yet" />}</>;
  const rid = (r: T, i: number) => r.id ?? r.key ?? String(i);
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-edge text-left text-xs text-muted">
              {cols.map((c) => (
                <th key={c.key} className={cn("px-3 py-2.5 font-medium", c.align === "right" && "text-right")}>{c.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={rid(r, i)}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={cn("border-b border-edge/50 transition hover:bg-violet/5", onRowClick && "cursor-pointer")}
              >
                {cols.map((c) => (
                  <td key={c.key} className={cn("num px-3 py-3 align-middle", c.align === "right" && "text-right")}>{c.render(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-2.5 md:hidden">
        {rows.map((r, i) => {
          const primary = cols.find((c) => c.primary) ?? cols[0];
          return (
            <li key={rid(r, i)}>
              <div
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={cn("rounded-xl border border-edge/70 bg-ink/50 p-3.5", onRowClick && "active:bg-violet/10")}
              >
                <div className="mb-2 font-medium">{primary.render(r)}</div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  {cols.filter((c) => c !== primary && !c.hideOnCard).map((c) => (
                    <div key={c.key} className="min-w-0">
                      <dt className="text-xs text-muted">{c.header}</dt>
                      <dd className="num truncate">{c.render(r)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* ------------------------------ export menu ------------------------------- */

import { exportCSV, exportExcel, exportPDF, type ExportTable } from "@/lib/export";
import { Download } from "lucide-react";

export function ExportMenu({ table }: { table: () => ExportTable }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="hidden items-center gap-1 text-xs text-muted sm:inline-flex"><Download size={14} /> Export</span>
      <button className="btn-ghost !min-h-[36px] !px-3" onClick={() => exportCSV(table())}>CSV</button>
      <button className="btn-ghost !min-h-[36px] !px-3" onClick={() => exportExcel(table())}>Excel</button>
      <button className="btn-ghost !min-h-[36px] !px-3" onClick={() => exportPDF(table())}>PDF</button>
    </div>
  );
}

/* ----------------------------- password input ----------------------------- */

import { Eye, EyeOff } from "lucide-react";
import { useState as useShowState } from "react";

export function PasswordInput(p: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useShowState(false);
  return (
    <div className="relative">
      <input {...p} type={show ? "text" : "password"} className={cn("field pr-11", p.className)} />
      <button
        type="button" onClick={() => setShow((v) => !v)} aria-pressed={show}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-text"
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}
