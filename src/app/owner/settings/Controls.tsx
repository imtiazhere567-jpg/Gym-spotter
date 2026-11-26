"use client";
import { useActionState, useEffect, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { useToast } from "@/components/Toast";
import type { SaveState } from "./actions";
import s from "./settings.module.css";

/** useActionState + a toast when the save succeeds. */
export function useSave(action: (prev: SaveState, f: FormData) => Promise<SaveState>) {
  const [state, formAction, pending] = useActionState<SaveState, FormData>(action, {});
  const toast = useToast();
  useEffect(() => {
    if (state.ok && state.message) toast(state.message);
  }, [state, toast]);
  return { state, formAction, pending };
}

/** Branded on/off switch row. A real checkbox (name → "on") keeps forms and keyboard working. */
export function Switch({
  name, checked, defaultChecked, onChange, title, desc, icon,
}: {
  name: string; checked?: boolean; defaultChecked?: boolean; onChange?: (v: boolean) => void;
  title: string; desc?: string; icon: React.ReactNode;
}) {
  const [inner, setInner] = useState(defaultChecked ?? false);
  const v = checked ?? inner;
  return (
    <label className={`${s.sw} ${v ? s.swOn : ""}`}>
      <span className={s.swIc} aria-hidden="true">{icon}</span>
      <span><b>{title}</b>{desc && <small>{desc}</small>}</span>
      <input type="checkbox" role="switch" name={name} checked={v} aria-checked={v}
        onChange={(e) => { if (checked === undefined) setInner(e.target.checked); onChange?.(e.target.checked); }} />
      <span className={s.track} aria-hidden="true" />
    </label>
  );
}

/** − 0 + number stepper (replaces a bare number input). Hidden input carries `name`. */
export function Stepper({
  name, value, onChange, min = 0, max = 30, label, unit,
}: { name: string; value: number; onChange: (v: number) => void; min?: number; max?: number; label: string; unit?: (n: number) => string }) {
  return (
    <div className={s.stepper} role="group" aria-label={label}>
      <input type="hidden" name={name} value={value} />
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Decrease ${label.toLowerCase()}`}><Minus size={15} /></button>
      <output aria-live="polite">{unit ? unit(value) : value}</output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Increase ${label.toLowerCase()}`}><Plus size={15} /></button>
    </div>
  );
}

/** Settings section card: icon header, body, footer with Save. */
export function Section({
  icon, title, desc, children, footNote, error, pending, saveLabel = "Save changes", action,
}: {
  icon: React.ReactNode; title: string; desc: string; children: React.ReactNode; footNote?: React.ReactNode;
  error?: string; pending?: boolean; saveLabel?: string; action?: (f: FormData) => void;
}) {
  const inner = (
    <>
      <header className={s.cardH}>
        <span className={s.cardIc} aria-hidden="true">{icon}</span>
        <div><h2>{title}</h2><p>{desc}</p></div>
      </header>
      <div className={s.cardB}>
        {error && <div className={s.err} role="alert">{error}</div>}
        {children}
      </div>
      {(action || footNote) && (
        <footer className={s.cardF}>
          <span className={s.note}>{footNote}</span>
          {action && <button type="submit" className="btn btn-p" disabled={pending}><Check size={17} />{pending ? "Saving…" : saveLabel}</button>}
        </footer>
      )}
    </>
  );
  return action ? <form action={action} className={s.card}>{inner}</form> : <section className={s.card}>{inner}</section>;
}
