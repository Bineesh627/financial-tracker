"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { useInstall } from "@/lib/install";
import { Card, Confirm, Field, Input, PageHeader, Select } from "@/components/ui";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function SettingsPage() {
  const { db, mode, insert, update, resetDemo, clearAll } = useStore();
  const { canAdmin } = useAuth();
  const { installed, canPrompt, ios, install } = useInstall();
  const s = db.settings[0];
  const [name, setName] = useState(s?.display_name ?? "My Finances");
  const [fy, setFy] = useState(String(s?.financial_year_start_month ?? 4));
  const [saved, setSaved] = useState(false);
  const [confirm, setConfirm] = useState<"reset" | "clear" | null>(null);

  useEffect(() => { if (s) { setName(s.display_name); setFy(String(s.financial_year_start_month)); } }, [s]);

  async function save() {
    const patch = { display_name: name.trim() || "My Finances", financial_year_start_month: Number(fy), currency: "INR" };
    if (s) await update("settings", s.id, patch); else await insert("settings", patch);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function backup() {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ledgerly-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" subtitle="Preferences for how your finances are labelled and reported." />
      <Card className="mb-4 space-y-4">
        <Field label="Workspace name"><Input value={name} onChange={(e) => setName(e.target.value)} disabled={!canAdmin} /></Field>
        <Field label="Currency" hint="All amounts are shown in Indian rupees with lakh and crore grouping."><Input value="INR (₹)" disabled readOnly /></Field>
        <Field label="Financial year starts in"><Select value={fy} onChange={(e) => setFy(e.target.value)} disabled={!canAdmin}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Select></Field>
        <div className="flex items-center gap-3">
          <button className="btn-primary" onClick={save} disabled={!canAdmin}>Save settings</button>
          {saved && <span role="status" className="text-sm text-aqua">Saved</span>}
        </div>
      </Card>

      <Card className="mb-4 space-y-3">
        <h2 className="font-medium">Get the app</h2>
        {installed ? (
          <p className="text-sm text-muted">Ledgerly is installed on this device.</p>
        ) : canPrompt ? (
          <>
            <p className="text-sm text-muted">Install Ledgerly on this device. It opens in its own window with an icon on your home screen or desktop, no app store needed.</p>
            <button className="btn-primary" onClick={install}>Download &amp; install app</button>
          </>
        ) : ios ? (
          <p className="text-sm text-muted">On iPhone or iPad: tap the Share button in Safari, then <strong>Add to Home Screen</strong>.</p>
        ) : (
          <p className="text-sm text-muted">Use Chrome or Edge and open this page over HTTPS (or localhost): an <strong>Install</strong> option appears here and in the address bar. In Safari on Mac, use File &gt; Add to Dock.</p>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-medium">Your data</h2>
        <p className="text-sm text-muted">{mode === "supabase" ? "Your records are stored in your Supabase database." : "You’re in demo mode. Records live only in this browser until you connect Supabase."}</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={backup}>Download backup (JSON)</button>
          {mode === "demo" && <>
            <button className="btn-ghost" onClick={() => setConfirm("reset")}>Restore sample data</button>
            <button className="btn-danger" onClick={() => setConfirm("clear")}>Start with empty data</button>
          </>}
        </div>
      </Card>

      <Confirm open={confirm === "reset"} onClose={() => setConfirm(null)} onConfirm={resetDemo} title="Restore sample data?" message="This replaces everything in this browser with the sample records." />
      <Confirm open={confirm === "clear"} onClose={() => setConfirm(null)} onConfirm={() => { clearAll(); }} title="Delete all demo data?" message="Every record in this browser is removed. You can restore the sample data later from here." />
    </div>
  );
}
