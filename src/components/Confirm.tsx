"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";

/* Branded confirmation pop-up (replaces the browser's confirm()).
   const confirm = useConfirm(); if (!(await confirm({ title, message, confirmLabel, danger: true }))) return; */

type Opts = { title: string; message?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean };
const Ctx = createContext<(o: Opts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = useState<Opts | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  const ask = useCallback((o: Opts) => {
    lastFocus.current = document.activeElement as HTMLElement | null;
    setOpts(o);
    return new Promise<boolean>((res) => { resolver.current = res; });
  }, []);
  const done = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpts(null);
    lastFocus.current?.focus?.();
  }, []);

  useEffect(() => {
    if (!opts) return;
    (opts.danger ? cancelRef : okRef).current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") done(false);
      if (e.key === "Tab") {
        // keep focus inside the two buttons
        const a = cancelRef.current, b = okRef.current;
        if (!a || !b) return;
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
        else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [opts, done]);

  return (
    <Ctx.Provider value={ask}>
      {children}
      {opts && (
        <>
          <div className="scrim cf-scrim" onClick={() => done(false)} />
          <div className="cf" role="alertdialog" aria-modal="true" aria-labelledby="cf-title" aria-describedby={opts.message ? "cf-msg" : undefined}>
            <span className={`cf-ic${opts.danger ? " cf-danger" : ""}`}>{opts.danger ? <AlertTriangle size={22} /> : <HelpCircle size={22} />}</span>
            <h2 id="cf-title">{opts.title}</h2>
            {opts.message && <p id="cf-msg">{opts.message}</p>}
            <div className="cf-actions">
              <button ref={cancelRef} type="button" className="btn btn-s" onClick={() => done(false)}>{opts.cancelLabel ?? "Cancel"}</button>
              <button ref={okRef} type="button" className={`btn ${opts.danger ? "btn-ink cf-go" : "btn-p"}`} onClick={() => done(true)}>{opts.confirmLabel ?? "Confirm"}</button>
            </div>
          </div>
        </>
      )}
    </Ctx.Provider>
  );
}
