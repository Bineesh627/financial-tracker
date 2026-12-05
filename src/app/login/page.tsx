"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Wallet } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { Field, Input, PasswordInput } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const sb = getSupabase();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!sb) return router.replace("/");
    setBusy(true);
    setMsg(null);
    const { error } = await sb.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setMsg(error.message);
    router.replace("/");
  }

  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <form onSubmit={submit} className="glass w-full max-w-sm space-y-4 p-6 shadow-glow">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-violet to-aqua text-void"><Wallet size={20} strokeWidth={2.5} /></span>
          <div>
            <h1 className="text-xl font-semibold">Ledgerly</h1>
            <p className="text-sm text-muted">Sign in to your finances</p>
          </div>
        </div>
        {!sb && <p className="rounded-xl border border-amber/30 bg-amber/10 p-3 text-xs text-amber">Supabase isn’t configured, so sign-in is skipped in demo mode.</p>}
        <Field label="Email"><Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><PasswordInput required minLength={8} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {msg && <p role="alert" className="text-sm text-coral">{msg}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : "Sign in"}</button>
      </form>
    </div>
  );
}
