"use client";
import { useState } from "react";
import { Pencil, PlayCircle, Plus, Save, Trash2 } from "lucide-react";
import { SubmitButton, ToastForm } from "../_lib/ToastForm";
import { saveDayAction } from "./actions";
import Select from "@/components/Select";
import s from "../_lib/trainer.module.css";

export type DayItem = { id: number; exercise: string; sets: number | null; reps: string | null; videoId: number | null; done: boolean };
type Row = { key: string; id: number | null; exercise: string; sets: string; reps: string; videoId: string };

const DOW = ["", "MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const FULL = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
let seq = 0;

export default function DayEditor({ memberId, week, day, isToday, title, items, videos }: {
  memberId: number; week: string; day: number; isToday: boolean; title: string | null; items: DayItem[];
  videos: { id: number; title: string; category: string }[];
}) {
  const [editing, setEditing] = useState(false);
  const [dayTitle, setDayTitle] = useState(title ?? "");
  const [rows, setRows] = useState<Row[]>([]);
  const rest = !!title && /rest/i.test(title) && items.every((i) => !i.sets);
  const allDone = items.length > 0 && items.every((i) => i.done);
  const vidTitle = (id: number | null) => videos.find((v) => v.id === id)?.title;

  const open = () => {
    setDayTitle(title ?? "");
    setRows(items.filter((i) => !(rest && !i.sets)).map((i) => ({
      key: `r${i.id}`, id: i.id, exercise: i.exercise, sets: i.sets == null ? "" : String(i.sets), reps: i.reps ?? "", videoId: i.videoId == null ? "" : String(i.videoId),
    })));
    setEditing(true);
  };
  const setRow = (key: string, k: keyof Row, v: string) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [k]: v } : r)));

  if (!editing) {
    return (
      <li className={`${s.day} ${isToday ? s.dayToday : ""} ${rest || !items.length ? s.dayRest : ""}`}>
        <div className={s.dayH}>
          <span className={s.d}>{DOW[day]}</span>
          <b>{title ?? (items.length ? "Workout" : "Not planned")}</b>
          <span className={s.sp} />
          {allDone && !rest && <span className="badge b-paid">Done</span>}
          {isToday && !allDone && <span className="badge b-pend">Today</span>}
          <button type="button" className={s.del} onClick={open} aria-label={`Edit ${FULL[day]}`}><Pencil size={15} /></button>
        </div>
        {!rest && items.length > 0 && (
          <ul className={s.ex}>
            {items.map((i) => (
              <li key={i.id}>
                {i.exercise}
                {i.videoId && <span className={s.vid} title={vidTitle(i.videoId)}><PlayCircle size={12} />Video</span>}
                <span className={s.sets}>{i.sets ? `${i.sets} × ${i.reps ?? ""}` : i.reps ?? ""}</span>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <li className={`${s.day} ${s.dayToday}`}>
      <ToastForm action={saveDayAction} className={s.stack} aria-label={`${FULL[day]} plan`} onDone={(r) => r.ok && setEditing(false)}>
        <input type="hidden" name="memberId" value={memberId} />
        <input type="hidden" name="week" value={week} />
        <input type="hidden" name="day" value={day} />
        <label className={s.fieldLbl}>{FULL[day]} · day title
          <input className="input" name="title" value={dayTitle} onChange={(e) => setDayTitle(e.target.value)} placeholder="Upper body, Cardio or Rest" />
        </label>
        <ul className={s.exEdit}>
          {rows.map((r, i) => (
            <li key={r.key}>
              <input type="hidden" name="ex_id" value={r.id ?? ""} />
              <div className={s.exRow}>
                <label className={s.fieldLbl}>Exercise
                  <input className="input" name="ex_name" value={r.exercise} onChange={(e) => setRow(r.key, "exercise", e.target.value)} placeholder="Goblet squat" />
                </label>
                <label className={s.fieldLbl}>Sets
                  <input className="input num" name="ex_sets" type="number" min={1} inputMode="numeric" value={r.sets} onChange={(e) => setRow(r.key, "sets", e.target.value)} />
                </label>
                <label className={s.fieldLbl}>Reps
                  <input className="input" name="ex_reps" value={r.reps} onChange={(e) => setRow(r.key, "reps", e.target.value)} placeholder="12" />
                </label>
                <button type="button" className={s.del} aria-label={`Remove exercise ${i + 1}${r.exercise ? ` (${r.exercise})` : ""}`}
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}><Trash2 size={15} /></button>
                <label className={`${s.fieldLbl} ${s.vsel}`}>Video (optional)
                  <Select name="ex_video" label="Video" size="sm" value={String(r.videoId ?? "")} onChange={(v) => setRow(r.key, "videoId", v)}
                    options={[{ value: "", label: "No video" }, ...videos.map((v) => ({ value: String(v.id), label: v.title, hint: v.category }))]} />
                </label>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className={s.add}
          onClick={() => setRows((rs) => [...rs, { key: `n${++seq}`, id: null, exercise: "", sets: "3", reps: "", videoId: "" }])}>
          <Plus size={16} />Add exercise
        </button>
        {rows.length === 0 && <p className="m-muted" style={{ fontSize: 12, margin: 0 }}>No exercises: the day is saved as a rest day with this title.</p>}
        <div className={s.toolbar}>
          <button type="button" className="btn btn-s btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          <SubmitButton className="btn btn-p btn-sm" pendingText="Saving…"><Save size={15} />Save {FULL[day]}</SubmitButton>
        </div>
      </ToastForm>
    </li>
  );
}
