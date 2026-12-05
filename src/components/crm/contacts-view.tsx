"use client";

import { useMemo, useState } from "react";
import { Mail, Phone, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { money } from "@/lib/format";
import type { Contact } from "@/lib/types";
import { Badge, Card, Confirm, Empty, Field, Input, Select, Sheet, Textarea } from "@/components/ui";
import { SectionBar } from "@/components/crm/section-bar";


const KINDS: Contact["kind"][] = ["Client", "Borrower", "Vendor", "Other"];

export function ContactsView() {
  const { db, insert, update, remove } = useStore();
  const { canWrite } = useAuth();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [del, setDel] = useState<Contact | null>(null);

  const stats = useMemo(() => {
    const m = new Map<string, { revenue: number; open: number }>();
    for (const c of db.contacts) {
      const ids = db.incomes.filter((i) => i.client_id === c.id).map((i) => i.id);
      const revenue = db.income_payments.filter((p) => ids.includes(p.income_id)).reduce((s, p) => s + p.amount, 0);
      const agreed = db.incomes.filter((i) => i.client_id === c.id).reduce((s, i) => s + i.agreed_value, 0);
      m.set(c.id, { revenue, open: Math.max(agreed - revenue, 0) });
    }
    return m;
  }, [db]);

  const rows = db.contacts.filter((c) => (!kind || c.kind === kind) && (!q || `${c.name} ${c.email ?? ""} ${c.phone ?? ""}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <div>
      <SectionBar subtitle="The people and businesses you earn from, lend to or pay." actions={canWrite ? <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add contact</button> : undefined} />
      <Card className="mb-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <Input placeholder="Search name, email or phone" aria-label="Search contacts" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select aria-label="Filter by type" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All contacts</option>{KINDS.map((k) => <option key={k}>{k}</option>)}</Select>
        </div>
      </Card>
      {rows.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((c) => {
            const s = stats.get(c.id)!;
            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-start justify-between gap-2"><p className="truncate font-medium">{c.name}</p><Badge tone="info">{c.kind}</Badge></div>
                <div className="mt-2 space-y-1 text-sm text-muted">
                  {c.phone && <p className="flex items-center gap-2"><Phone size={14} /> {c.phone}</p>}
                  {c.email && <p className="flex items-center gap-2 truncate"><Mail size={14} /> {c.email}</p>}
                </div>
                {c.kind === "Client" && (
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-xl bg-ink/70 p-2"><p className="text-xs text-muted">Revenue</p><p className="num text-sm font-semibold text-aqua">{money(s.revenue)}</p></div>
                    <div className="rounded-xl bg-ink/70 p-2"><p className="text-xs text-muted">Still owed</p><p className="num text-sm font-semibold text-amber">{money(s.open)}</p></div>
                  </div>
                )}
                {canWrite && <div className="mt-3 flex gap-2"><button className="btn-ghost !min-h-[34px]" onClick={() => setEditing(c)}>Edit</button><button className="btn-danger !min-h-[34px]" onClick={() => setDel(c)}>Delete</button></div>}
              </Card>
            );
          })}
        </div>
      ) : <Empty title="No contacts found" hint="Add a client before creating income records." />}

      {editing && <ContactForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSave={async (v) => { editing === "new" ? await insert("contacts", v) : await update("contacts", editing.id, v); setEditing(null); }} />}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={() => del && remove("contacts", del.id)} title={`Delete ${del?.name}?`} message="Income records for this client stay, but they will show no client." />
    </div>
  );
}

function ContactForm({ initial, onClose, onSave }: { initial: Contact | null; onClose: () => void; onSave: (v: Omit<Contact, "id">) => Promise<void> }) {
  const [f, setF] = useState({ name: initial?.name ?? "", kind: initial?.kind ?? ("Client" as Contact["kind"]), phone: initial?.phone ?? "", email: initial?.email ?? "", notes: initial?.notes ?? "" });
  return (
    <Sheet open onClose={onClose} title={initial ? "Edit contact" : "Add contact"}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!f.name.trim()} onClick={() => onSave({ ...f, name: f.name.trim() })}>Save contact</button></>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Type"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Contact["kind"] })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</Select></Field>
        <Field label="Phone"><Input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label="Notes"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
      </div>
    </Sheet>
  );
}
