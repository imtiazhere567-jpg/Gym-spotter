"use client";
import { useEffect, useState } from "react";
import { Check, Circle } from "lucide-react";
import { useToast } from "@/components/Toast";
import { fmtTime } from "@/lib/dates";
import s from "./app.module.css";

export type MealData = { id: number; label: string; timeOfDay: string; description: string; kcal: number | null; protein: number | null };

/* Meal ticks are kept on this device only, one list per member per day (localStorage, no schema change). */
const key = (memberId: number, day: string) => `spotter:meals:${memberId}:${day}`;

function readTicks(memberId: number, day: string): number[] {
  try {
    const raw = window.localStorage.getItem(key(memberId, day));
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((n) => typeof n === "number") : [];
  } catch {
    return [];
  }
}

function writeTicks(memberId: number, day: string, ids: number[]) {
  try {
    window.localStorage.setItem(key(memberId, day), JSON.stringify(ids));
  } catch {
    /* storage blocked: ticks just won't survive a reload */
  }
}

/** Home: horizontal strip of today's meals with the next one highlighted. */
export function DietStrip({ memberId, day, meals }: { memberId: number; day: string; meals: MealData[] }) {
  const [ticks, setTicks] = useState<number[]>([]);
  useEffect(() => {
    setTicks(readTicks(memberId, day));
  }, [memberId, day]);
  const nextId = meals.find((m) => !ticks.includes(m.id))?.id;
  const done = meals.filter((m) => ticks.includes(m.id)).length;
  return (
    <>
      <div className={s.cardH}>
        <h2>Today&apos;s diet</h2><span className={s.sp} />
        <span className={s.small}>{done} of {meals.length} done</span>
      </div>
      <div className={s.strip} role="list" aria-label="Today's meals">
        {meals.map((m) => {
          const isDone = ticks.includes(m.id);
          const isNext = m.id === nextId;
          return (
            <div key={m.id} role="listitem" className={`${s.mealChip} ${isDone ? s.done : ""} ${isNext ? s.next : ""}`}
              aria-label={`${m.label} at ${fmtTime(m.timeOfDay)}${isDone ? ", eaten" : isNext ? ", next" : ""}`}>
              <time>{isDone ? "✓ " : ""}{fmtTime(m.timeOfDay)}</time>
              <b>{m.label}</b>
              <span>{m.description}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Diet tab: targets with progress bars + meal timeline with tick-off. */
export function DietPlanner({ memberId, day, dayLabel, meals, kcalTarget, proteinTarget }: {
  memberId: number; day: string; dayLabel: string; meals: MealData[]; kcalTarget: number | null; proteinTarget: number | null;
}) {
  const [ticks, setTicks] = useState<number[]>([]);
  const toast = useToast();
  useEffect(() => {
    setTicks(readTicks(memberId, day));
  }, [memberId, day]);

  const eaten = meals.filter((m) => ticks.includes(m.id));
  const kcal = eaten.reduce((a, m) => a + (m.kcal ?? 0), 0);
  const prot = eaten.reduce((a, m) => a + (m.protein ?? 0), 0);
  const kT = kcalTarget ?? meals.reduce((a, m) => a + (m.kcal ?? 0), 0);
  const pT = proteinTarget ?? meals.reduce((a, m) => a + (m.protein ?? 0), 0);
  const nextId = meals.find((m) => !ticks.includes(m.id))?.id;
  const pct = (n: number, t: number) => (t > 0 ? Math.min(100, Math.round((n / t) * 100)) : 0);

  function toggle(m: MealData) {
    const on = !ticks.includes(m.id);
    const next = on ? [...ticks, m.id] : ticks.filter((x) => x !== m.id);
    setTicks(next);
    writeTicks(memberId, day, next);
    const nk = meals.filter((x) => next.includes(x.id)).reduce((a, x) => a + (x.kcal ?? 0), 0);
    const np = meals.filter((x) => next.includes(x.id)).reduce((a, x) => a + (x.protein ?? 0), 0);
    toast(on ? `${m.label} ticked off · ${nk.toLocaleString("en-US")} of ${kT.toLocaleString("en-US")} kcal, ${np} of ${pT} g protein` : `${m.label} unticked`);
  }

  return (
    <>
      <section className="m-card" aria-labelledby="tgtTitle">
        <div className={s.cardH}><h2 id="tgtTitle">Today&apos;s targets</h2><span className={s.sp} /><span className={s.small}>{dayLabel}</span></div>
        <div className={s.target}>
          <div className={s.tRow}><span>Calories</span><span><b>{kcal.toLocaleString("en-US")}</b> / {kT.toLocaleString("en-US")} kcal</span></div>
          <div className="bar" role="progressbar" aria-label="Calories eaten" aria-valuemin={0} aria-valuemax={kT} aria-valuenow={kcal}><i style={{ width: `${pct(kcal, kT)}%` }} /></div>
        </div>
        <div className={s.target}>
          <div className={s.tRow}><span>Protein</span><span><b>{prot}</b> / {pT} g</span></div>
          <div className={`bar ${s.barBlue}`} role="progressbar" aria-label="Protein eaten" aria-valuemin={0} aria-valuemax={pT} aria-valuenow={prot}><i style={{ width: `${pct(prot, pT)}%` }} /></div>
        </div>
      </section>

      <section aria-labelledby="mealsTitle" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div className={s.cardH}><h2 id="mealsTitle">Meals</h2><span className={s.sp} /><span className={s.small}>Tap the tick when you&apos;ve eaten</span></div>
        <ul className={s.timeline}>
          {meals.map((m) => {
            const isDone = ticks.includes(m.id);
            const isNext = m.id === nextId;
            return (
              <li key={m.id} className={`${isDone ? s.done : ""} ${isNext ? s.next : ""}`}>
                <button type="button" className={s.tick} aria-pressed={isDone} onClick={() => toggle(m)}
                  aria-label={`${m.label} at ${fmtTime(m.timeOfDay)}${isDone ? ", eaten. Tap to untick" : ". Tap when eaten"}`}>
                  {isDone ? <Check size={20} /> : <Circle size={20} />}
                </button>
                <div className={s.meal}>
                  <div className={s.mealTop}>
                    <time>{fmtTime(m.timeOfDay)}</time><b>{m.label}</b><span className={s.sp} />
                    {isNext && <span className="badge b-pend">Next</span>}
                  </div>
                  <p>{m.description}</p>
                  {(m.kcal != null || m.protein != null) && (
                    <div className={s.macro}>{m.kcal ?? 0} kcal · {m.protein ?? 0} g protein</div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
