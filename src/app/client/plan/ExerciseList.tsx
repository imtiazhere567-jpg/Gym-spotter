"use client";
import { useOptimistic, useTransition } from "react";
import { Check, CirclePlay } from "lucide-react";
import { useToast } from "@/components/Toast";
import { toggleExerciseAction } from "./actions";
import s from "@/app/member/_shared/app.module.css";

export type ExerciseRow = { id: number; exercise: string; detail: string; done: boolean; videoUrl: string | null; videoTitle: string | null };

/** Exercises for one day with done checkboxes (saved to the plan) and a progress bar. */
export default function ExerciseList({ items, dayTitle, firstName, coach }: { items: ExerciseRow[]; dayTitle: string; firstName: string; coach: string }) {
  const [rows, setRow] = useOptimistic(items, (cur, u: { id: number; done: boolean }) => cur.map((r) => (r.id === u.id ? { ...r, done: u.done } : r)));
  const [, start] = useTransition();
  const toast = useToast();
  const n = rows.filter((r) => r.done).length;
  const pct = rows.length ? Math.round((n / rows.length) * 100) : 0;

  function toggle(id: number, done: boolean) {
    start(async () => {
      setRow({ id, done });
      const res = await toggleExerciseAction({ itemId: id, done });
      if (!res.ok) {
        toast("Couldn't save that. Please try again.");
        return;
      }
      const after = rows.filter((r) => (r.id === id ? done : r.done)).length;
      if (done && after === rows.length) toast(`${dayTitle} done. Nice work, ${firstName}! ${coach} will see it in your log.`);
    });
  }

  return (
    <>
      <div>
        <div className={s.barL}><span>Exercises done</span><b className="num">{n} of {rows.length} · {pct}%</b></div>
        <div className="bar" role="progressbar" aria-label="Exercises done" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={n} style={{ marginTop: 6 }}>
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
      <ul className={s.ex}>
        {rows.map((r) => (
          <li key={r.id} className={r.done ? s.exDone : ""}>
            <label className={s.check}>
              <input type="checkbox" checked={r.done} onChange={(e) => toggle(r.id, e.target.checked)} aria-label={`Mark ${r.exercise} as done`} />
              <span className={s.box}><Check size={16} strokeWidth={3} /></span>
            </label>
            <div>
              <div className={s.nm}>{r.exercise}</div>
              {r.detail && <div className={s.srx}>{r.detail}</div>}
            </div>
            {r.videoUrl ? (
              <a className={`link ${s.watch}`} href={r.videoUrl} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${r.videoTitle ?? r.exercise} (opens in a new tab)`}>
                <CirclePlay size={14} />Watch
              </a>
            ) : <span />}
          </li>
        ))}
      </ul>
    </>
  );
}
