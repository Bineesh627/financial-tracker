"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { money } from "@/lib/format";
import type { Category } from "@/lib/types";
import { Card, Confirm, Empty, Field, Input, PageHeader, Sheet } from "@/components/ui";
import { PALETTE } from "@/components/chart-kit";

export default function CategoriesPage() {
  const { db, insert, update, remove } = useStore();
  const { canWrite } = useAuth();
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [del, setDel] = useState<Category | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);

  const cats = db.categories.filter((c) => c.kind === "Expense");
  const usage = (name: string) => db.expenses.filter((e) => e.category === name);

  return (
    <div>
      <PageHeader title="Categories" subtitle="Expense categories from your tracker. Renaming one updates every expense that uses it."
        actions={canWrite ? <button className="btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Add category</button> : undefined} />
      {cats.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cats.map((c) => {
            const u = usage(c.name);
            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-center gap-3">
                  <span className="h-8 w-8 shrink-0 rounded-lg" style={{ background: c.color }} aria-hidden />
                  <div className="min-w-0 flex-1"><p className="truncate font-medium">{c.name}</p><p className="text-xs text-muted">{u.length} expenses · <span className="num">{money(u.reduce((s, e) => s + e.amount, 0))}</span></p></div>
                </div>
                {canWrite && <div className="mt-3 flex gap-2">
                  <button className="btn-ghost !min-h-[34px]" onClick={() => setEditing(c)}>Edit</button>
                  <button className="btn-danger !min-h-[34px]" onClick={() => (u.length ? setBlocked(c.name) : setDel(c))}>Delete</button>
                </div>}
              </Card>
            );
          })}
        </div>
      ) : <Empty title="No categories" />}

      {editing && <CategoryForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSave={async (name, color) => {
          if (editing === "new") await insert("categories", { name, color, kind: "Expense" });
          else {
            await update("categories", editing.id, { name, color });
            // keep expenses pointing at the renamed category
            if (name !== editing.name) await Promise.all(usage(editing.name).map((e) => update("expenses", e.id, { category: name })));
          }
          setEditing(null);
        }} existing={cats.map((c) => c.name.toLowerCase())} />}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={() => del && remove("categories", del.id)} title={`Delete ${del?.name}?`} message="No expenses use this category." />
      <Sheet open={!!blocked} onClose={() => setBlocked(null)} title="Can’t delete this category" footer={<button className="btn-primary" onClick={() => setBlocked(null)}>Got it</button>}>
        <p className="text-sm text-muted">Expenses still use {blocked}. Recategorize them first, or rename the category instead.</p>
      </Sheet>
    </div>
  );
}

function CategoryForm({ initial, existing, onClose, onSave }: { initial: Category | null; existing: string[]; onClose: () => void; onSave: (name: string, color: string) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState(initial?.color ?? PALETTE[0]);
  const dup = existing.includes(name.trim().toLowerCase()) && name.trim().toLowerCase() !== initial?.name.toLowerCase();
  return (
    <Sheet open onClose={onClose} title={initial ? "Edit category" : "Add category"}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!name.trim() || dup} onClick={() => onSave(name.trim(), color)}>Save category</button></>}>
      <div className="space-y-4">
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        {dup && <p role="alert" className="text-xs text-coral">A category with this name already exists.</p>}
        <div>
          <p className="mb-2 text-xs font-medium text-muted">Colour</p>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((c) => (
              <button key={c} aria-label={`Colour ${c}`} aria-pressed={color === c} onClick={() => setColor(c)}
                className={`h-9 w-9 rounded-lg ring-offset-2 ring-offset-ink ${color === c ? "ring-2 ring-text" : ""}`} style={{ background: c }} />
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
