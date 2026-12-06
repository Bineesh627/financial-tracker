"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3, Banknote, CircleUserRound, CreditCard, Gauge, HandCoins, Landmark, LayoutGrid, LogOut, Menu, PiggyBank, Receipt,
  Download, Repeat, Settings, ShieldCheck, Tags, Target, TrendingUp, Wallet, X,
} from "lucide-react";
import { cn } from "@/lib/format";
import { useAuth } from "@/lib/auth";
import { useStore } from "@/lib/store";
import { useInstall } from "@/lib/install";

const NAV = [
  { group: "Overview", href: "/", label: "Dashboard", icon: Gauge },
  { group: "Money", href: "/income", label: "Income & Receivables", short: "Income", icon: Banknote },
  { href: "/crm", label: "Leads & Clients", short: "Clients", icon: Target },
  { href: "/expenses", label: "Expenses", icon: Receipt },
  { href: "/transactions", label: "Transactions", icon: Repeat },
  { group: "Lend & save", href: "/loans", label: "Receivable", short: "Receivable", icon: HandCoins },
  { href: "/goals", label: "Savings Goals", short: "Goals", icon: PiggyBank },
  { href: "/payables", label: "Loans & Payables", short: "Debts", icon: CreditCard },
  { href: "/investments", label: "Investments & Portfolio", short: "Invest", icon: TrendingUp },
  { group: "Insights", href: "/reports", label: "Analytics & Reports", short: "Reports", icon: BarChart3 },
  { group: "Setup", href: "/accounts", label: "Bank Accounts & Wallets", short: "Accounts", icon: Landmark },
  { href: "/categories", label: "Categories", icon: Tags },
  { href: "/users", label: "User Management", short: "Users", icon: ShieldCheck },
  { href: "/settings", label: "Settings", icon: Settings },
];

// the four tabs that matter most on a phone; everything else lives behind "More"
const TABS = ["/", "/income", "/expenses", "/transactions"];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon, group }: { href: string; label: string; icon: React.ElementType; group?: string }) => {
        const active = isActive(path, href);
        return (
          <div key={href} className="group">
            {group && <p className="mb-1 mt-5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted/60 group-first:mt-0">{group}</p>}
          <Link
            href={href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn(
              "group flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm transition",
              active ? "bg-gradient-to-r from-violet/25 to-violet/5 text-text shadow-[inset_2px_0_0_#8B7CFF]" : "text-muted hover:bg-edge/40 hover:text-text",
            )}
          >
            <Icon size={18} className={cn(active && "text-violet-soft")} />
            <span className="truncate">{label}</span>
          </Link>
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-2">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet to-aqua text-void shadow-glow">
        <Wallet size={18} strokeWidth={2.5} />
      </span>
      <span className="text-lg font-semibold tracking-tight">Ledgerly</span>
    </Link>
  );
}

function InstallButton() {
  const { canPrompt, installed, install } = useInstall();
  if (installed || !canPrompt) return null;
  return (
    <button onClick={install} className="btn-ghost w-full justify-center gap-2">
      <Download size={16} /> Install app
    </button>
  );
}

function UserChip() {
  const { email, role, signOut, authRequired } = useAuth();
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-edge/70 bg-ink/50 p-2.5">
      <CircleUserRound size={26} className="shrink-0 text-violet-soft" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{email ?? "Demo user"}</p>
        <p className="text-xs text-muted">{role}</p>
      </div>
      {authRequired && (
        <button onClick={signOut} aria-label="Sign out" className="btn-ghost !min-h-[34px] !px-2"><LogOut size={16} /></button>
      )}
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { signedIn, loading, authRequired } = useAuth();
  const { mode, ready, error, dismissError } = useStore();
  const [drawer, setDrawer] = useState(false);

  useEffect(() => setDrawer(false), [path]);
  useEffect(() => {
    if (authRequired && !loading && !signedIn && path !== "/login") router.replace("/login");
  }, [authRequired, loading, signedIn, path, router]);

  if (path === "/login") return <>{children}</>;
  if (authRequired && (loading || !signedIn)) {
    return <div className="grid min-h-dvh place-items-center text-sm text-muted">Checking your session…</div>;
  }

  const current = NAV.find((n) => isActive(path, n.href));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-5 border-r border-edge/70 bg-ink/60 p-4 backdrop-blur-xl lg:flex">
        <Brand />
        <div className="-mr-2 flex-1 overflow-y-auto pr-2"><NavList /></div>
        <InstallButton />
        <UserChip />
      </aside>

      {/* mobile + tablet top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-edge/70 bg-void/80 px-4 py-3 backdrop-blur-xl lg:hidden">
        <button onClick={() => setDrawer(true)} className="btn-ghost !px-2.5" aria-label="Open menu"><Menu size={20} /></button>
        <span className="truncate text-sm font-medium">{current?.label ?? "Ledgerly"}</span>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet to-aqua text-void"><Wallet size={16} strokeWidth={2.5} /></span>
      </header>

      {/* slide-out drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button aria-label="Close menu" className="absolute inset-0 bg-void/70 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[84%] max-w-sm animate-rise flex-col gap-4 border-r border-edge bg-ink p-4 shadow-glow">
            <div className="flex items-center justify-between">
              <Brand />
              <button onClick={() => setDrawer(false)} className="btn-ghost !px-2.5" aria-label="Close menu"><X size={18} /></button>
            </div>
            <div className="flex-1 overflow-y-auto"><NavList onNavigate={() => setDrawer(false)} /></div>
            <InstallButton />
            <UserChip />
          </div>
        </div>
      )}

      <main className="min-w-0 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
        {mode === "demo" && (
          <div className="mb-4 rounded-xl border border-amber/30 bg-amber/10 px-3.5 py-2.5 text-xs text-amber">
            Demo mode: sample data is stored in this browser only. Add your Supabase keys in <code>.env.local</code> to save to your database.
          </div>
        )}
        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-coral/30 bg-coral/10 px-3.5 py-2.5 text-xs text-coral">
            <div className="flex items-start justify-between gap-3"><span>Database error: {error}</span><button onClick={dismissError} aria-label="Dismiss" className="shrink-0 text-coral/80 hover:text-coral"><X size={14} /></button></div>
          </div>
        )}
        {!ready ? <div className="py-24 text-center text-sm text-muted">Loading your finances…</div> : <div className="mx-auto max-w-[1400px]">{children}</div>}
      </main>

      {/* phone bottom tab bar */}
      <nav aria-label="Quick" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-edge/70 bg-void/90 backdrop-blur-xl sm:hidden">
        <ul className="grid grid-cols-5">
          {TABS.map((href) => {
            const item = NAV.find((n) => n.href === href)!;
            const Icon = item.icon;
            const active = isActive(path, href);
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? "page" : undefined}
                  className={cn("flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px]", active ? "text-violet-soft" : "text-muted")}>
                  <Icon size={20} />
                  {item.short ?? item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button onClick={() => setDrawer(true)} className="flex min-h-[56px] w-full flex-col items-center justify-center gap-1 text-[11px] text-muted">
              <LayoutGrid size={20} /> More
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
