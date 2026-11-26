"use client";
import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { SubmitButton, ToastForm } from "../../_lib/ToastForm";
import { saveDietAction } from "./actions";
import s from "../../_lib/trainer.module.css";
import TimePicker from "@/components/TimePicker";

type Meal = { key: number; label: string; timeOfDay: string; description: string; kcal: string; protein: string };
export type DietData = {
  title: string; kcalTarget: string; proteinTarget: string; notes: string; postWorkoutNote: string;
  meals: Omit<Meal, "key">[];
};

let nextKey = 1;

export default function DietEditor({ memberId, initial, isNew }: { memberId: number; initial: DietData; isNew: boolean }) {
  const [plan, setPlan] = useState(() => ({ ...initial, meals: initial.meals.map((m) => ({ ...m, key: nextKey++ })) }));
  const set = (k: keyof Omit<DietData, "meals">, v: string) => setPlan((p) => ({ ...p, [k]: v }));
  const setMeal = (key: number, k: keyof Meal, v: string) =>
    setPlan((p) => ({ ...p, meals: p.meals.map((m) => (m.key === key ? { ...m, [k]: v } : m)) }));
  const total = plan.meals.reduce((n, m) => n + (Number(m.kcal) || 0), 0);
  const protein = plan.meals.reduce((n, m) => n + (Number(m.protein) || 0), 0);

  return (
    <ToastForm action={saveDietAction} className={s.stack} aria-label="Diet plan">
      <input type="hidden" name="memberId" value={memberId} />
      {isNew && <p className="m-muted" style={{ fontSize: 13 }}>No diet plan yet. Fill this in and save to create one.</p>}
      <label className={s.fieldLbl}>Plan title
        <input className="input" name="title" required value={plan.title} onChange={(e) => set("title", e.target.value)} placeholder="Lean muscle · 2,600 kcal" />
      </label>
      <div className={s.grid2}>
        <label className={s.fieldLbl}>Daily kcal target
          <input className="input num" name="kcalTarget" type="number" min={0} inputMode="numeric" value={plan.kcalTarget} onChange={(e) => set("kcalTarget", e.target.value)} />
        </label>
        <label className={s.fieldLbl}>Protein target (g)
          <input className="input num" name="proteinTarget" type="number" min={0} inputMode="numeric" value={plan.proteinTarget} onChange={(e) => set("proteinTarget", e.target.value)} />
        </label>
      </div>
      <div className="m-muted num" style={{ fontSize: 12 }}>Meals add up to {total.toLocaleString("en-US")} kcal · {protein} g protein</div>

      <ul className={s.meals}>
        {plan.meals.map((m, i) => (
          <li key={m.key} className={s.meal}>
            <label className={s.fieldLbl}>Meal
              <input className="input" name="meal_label" value={m.label} onChange={(e) => setMeal(m.key, "label", e.target.value)} placeholder="Breakfast" />
            </label>
            <label className={s.fieldLbl}>Time
              <TimePicker name="meal_time" label="Meal time" size="sm" step={30} value={m.timeOfDay} onChange={(v) => setMeal(m.key, "timeOfDay", v)} />
            </label>
            <button type="button" className={s.del} aria-label={`Remove meal ${i + 1}${m.label ? ` (${m.label})` : ""}`}
              onClick={() => setPlan((p) => ({ ...p, meals: p.meals.filter((x) => x.key !== m.key) }))}>
              <Trash2 size={16} />
            </button>
            <label className={`${s.fieldLbl} ${s.full}`}>What to eat
              <input className="input" name="meal_desc" value={m.description} onChange={(e) => setMeal(m.key, "description", e.target.value)} placeholder="Oats with milk and 3 boiled eggs" />
            </label>
            <div className={s.pair}>
              <label className={s.fieldLbl}>kcal
                <input className="input num" name="meal_kcal" type="number" min={0} inputMode="numeric" value={m.kcal} onChange={(e) => setMeal(m.key, "kcal", e.target.value)} />
              </label>
              <label className={s.fieldLbl}>Protein (g)
                <input className="input num" name="meal_protein" type="number" min={0} inputMode="numeric" value={m.protein} onChange={(e) => setMeal(m.key, "protein", e.target.value)} />
              </label>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className={s.add}
        onClick={() => setPlan((p) => ({ ...p, meals: [...p.meals, { key: nextKey++, label: "", timeOfDay: "12:00", description: "", kcal: "", protein: "" }] }))}>
        <Plus size={16} />Add meal
      </button>

      <label className={s.fieldLbl}>Post-workout note · sent on WhatsApp after each session
        <textarea className={s.textarea} name="postWorkoutNote" value={plan.postWorkoutNote} onChange={(e) => set("postWorkoutNote", e.target.value)} placeholder="Have your protein shake within 30 minutes." />
      </label>
      <label className={s.fieldLbl}>Notes for the client
        <textarea className={s.textarea} name="notes" value={plan.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Drink 3–4 litres of water a day." />
      </label>
      <div className={s.stickySave}>
        <SubmitButton className="btn btn-p btn-block" pendingText="Saving…"><Save size={16} />Save diet plan</SubmitButton>
      </div>
    </ToastForm>
  );
}
