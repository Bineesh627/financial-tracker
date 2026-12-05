"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { ROLES, type AppUser, type Role } from "@/lib/types";
import { Badge, Card, Confirm, DataTable, Empty, Field, Input, PageHeader, Select, Sheet, type Col } from "@/components/ui";

const ROLE_INFO: Record<Role, string> = {
  Owner: "Full access, including users and settings.",
  Admin: "Full access, including users and settings.",
  Editor: "Can add and change financial records.",
  Viewer: "Can look at everything but change nothing.",
};

export default function UsersPage() {
  const { db, insert, update, remove } = useStore();
  const { canAdmin, email } = useAuth();
  const [editing, setEditing] = useState<AppUser | "new" | null>(null);
  const [del, setDel] = useState<AppUser | null>(null);

  if (!canAdmin) return (
    <div><PageHeader title="User Management" /><Empty title="Only owners and admins can manage users" hint="Ask an owner to change your role if you need access." /></div>
  );

  const owners = db.app_users.filter((u) => u.role === "Owner" && u.active).length;
  const cols: Col<AppUser>[] = [
    { key: "n", header: "Name", primary: true, render: (u) => <div><p className="font-medium">{u.name}{u.email.toLowerCase() === email?.toLowerCase() && <span className="ml-2 text-xs text-muted">(you)</span>}</p><p className="text-xs text-muted">{u.email}</p></div> },
    { key: "r", header: "Role", render: (u) => <Badge tone={u.role === "Owner" ? "info" : u.role === "Viewer" ? "neutral" : "good"}>{u.role}</Badge> },
    { key: "s", header: "Status", render: (u) => <Badge tone={u.active ? "good" : "warn"}>{u.active ? "Active" : "Deactivated"}</Badge> },
    { key: "a", header: "", align: "right", hideOnCard: true, render: (u) => <button className="btn-ghost !min-h-[34px]" onClick={(e) => { e.stopPropagation(); setEditing(u); }}>Edit</button> },
  ];

  return (
    <div>
      <PageHeader title="User Management" subtitle="Choose who can see and change your finances. People sign in with the email you add here. Create their login in Supabase first (Authentication > Users); the app has no sign-up page."
        actions={<button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add user</button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ROLES.map((r) => <Card key={r} className="p-3.5"><p className="text-sm font-medium">{r}</p><p className="mt-1 text-xs text-muted">{ROLE_INFO[r]}</p></Card>)}
      </div>
      <Card><DataTable rows={db.app_users} cols={cols} onRowClick={(u) => setEditing(u)} empty={<Empty title="No users yet" />} /></Card>

      {editing && <UserForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        lastOwner={editing !== "new" && editing.role === "Owner" && owners <= 1}
        onDelete={editing !== "new" ? () => { setDel(editing); setEditing(null); } : undefined}
        onSave={async (v) => { editing === "new" ? await insert("app_users", v) : await update("app_users", editing.id, v); setEditing(null); }} />}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={() => del && remove("app_users", del.id)} title={`Remove ${del?.name}?`} message="They lose access straight away. Their entries stay." />
    </div>
  );
}

function UserForm({ initial, lastOwner, onClose, onSave, onDelete }: {
  initial: AppUser | null; lastOwner: boolean; onClose: () => void; onSave: (v: Omit<AppUser, "id">) => Promise<void>; onDelete?: () => void;
}) {
  const [f, setF] = useState({ name: initial?.name ?? "", email: initial?.email ?? "", role: (initial?.role ?? "Viewer") as Role, active: initial?.active ?? true });
  const demotes = lastOwner && (f.role !== "Owner" || !f.active);
  return (
    <Sheet open onClose={onClose} title={initial ? "Edit user" : "Add user"}
      footer={<>
        {onDelete && !lastOwner && <button className="btn-danger mr-auto" onClick={onDelete}>Remove</button>}
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!f.name.trim() || !/^\S+@\S+\.\S+$/.test(f.email) || demotes} onClick={() => onSave({ ...f, name: f.name.trim(), email: f.email.trim() })}>Save user</button>
      </>}>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Role" hint={ROLE_INFO[f.role]}><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm"><input type="checkbox" className="h-4 w-4 accent-violet" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
        {demotes && <p role="alert" className="text-xs text-coral sm:col-span-2">This is the only active owner. Make someone else an owner first.</p>}
      </div>
    </Sheet>
  );
}
