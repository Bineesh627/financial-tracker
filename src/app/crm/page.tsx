"use client";

import { Suspense, useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BellRing, Hourglass, Target, Users } from "lucide-react";
import { useStore } from "@/lib/store";
import { pendingPayments } from "@/lib/calc";
import { cn, todayISO } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { LeadsView } from "@/components/crm/leads-view";
import { FollowUpsView } from "@/components/crm/followups-view";
import { PendingView } from "@/components/crm/pending-view";
import { ContactsView } from "@/components/crm/contacts-view";

const TABS = [
  { key: "leads", label: "Leads", icon: Target },
  { key: "followups", label: "Follow-ups", icon: BellRing },
  { key: "pending", label: "Pending Payments", icon: Hourglass },
  { key: "contacts", label: "Contacts & Clients", icon: Users },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function Hub() {
  const { db } = useStore();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const raw = params.get("tab");
  const tab: TabKey = TABS.some((t) => t.key === raw) ? (raw as TabKey) : "leads";

  const goTo = useCallback((k: string) => router.replace(`${path}?tab=${k}`, { scroll: false }), [router, path]);

  const today = todayISO();
  const counts = useMemo<Record<TabKey, { n: number; alert?: boolean }>>(() => {
    const dueFollowUps = db.follow_ups.filter((f) => !f.done && f.due_date <= today).length;
    return {
      leads: { n: db.leads.filter((l) => ["New", "Contacted", "Proposal Sent", "Negotiation"].includes(l.stage)).length },
      followups: { n: dueFollowUps, alert: dueFollowUps > 0 },
      pending: { n: pendingPayments(db).length },
      contacts: { n: db.contacts.length },
    };
  }, [db, today]);

  return (
    <div>
      <PageHeader title="Leads & Clients" subtitle="Leads, follow-ups, pending payments and contacts, all in one place." />

      <div role="tablist" aria-label="Section" className="-mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="inline-flex gap-1 rounded-xl border border-edge bg-ink/70 p-1">
          {TABS.map(({ key, label, icon: Icon }) => {
            const c = counts[key];
            const active = tab === key;
            return (
              <button key={key} role="tab" aria-selected={active} onClick={() => goTo(key)}
                className={cn("flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-sm transition", active ? "bg-violet text-void" : "text-muted hover:text-text")}>
                <Icon size={15} />
                {label}
                <span className={cn("num rounded-full px-1.5 text-xs", active ? "bg-void/20" : c.alert ? "bg-amber/20 text-amber" : "bg-edge/50")}>{c.n}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === "leads" && <LeadsView />}
      {tab === "followups" && <FollowUpsView goTo={goTo} />}
      {tab === "pending" && <PendingView />}
      {tab === "contacts" && <ContactsView />}
    </div>
  );
}

export default function CrmPage() {
  return <Suspense fallback={null}><Hub /></Suspense>;
}
