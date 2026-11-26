"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, addMonths, dayOf, fmtDayLong } from "@/lib/dates";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Branded date picker (replaces <input type="date">). Value is "YYYY-MM-DD"; a hidden input carries `name`.
 * Month grid with arrows, click the title to jump months/years, quick picks, keyboard arrows on the grid.
 */
export default function DatePicker({
  name, value, defaultValue, onChange, label = "Date", today: todayProp, min, max, size = "md", invalid, id: idProp,
}: {
  name?: string; value?: string; defaultValue?: string; onChange?: (v: string) => void; label?: string;
  today?: string; min?: string; max?: string; size?: "sm" | "md"; invalid?: boolean; id?: string;
}) {
  const today = todayProp ?? dayOf(new Date());
  const [inner, setInner] = useState(defaultValue ?? today);
  const v = value ?? inner;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(v.slice(0, 7)); // "YYYY-MM"
  const [mode, setMode] = useState<"days" | "months">("days");
  const [focus, setFocus] = useState(v);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const autoId = useId();
  const id = idProp ?? autoId;

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const W = 312, H = 380;
    const up = window.innerHeight - r.bottom < H + 12 && r.top > window.innerHeight - r.bottom;
    setPos({ top: up ? Math.max(8, r.top - H - 6) : r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - W - 8)) });
  }, []);
  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!btn.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) setOpen(false); };
    const onMove = (e: Event) => { if (!pop.current?.contains(e.target as Node)) place(); };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", place);
    setTimeout(() => (pop.current?.querySelector(".dp-focus") as HTMLElement | null)?.focus(), 0);
    return () => { document.removeEventListener("mousedown", onDoc); window.removeEventListener("scroll", onMove, true); window.removeEventListener("resize", place); };
  }, [open, place]);
  useEffect(() => { if (open && mode === "days") (pop.current?.querySelector(".dp-focus") as HTMLElement | null)?.focus(); }, [focus, open, mode]);

  const allowed = (d: string) => (!min || d >= min) && (!max || d <= max);
  const pick = (d: string) => {
    if (!allowed(d)) return;
    if (value === undefined) setInner(d);
    onChange?.(d);
    setOpen(false);
    btn.current?.focus();
  };
  const show = () => { setView(v.slice(0, 7)); setFocus(v); setMode("days"); setOpen(true); };

  // Calendar cells for the viewed month (Monday first)
  const first = `${view}-01`;
  const wd = (new Date(first + "T00:00:00Z").getUTCDay() + 6) % 7;
  const start = addDays(first, -wd);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const [vy, vm] = view.split("-").map(Number);

  const onGridKey = (e: React.KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (step[e.key] !== undefined) {
      e.preventDefault();
      const n = addDays(focus, step[e.key]);
      setFocus(n);
      if (n.slice(0, 7) !== view) setView(n.slice(0, 7));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const n = addMonths(focus, e.key === "PageUp" ? -1 : 1);
      setFocus(n); setView(n.slice(0, 7));
    } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(focus); }
    else if (e.key === "Escape") { setOpen(false); btn.current?.focus(); }
  };

  return (
    <span className="sel sel-block">
      {name && <input type="hidden" name={name} value={v} />}
      <button ref={btn} id={id} type="button" className={`dd-btn dd-${size} dd-block${open ? " dd-open" : ""}${invalid ? " dd-bad" : ""}`}
        aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${fmtDayLong(v)}`} onClick={() => (open ? setOpen(false) : show())}>
        <span className="dd-ic"><CalendarDays size={16} /></span>
        <span className="dd-val num">{fmtDayLong(v)}</span>
        {v === today && <span className="dp-tag">Today</span>}
      </button>
      {open && pos && createPortal(
        <div ref={pop} className="dp" style={{ top: pos.top, left: pos.left }} role="dialog" aria-label={`Choose ${label.toLowerCase()}`}
          onKeyDown={(e) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } }}>
          <div className="dp-head">
            <button type="button" className="dp-nav" aria-label={mode === "days" ? "Previous month" : "Previous year"}
              onClick={() => setView(mode === "days" ? addMonths(first, -1).slice(0, 7) : `${vy - 1}-${pad(vm)}`)}><ChevronLeft size={18} /></button>
            <button type="button" className="dp-title" onClick={() => setMode(mode === "days" ? "months" : "days")} aria-label="Switch between days and months">
              {mode === "days" ? `${MONTHS[vm - 1]} ${vy}` : vy}
            </button>
            <button type="button" className="dp-nav" aria-label={mode === "days" ? "Next month" : "Next year"}
              onClick={() => setView(mode === "days" ? addMonths(first, 1).slice(0, 7) : `${vy + 1}-${pad(vm)}`)}><ChevronRight size={18} /></button>
          </div>

          {mode === "days" ? (
            <div className="dp-grid" role="grid" aria-label={`${MONTHS[vm - 1]} ${vy}`} onKeyDown={onGridKey}>
              {DOW.map((d) => <span key={d} className="dp-dow" role="columnheader">{d}</span>)}
              {cells.map((d) => {
                const out = d.slice(0, 7) !== view;
                const cls = ["dp-day", out && "dp-out", d === today && "dp-today", d === v && "dp-sel", d === focus && "dp-focus", !allowed(d) && "dp-dis"].filter(Boolean).join(" ");
                return (
                  <button key={d} type="button" role="gridcell" aria-selected={d === v} aria-label={fmtDayLong(d)} tabIndex={d === focus ? 0 : -1}
                    className={cls} disabled={!allowed(d)} onClick={() => pick(d)}>{Number(d.slice(8))}</button>
                );
              })}
            </div>
          ) : (
            <div className="dp-months">
              {MONTHS.map((m, i) => (
                <button key={m} type="button" className={`dp-month${i + 1 === vm ? " dp-sel" : ""}`} onClick={() => { setView(`${vy}-${pad(i + 1)}`); setMode("days"); }}>{m.slice(0, 3)}</button>
              ))}
            </div>
          )}

          <div className="dp-quick">
            {([["Today", today], ["Tomorrow", addDays(today, 1)], ["+1 week", addDays(today, 7)], ["+1 month", addMonths(today, 1)]] as const).map(([l, d]) => (
              <button key={l} type="button" className={`dp-chip${d === v ? " dp-chip-on" : ""}`} disabled={!allowed(d)} onClick={() => pick(d)}>{l}</button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </span>
  );
}
