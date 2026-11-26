"use client";
import { useEffect, useState } from "react";
import { Clapperboard, X } from "lucide-react";
import { AddVideoForm } from "./VideoControls";
import a from "../members/add-member.module.css";

/** "Add video" button + right-side panel (same pattern as Add member / Add trainer). */
export default function AddVideoDrawer({ categories }: { categories: { id: number; name: string }[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button type="button" className="btn btn-p" onClick={() => setOpen(true)} aria-haspopup="dialog"><Clapperboard size={17} />Add video</button>
      {open && (
        <>
          <div className="scrim" onClick={() => setOpen(false)} />
          <aside className={a.drawer} role="dialog" aria-modal="true" aria-labelledby="av-title">
            <header className={a.head}>
              <span className={`${a.avatar} ${a.avatarOn}`} aria-hidden="true"><Clapperboard size={22} /></span>
              <div className={a.headText}>
                <h2 id="av-title">Add video</h2>
                <p>Paste a YouTube or Vimeo link. Trainers can assign it right away.</p>
              </div>
              <button type="button" className={a.x} onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
            </header>
            <div className={a.body}>
              <section className={a.sec}>
                <AddVideoForm categories={categories} onDone={() => setOpen(false)} />
              </section>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
