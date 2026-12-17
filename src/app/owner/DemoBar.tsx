"use client";
import { useState, useTransition } from "react";
import { AlertTriangle, ChevronDown, Clock, Play, RotateCcw, Undo2 } from "lucide-react";
import { useToast } from "@/components/Toast";
import { advanceClock, backToToday, resetDemoData, runSchedulerNow } from "./demo-actions";

/** Demo controls. Warns when the demo clock has drifted far from the real date (it changes who is due/overdue). */
export default function DemoBar({ clock, driftDays = 0 }: { clock: string; driftDays?: number }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const run = (fn: () => Promise<{ message: string }>) => start(async () => toast((await fn()).message));
  const drift = Math.abs(driftDays) >= 2;
  // Phones: one slim line; the controls open on tap.
  const [more, setMore] = useState(false);

  return (
    <div className={`demobar${drift ? " demobar-drift" : ""}${more ? " demobar-more" : ""}`} role="region" aria-label="Demo controls">
      <span className="tag">DEMO</span>
      <Clock size={15} />
      <span className="db-lbl">Demo clock</span>
      <span className="clock">{clock}</span>
      {drift && (
        <span className="drift" role="status">
          <AlertTriangle size={14} />
          <span>{driftDays > 0 ? `${driftDays} days ahead` : `${-driftDays} days behind`}<span className="db-long"> {driftDays > 0 ? "of the" : "the"} real date · fees and reminders follow this clock</span></span>
          <button type="button" disabled={pending} onClick={() => run(backToToday)}><Undo2 size={13} /> Back to today</button>
        </span>
      )}
      <button type="button" className="db-toggle" aria-expanded={more} onClick={() => setMore((v) => !v)}>Controls <ChevronDown size={13} /></button>
      <button type="button" disabled={pending} onClick={() => run(() => advanceClock(60))}>+1 hour</button>
      <button type="button" disabled={pending} onClick={() => run(() => advanceClock(60 * 24))}>+1 day</button>
      <span className="sp" />
      <button type="button" disabled={pending} onClick={() => run(runSchedulerNow)}><Play size={13} /> Run scheduler now</button>
      <button type="button" disabled={pending} onClick={() => run(resetDemoData)}><RotateCcw size={13} /> Reset demo</button>
    </div>
  );
}
