"use client";
import { useActionState, useEffect, useState } from "react";
import { Check, UserPlus, X } from "lucide-react";
import { useToast } from "@/components/Toast";
import { initials } from "@/components/Logo";
import { addTrainerAction, type TrainerFormState } from "./actions";
import a from "../members/add-member.module.css";

/** "Add trainer" button + right-side panel (same pattern as Add member). */
export default function AddTrainerDrawer() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<TrainerFormState, FormData>(addTrainerAction, {});
  const [name, setName] = useState("");
  const [key, setKey] = useState(0);
  const toast = useToast();

  useEffect(() => {
    if (state.ok && state.message) {
      toast(state.message);
      setOpen(false);
      setName("");
      setKey((k) => k + 1);
    }
  }, [state, toast]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const shown = name.trim() ? initials(name.trim()) : "";
  return (
    <>
      <button type="button" className="btn btn-p" onClick={() => setOpen(true)} aria-haspopup="dialog"><UserPlus size={17} />Add trainer</button>
      {open && (
        <>
          <div className="scrim" onClick={() => setOpen(false)} />
          <aside className={a.drawer} role="dialog" aria-modal="true" aria-labelledby="at-title">
            <form key={key} action={action} className={a.form}>
              <header className={a.head}>
                <span className={`${a.avatar} ${shown ? a.avatarOn : ""}`} aria-hidden="true">{shown || <UserPlus size={22} />}</span>
                <div className={a.headText}>
                  <h2 id="at-title">{name.trim() || "Add trainer"}</h2>
                  <p>{name.trim() ? "New coach on the team" : "Add a coach who can take PT and online clients."}</p>
                </div>
                <button type="button" className={a.x} onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
              </header>
              <div className={a.body}>
                {state.error && <div className={a.formErr} role="alert">{state.error}</div>}
                <section className={a.sec} aria-labelledby="at-s1">
                  <h3 id="at-s1"><span>1</span>Coach</h3>
                  <label className="field"><span>Full name</span>
                    <input name="name" className="input" required autoComplete="off" placeholder="e.g. Jordan Reyes" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                  </label>
                  <label className="field"><span>Specialty</span>
                    <input name="specialty" className="input" required placeholder="e.g. Strength & PT" maxLength={60} />
                  </label>
                  <label className="field"><span>Short bio <em className={a.opt}>optional</em></span>
                    <textarea name="bio" className="textarea" maxLength={300} placeholder="Experience, certifications, what they love coaching." />
                  </label>
                </section>
                <section className={a.sec} aria-labelledby="at-s2">
                  <h3 id="at-s2"><span>2</span>Contact &amp; login</h3>
                  <div className={a.row2}>
                    <label className="field"><span>Email (for login)</span>
                      <input name="email" type="email" className="input" required autoComplete="off" placeholder="jordan@spotter.demo" />
                    </label>
                    <div className="field">
                      <label htmlFor="at-phone" className={a.lbl}>WhatsApp number</label>
                      <div className={a.prefix}><span>+1</span><input id="at-phone" name="phone" type="tel" placeholder="718 555 0123" autoComplete="off" /></div>
                    </div>
                  </div>
                  <span className={a.hint}>Session reminders and the morning day plan go to this WhatsApp number. Demo password: demo1234.</span>
                </section>
              </div>
              <footer className={a.foot}>
                <span className={a.hint} style={{ marginRight: "auto" }}>They can log in to the trainer app right away.</span>
                <button type="button" className="btn btn-s" onClick={() => setOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-p" disabled={pending}><Check size={17} />{pending ? "Saving…" : "Add trainer"}</button>
              </footer>
            </form>
          </aside>
        </>
      )}
    </>
  );
}
