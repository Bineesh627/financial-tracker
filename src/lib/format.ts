import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, parseISO, differenceInCalendarDays } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

const inrFixed2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Whole rupees show without decimals (₹401); anything with paise keeps both digits (₹400.90). */
export const money = (n: number, decimals = false) => {
  const v = Number.isFinite(n) ? n : 0;
  if (decimals) return inrFixed2.format(v);
  return Math.abs(v - Math.round(v)) < 0.005 ? inr.format(v) : inrFixed2.format(v);
};

/** Lakh / crore short form, e.g. ₹12.4L, ₹1.2Cr */
export function moneyShort(n: number) {
  const v = Number.isFinite(n) ? n : 0;
  const a = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)}Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(2)}L`;
  if (a >= 1e3) return `${sign}₹${(a / 1e3).toFixed(1)}K`;
  return Math.abs(a - Math.round(a)) < 0.005 ? `${sign}₹${a.toFixed(0)}` : `${sign}₹${a.toFixed(2)}`;
}

export const pct = (n: number, d = 1) => `${(Number.isFinite(n) ? n : 0).toFixed(d)}%`;

export const fmtDate = (s?: string | null) => {
  if (!s) return "—";
  try {
    return format(parseISO(s), "dd MMM yyyy");
  } catch {
    return s;
  }
};

export const todayISO = () => format(new Date(), "yyyy-MM-dd");

export const daysOverdue = (due?: string | null, from = todayISO()) => {
  if (!due) return 0;
  const d = differenceInCalendarDays(parseISO(from), parseISO(due));
  return d > 0 ? d : 0;
};

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Digits only, with India's +91 added to 10-digit numbers. Returns null if there is no usable number. */
export function phoneDigits(phone?: string | null): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length >= 11 && d.length <= 15) return d;
  return null;
}

export const waLink = (phone: string | null | undefined, text: string) => {
  const n = phoneDigits(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
};

export const telLink = (phone?: string | null) => {
  const n = phoneDigits(phone);
  return n ? `tel:+${n}` : null;
};
