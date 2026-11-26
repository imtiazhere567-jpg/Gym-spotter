"use client";
import { useEffect, useState } from "react";
import { Clapperboard, PlayCircle, X } from "lucide-react";
import { SubmitButton, ToastForm } from "../_lib/ToastForm";
import { setVideosAction } from "./actions";
import s from "../_lib/trainer.module.css";

type Video = { id: number; title: string; category: string; level: string; durationSec: number };
const dur = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

/** "Assign videos" button + bottom sheet with the library grouped by category. */
export default function VideoSheet({ memberId, firstName, videos, assigned }: {
  memberId: number; firstName: string; videos: Video[]; assigned: number[];
}) {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState<Set<number>>(new Set(assigned));
  const cats = [...new Set(videos.map((v) => v.category))];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const toggle = (id: number) => setChecked((c) => {
    const n = new Set(c);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  return (
    <>
      <button type="button" className="btn btn-s btn-block" aria-haspopup="dialog" onClick={() => { setChecked(new Set(assigned)); setOpen(true); }}>
        <Clapperboard size={16} />Assign videos · {assigned.length}
      </button>
      {open && (
        <>
          <button type="button" className={s.scrim} aria-label="Close" onClick={() => setOpen(false)} />
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetH">
            <span className={s.grab} aria-hidden="true" />
            <div className={s.sheetH}>
              <h2 id="sheetH">Assign videos</h2>
              <span className={s.meta}>to {firstName}</span>
              <span className={s.sp} />
              <button type="button" className={s.iconBtn} aria-label="Close" onClick={() => setOpen(false)} autoFocus><X size={17} /></button>
            </div>
            {videos.length === 0 ? (
              <p className="m-muted" style={{ fontSize: 13 }}>The video library is empty. Ask the owner to add videos.</p>
            ) : (
              <ToastForm action={setVideosAction} className={s.stack} aria-label="Video library" onDone={(r) => r.ok && setOpen(false)}>
                <input type="hidden" name="memberId" value={memberId} />
                {cats.map((cat) => (
                  <fieldset key={cat} className={s.cat} style={{ border: 0, padding: 0, margin: 0 }}>
                    <legend className="label" style={{ marginBottom: 6 }}>{cat}</legend>
                    <ul className={s.vids}>
                      {videos.filter((v) => v.category === cat).map((v) => (
                        <li key={v.id}>
                          <label>
                            <span className={s.thumb} aria-hidden="true"><PlayCircle size={18} /><small>{dur(v.durationSec)}</small></span>
                            <span><b>{v.title}</b><span>{v.level[0].toUpperCase() + v.level.slice(1)} · {dur(v.durationSec)}</span></span>
                            <input type="checkbox" name="videoId" value={v.id} checked={checked.has(v.id)} onChange={() => toggle(v.id)} />
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                ))}
                <div style={{ position: "sticky", bottom: 0, background: "var(--ink-900)", paddingTop: 8 }}>
                  <SubmitButton className="btn btn-p btn-block" pendingText="Saving…">
                    Save · {checked.size} {checked.size === 1 ? "video" : "videos"} for {firstName}
                  </SubmitButton>
                </div>
              </ToastForm>
            )}
          </div>
        </>
      )}
    </>
  );
}
