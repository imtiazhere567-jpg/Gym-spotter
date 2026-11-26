"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Clock, Moon, Sun, Sunrise } from "lucide-react";
import { timeOf } from "@/lib/dates";

/** "19:00" → "7:00 PM" */
const fmt = (hhmm: string) => {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return "";
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Branded time picker (replaces <input type="time">): a button that opens a grid of times,
 * grouped into Morning / Afternoon / Evening, every `step` minutes. A hidden input carries `name` = "HH:mm".
 */
export default function TimePicker({
  name, value, defaultValue, onChange, label = "Time", step = 15, from = 5, to = 23, size = "md", invalid, id: idProp,
}: {
  name?: string; value?: string; defaultValue?: string; onChange?: (v: string) => void; label?: string;
  step?: 15 | 30 | 60; from?: number; to?: number; size?: "sm" | "md"; invalid?: boolean; id?: string;
}) {
  // No value given → start at the current time (gym timezone), rounded up to the next step.
  const nowHHMM = timeOf(new Date());
  const roundUp = (t: string) => {
    const m = Math.min(23 * 60 + 59, Math.ceil((Number(t.slice(0, 2)) * 60 + Number(t.slice(3))) / step) * step);
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  };
  const nowSlot = roundUp(nowHHMM);
  const [inner, setInner] = useState(defaultValue ?? nowSlot);
  const v = value ?? inner;
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const autoId = useId();
  const id = idProp ?? autoId;

  const slots: string[] = [];
  for (let h = from; h <= to; h++) for (let m = 0; m < 60; m += step) slots.push(`${pad(h)}:${pad(m)}`);
  const groups: [string, React.ReactNode, string[]][] = [
    ["Morning", <Sunrise key="m" size={14} />, slots.filter((s) => Number(s.slice(0, 2)) < 12)],
    ["Afternoon", <Sun key="a" size={14} />, slots.filter((s) => Number(s.slice(0, 2)) >= 12 && Number(s.slice(0, 2)) < 17)],
    ["Evening", <Moon key="e" size={14} />, slots.filter((s) => Number(s.slice(0, 2)) >= 17)],
  ];

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const W = 340, H = 380;
    const up = window.innerHeight - r.bottom < H + 12 && r.top > window.innerHeight - r.bottom;
    setPos({ top: up ? Math.max(8, r.top - H - 6) : r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - W - 8)), up });
  }, []);
  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!btn.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const onMove = (e: Event) => { if (!pop.current?.contains(e.target as Node)) place(); };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", place);
    // bring the selected time into view
    setTimeout(() => (pop.current?.querySelector(".tp-on") as HTMLElement | null)?.scrollIntoView({ block: "center" }), 0);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  const pick = (t: string) => {
    if (value === undefined) setInner(t);
    onChange?.(t);
    setOpen(false);
    btn.current?.focus();
  };

  return (
    <span className="sel sel-block">
      {name && <input type="hidden" name={name} value={v} />}
      <button ref={btn} id={id} type="button" className={`dd-btn dd-${size} dd-block${open ? " dd-open" : ""}${invalid ? " dd-bad" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${fmt(v) || "not set"}`} onClick={() => setOpen((o) => !o)}>
        <span className="dd-ic"><Clock size={16} /></span>
        <span className="dd-val num">{fmt(v) || "Pick a time"}</span>
      </button>
      {open && pos && createPortal(
        <div ref={pop} className={`tp ${pos.up ? "dd-up" : ""}`} style={{ top: pos.top, left: pos.left }} role="dialog" aria-label={`Choose ${label.toLowerCase()}`}>
          <div className="tp-top">
            <span><Clock size={14} />Now <b className="num">{fmt(nowHHMM)}</b></span>
            <button type="button" className="dp-chip" onClick={() => pick(nowSlot)}>Use now</button>
          </div>
          <div className="tp-body">
            {groups.map(([g, icon, list]) => list.length > 0 && (
              <div key={g} className="tp-group">
                <span className="tp-gh">{icon}{g}</span>
                <div className="tp-grid">
                  {list.map((t) => (
                    <button key={t} type="button" className={`tp-slot num${t === v ? " tp-on" : ""}${t === nowSlot ? " tp-now" : ""}`} aria-pressed={t === v} onClick={() => pick(t)} title={t === nowSlot ? "Now" : undefined}>
                      {fmt(t).replace(" AM", "").replace(" PM", "")}<small>{Number(t.slice(0, 2)) >= 12 ? "PM" : "AM"}</small>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <label className="tp-custom">
            <span>Custom time</span>
            <input type="time" value={v} onChange={(e) => e.target.value && pick(e.target.value)} aria-label="Type a custom time" />
          </label>
        </div>,
        document.body,
      )}
    </span>
  );
}
