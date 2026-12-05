"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { addDays, format } from "date-fns";
import { FOLLOW_UP_CHANNELS, type FollowUp, type FollowUpChannel } from "@/lib/types";
import { todayISO } from "@/lib/format";
import { Field, Input, Select, Sheet, Textarea } from "./ui";

/** Plan the next contact with a lead or about an unpaid income record. */
export function ScheduleFollowUp({
  target, suggestion, onClose, existing,
}: {
  target: { lead_id: string } | { income_id: string };
  suggestion?: string;
  onClose: () => void;
  existing?: FollowUp;
}) {
  const { insert, update } = useStore();
  const [f, setF] = useState({
    due_date: existing?.due_date ?? format(addDays(new Date(), 2), "yyyy-MM-dd"),
    channel: (existing?.channel ?? "WhatsApp") as FollowUpChannel,
    note: existing?.note ?? suggestion ?? "",
  });
  const quick = [["Today", 0], ["Tomorrow", 1], ["In 3 days", 3], ["Next week", 7]] as const;

  return (
    <Sheet open onClose={onClose} title={existing ? "Reschedule follow-up" : "Schedule a follow-up"}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!f.due_date} onClick={async () => {
          if (existing) await update("follow_ups", existing.id, f);
          else await insert("follow_ups", {
            lead_id: "lead_id" in target ? target.lead_id : null, income_id: "income_id" in target ? target.income_id : null,
            ...f, done: false,
          });
          onClose();
        }}>Save follow-up</button>
      </>}>
      <div className="space-y-3.5">
        <div className="flex flex-wrap gap-2" aria-label="Quick dates">
          {quick.map(([label, n]) => (
            <button key={label} type="button" className="btn-ghost !min-h-[34px] !px-3"
              onClick={() => setF({ ...f, due_date: format(addDays(new Date(), n), "yyyy-MM-dd") })}>{label}</button>
          ))}
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Follow up on"><Input type="date" min={todayISO()} value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
          <Field label="How"><Select value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value as FollowUpChannel })}>{FOLLOW_UP_CHANNELS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        </div>
        <Field label="What to say or ask"><Textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Ask if they reviewed the proposal" /></Field>
      </div>
    </Sheet>
  );
}

/** Record what happened, and optionally line up the next contact in the same step. */
export function CompleteFollowUp({ followUp, onClose }: { followUp: FollowUp; onClose: () => void }) {
  const { insert, update } = useStore();
  const [outcome, setOutcome] = useState("");
  const [next, setNext] = useState(false);
  const [nextDate, setNextDate] = useState(format(addDays(new Date(), 3), "yyyy-MM-dd"));

  return (
    <Sheet open onClose={onClose} title="Mark follow-up done"
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn-primary" onClick={async () => {
          await update("follow_ups", followUp.id, { done: true, done_date: todayISO(), outcome });
          if (next) await insert("follow_ups", {
            lead_id: followUp.lead_id, income_id: followUp.income_id, due_date: nextDate,
            channel: followUp.channel, note: "Follow up again", done: false,
          });
          onClose();
        }}>Mark done</button>
      </>}>
      <div className="space-y-3.5">
        <p className="rounded-xl bg-ink/70 p-3 text-sm text-muted">{followUp.note || "No note"}</p>
        <Field label="What happened?"><Textarea value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="e.g. Promised to pay by Friday" /></Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-violet" checked={next} onChange={(e) => setNext(e.target.checked)} />
          Schedule the next follow-up
        </label>
        {next && <Field label="Next follow-up on"><Input type="date" min={todayISO()} value={nextDate} onChange={(e) => setNextDate(e.target.value)} /></Field>}
      </div>
    </Sheet>
  );
}
