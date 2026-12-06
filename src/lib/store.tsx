"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { DB, TableName } from "./types";
import { emptyDB, seedDB } from "./seed";
import { getSupabase } from "./supabase";
import { uid } from "./format";

const LS_KEY = "finance-os:v1";

interface Store {
  db: DB;
  ready: boolean;
  mode: "supabase" | "demo";
  error: string | null;
  insert: <T extends TableName>(table: T, row: Omit<DB[T][number], "id"> & { id?: string }) => Promise<DB[T][number]>;
  update: <T extends TableName>(table: T, id: string, patch: Partial<DB[T][number]>) => Promise<void>;
  remove: (table: TableName, id: string) => Promise<void>;
  dismissError: () => void;
  resetDemo: () => void;
  clearAll: () => void;
}

const Ctx = createContext<Store | null>(null);

/** child tables removed together with their parent (mirrors ON DELETE CASCADE in the SQL schema) */
const CASCADE: Partial<Record<TableName, [TableName, string][]>> = {
  incomes: [["income_payments", "income_id"], ["follow_ups", "income_id"]],
  leads: [["follow_ups", "lead_id"]],
  loans: [["loan_repayments", "loan_id"]],
  payables: [["payable_payments", "payable_id"]],
  investments: [["valuations", "investment_id"]],
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const sb = useMemo(() => getSupabase(), []);
  const mode: Store["mode"] = sb ? "supabase" : "demo";
  const [db, setDb] = useState<DB>(emptyDB());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dbRef = useRef(db);
  dbRef.current = db;

  // initial load
  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | undefined;
    (async () => {
      if (sb) {
        let loaded = false;
        const load = async () => {
          if (loaded) return; // SIGNED_IN can fire again on tab refocus
          loaded = true;
          const next = emptyDB();
          try {
            // all tables in parallel (was one after another)
            const tables = Object.keys(next) as TableName[];
            const results = await Promise.all(tables.map((t) => sb.from(t).select("*")));
            results.forEach((r, i) => {
              // the gifts table only exists after migration 0006; until then treat it as empty
              if (r.error && tables[i] === "gifts" && /gifts|42P01|PGRST205/.test(`${r.error.code} ${r.error.message}`)) { (next.gifts as unknown[]) = []; return; }
              if (r.error) throw r.error;
              (next[tables[i]] as unknown[]) = r.data ?? [];
            });
            if (!cancelled) { setDb(next); setError(null); }
          } catch (e) {
            loaded = false;
            if (!cancelled) setError((e as Error).message);
          }
        };
        // nothing to fetch before sign-in (the data is private); fetch as soon as a session exists
        const { data: { session } } = await sb.auth.getSession();
        if (session) await load();
        const { data: sub } = sb.auth.onAuthStateChange((evt) => { if (evt === "SIGNED_IN") load(); });
        unsub = () => sub.subscription.unsubscribe();
      } else {
        try {
          const raw = localStorage.getItem(LS_KEY);
          let next: DB = seedDB();
          if (raw) {
            const saved = JSON.parse(raw) as Partial<DB>;
            // data saved by an older version has no leads or follow-ups yet: fill the gaps
            next = { ...emptyDB(), ...saved };
            if (!saved.leads && !saved.follow_ups) {
              const s = seedDB();
              next.leads = s.leads;
              next.follow_ups = s.follow_ups;
            }
          }
          if (!cancelled) setDb(next);
        } catch {
          if (!cancelled) setDb(seedDB());
        }
      }
      if (!cancelled) setReady(true);
    })();
    return () => { cancelled = true; unsub?.(); };
  }, [sb]);

  // persist demo data
  useEffect(() => {
    if (!sb && ready) {
      try { localStorage.setItem(LS_KEY, JSON.stringify(db)); } catch { /* storage full or blocked */ }
    }
  }, [db, ready, sb]);

  const insert: Store["insert"] = useCallback(async (table, row) => {
    const full = { ...row, id: row.id ?? uid() } as DB[typeof table][number];
    if (sb) {
      const { data, error } = await sb.from(table).insert(row.id ? full : { ...row }).select().single();
      if (error) {
        // a category that already exists (names are unique) is not a failure: use the existing one
        if (table === "categories" && error.code === "23505") {
          const name = (row as unknown as { name: string }).name;
          const { data: found } = await sb.from("categories").select("*").ilike("name", name).limit(1).maybeSingle();
          if (found) {
            setDb((p) => ((p.categories as { id: string }[]).some((c) => c.id === found.id) ? p : { ...p, categories: [...p.categories, found] }));
            setError(null);
            return found as DB[typeof table][number];
          }
        }
        setError(error.message); throw error;
      }
      setError(null);
      setDb((p) => ({ ...p, [table]: [...p[table], data] }));
      return data as DB[typeof table][number];
    }
    setDb((p) => ({ ...p, [table]: [...p[table], full] }));
    return full;
  }, [sb]);

  const update: Store["update"] = useCallback(async (table, id, patch) => {
    if (sb) {
      const { error } = await sb.from(table).update(patch as Record<string, unknown>).eq("id", id);
      if (error) { setError(error.message); throw error; }
    }
    setDb((p) => ({ ...p, [table]: (p[table] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  }, [sb]);

  const remove: Store["remove"] = useCallback(async (table, id) => {
    if (sb) {
      const { error } = await sb.from(table).delete().eq("id", id);
      if (error) { setError(error.message); throw error; }
    }
    setDb((p) => {
      const next = { ...p, [table]: (p[table] as { id: string }[]).filter((r) => r.id !== id) } as DB;
      if (table === "goals") next.transfers = p.transfers.map((t) => (t.goal_id === id ? { ...t, goal_id: null } : t));
      for (const [child, fk] of CASCADE[table] ?? []) {
        (next[child] as unknown[]) = (p[child] as unknown as Record<string, unknown>[]).filter((r) => r[fk] !== id);
      }
      return next;
    });
  }, [sb]);

  const value: Store = useMemo(() => ({
    db, ready, mode, error, insert, update, remove,
    dismissError: () => setError(null),
    resetDemo: () => setDb(seedDB()),
    // keep the standard categories and settings so new expenses can still be recorded
    clearAll: () => setDb({ ...emptyDB(), categories: seedDB().categories, settings: seedDB().settings }),
  }), [db, ready, mode, error, insert, update, remove]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}
