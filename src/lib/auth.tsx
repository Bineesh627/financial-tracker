"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";
import { useStore } from "./store";
import type { Role } from "./types";

interface Auth {
  loading: boolean;
  email: string | null;
  role: Role;
  /** Owner, Admin and Editor may change data; Viewer is read-only. */
  canWrite: boolean;
  /** Owner and Admin manage users and settings. */
  canAdmin: boolean;
  signOut: () => Promise<void>;
  authRequired: boolean;
  signedIn: boolean;
}

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const sb = useMemo(() => getSupabase(), []);
  const { db, ready } = useStore();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(sb));

  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [sb]);

  const value = useMemo<Auth>(() => {
    const email = session?.user.email ?? null;
    let role: Role = "Owner";
    if (sb) {
      const me = db.app_users.find((u) => u.email.toLowerCase() === email?.toLowerCase());
      // the very first person to sign in becomes the owner; after that, access is by invitation
      role = me?.active === false ? "Viewer" : me?.role ?? (ready && db.app_users.length === 0 ? "Owner" : "Viewer");
    }
    return {
      loading, email, role,
      canWrite: role !== "Viewer",
      canAdmin: role === "Owner" || role === "Admin",
      signOut: async () => { await sb?.auth.signOut(); },
      authRequired: Boolean(sb),
      signedIn: !sb || Boolean(session),
    };
  }, [sb, session, db.app_users, loading, ready]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const a = useContext(Ctx);
  if (!a) throw new Error("useAuth must be used inside AuthProvider");
  return a;
}
