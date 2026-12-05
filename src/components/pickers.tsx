"use client";

import { useStore } from "@/lib/store";
import { PAYMENT_METHODS } from "@/lib/types";
import { Select } from "./ui";

export function AccountSelect({ value, onChange, required }: { value: string | null; onChange: (v: string | null) => void; required?: boolean }) {
  const { db } = useStore();
  return (
    <Select value={value ?? ""} required={required} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{required ? "Choose an account" : "No account"}</option>
      {db.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </Select>
  );
}

export function MethodSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
    </Select>
  );
}

export const num = (s: string) => {
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
};
