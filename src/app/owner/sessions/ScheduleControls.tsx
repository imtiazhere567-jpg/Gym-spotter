"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { CalendarPlus, Clock } from "lucide-react";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/Confirm";
import Select from "@/components/Select";
import TimePicker from "@/components/TimePicker";
import { initials } from "@/components/Logo";
import { addScheduleAction, deactivateScheduleAction, type FormState } from "./actions";
import styles from "./sessions.module.css";

const DAYS = [
  { v: 1, l: "Mon" }, { v: 2, l: "Tue" }, { v: 3, l: "Wed" }, { v: 4, l: "Thu" }, { v: 5, l: "Fri" }, { v: 6, l: "Sat" }, { v: 0, l: "Sun" },
];

type Opt = { id: number; label: string };

export function AddScheduleForm({ members, trainers }: { members: Opt[]; trainers: Opt[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addScheduleAction, {});
  const toast = useToast();
  const [formKey, setFormKey] = useState(0);
  useEffect(() => {
    if (state.ok && state.message) {
      toast(state.message);
      setFormKey((k) => k + 1);
    }
  }, [state, toast]);

  if (!members.length) return <p className="empty">Every gym member already has a PT schedule, or there are no gym members yet.</p>;

  return (
    <form key={formKey} action={action} className={styles.form}>
      <div className="field">
        <span>Member</span>
        <Select name="memberId" label="Member" placeholder="Choose a gym member…" searchable
          options={members.map((m) => ({ value: String(m.id), label: m.label, icon: <span className="dd-av">{initials(m.label)}</span> }))} />
      </div>
      <div className="field">
        <span>Trainer</span>
        <Select name="trainerId" label="Trainer" placeholder="Choose a trainer…"
          options={trainers.map((t) => { const [n, sp] = t.label.split(" · "); return { value: String(t.id), label: n, hint: sp, icon: <span className="dd-av dd-av-ink">{initials(n)}</span> }; })} />
      </div>
      <fieldset className={styles.days}>
        <legend>Training days</legend>
        <div>
          {DAYS.map((d) => (
            <label key={d.v} className={styles.day}>
              <input type="checkbox" name="days" value={d.v} />
              <span>{d.l}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="form-grid">
        <label className="field">
          <span>Start time</span>
          <TimePicker name="time" label="Start time" />
        </label>
        <div className="field">
          <span>Length</span>
          <Select name="duration" label="Length" defaultValue="60" options={["45", "60", "90"].map((m) => ({ value: m, label: `${m} min`, icon: <Clock size={16} /> }))} />
        </div>
      </div>
      <label className="field">
        <span>Focus</span>
        <input name="focus" className="input" placeholder="e.g. Chest, Legs, Mobility" maxLength={60} />
      </label>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button type="submit" className="btn btn-p" disabled={pending}>
        <CalendarPlus size={16} aria-hidden="true" />{pending ? "Adding…" : "Add schedule and book 2 weeks"}
      </button>
    </form>
  );
}

export function DeactivateButton({ scheduleId, name }: { scheduleId: number; name: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const confirm = useConfirm();
  return (
    <button
      type="button"
      className="btn btn-s btn-sm"
      disabled={pending}
      aria-label={`Stop the PT schedule for ${name}`}
      onClick={async () => {
        const ok = await confirm({
          title: `Stop ${name}'s PT schedule?`,
          message: "Their upcoming sessions will be cancelled and no more session reminders will go out. You can add a new schedule any time.",
          confirmLabel: "Stop schedule",
          danger: true,
        });
        if (ok) start(async () => toast((await deactivateScheduleAction(scheduleId)).message));
      }}
    >
      Deactivate
    </button>
  );
}
