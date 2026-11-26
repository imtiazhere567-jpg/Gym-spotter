"use client";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Dumbbell, MonitorSmartphone, Package, X } from "lucide-react";
import { useToast } from "@/components/Toast";
import { currencySymbol, fmtMoney } from "@/lib/dates";
import { savePackage, type PackageState } from "./actions";
import a from "../members/add-member.module.css";
import s from "./packages.module.css";

export type Pkg = { id: number; name: string; duration: "monthly" | "quarterly" | "yearly"; price: number; isOnline: boolean };
const DURS = [["monthly", "Monthly", 1], ["quarterly", "Quarterly", 3], ["yearly", "Yearly", 12]] as const;

/** Add / edit a package in a right-side panel (same pattern as Add member). */
export default function PackageDrawer({ pkg, onClose }: { pkg: Pkg | null; onClose: () => void }) {
  const [state, action, pending] = useActionState<PackageState, FormData>(savePackage, { ok: false });
  const [name, setName] = useState(pkg?.name ?? "");
  const [dur, setDur] = useState<Pkg["duration"]>(pkg?.duration ?? "monthly");
  const [price, setPrice] = useState(pkg ? String(pkg.price) : "");
  const [online, setOnline] = useState(pkg?.isOnline ?? false);
  const last = useRef<number | undefined>(undefined);
  const toast = useToast();
  const router = useRouter();
  const err = state.errors ?? {};
  const months = DURS.find((d) => d[0] === dur)![2];
  const p = Number(price) || 0;

  useEffect(() => {
    if (!state.nonce || state.nonce === last.current) return;
    last.current = state.nonce;
    if (state.ok) { toast(state.message ?? "Saved"); router.refresh(); onClose(); }
  }, [state, toast, router, onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className={a.drawer} role="dialog" aria-modal="true" aria-labelledby="pk-title">
        <form className={a.form} noValidate onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
          <header className={a.head}>
            <span className={`${a.avatar} ${a.avatarOn}`} aria-hidden="true"><Package size={22} /></span>
            <div className={a.headText}>
              <h2 id="pk-title">{pkg ? `Edit ${pkg.name}` : name.trim() || "Add package"}</h2>
              <p>{pkg ? "Changes apply to new members. Existing members keep their own fee." : "A new plan members can sign up for."}</p>
            </div>
            <button type="button" className={a.x} onClick={onClose} aria-label="Close"><X size={18} /></button>
          </header>
          <div className={a.body}>
            {pkg && <input type="hidden" name="id" value={pkg.id} />}
            <input type="hidden" name="duration" value={dur} />
            {online && <input type="hidden" name="isOnline" value="on" />}
            {state.message && !state.ok && <div className={a.formErr} role="alert">{state.message}</div>}

            <section className={a.sec}>
              <h3><span>1</span>Plan</h3>
              <label className="field"><span>Name</span>
                <input className={`input${err.name ? ` ${a.bad}` : ""}`} name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Student Monthly" autoComplete="off" autoFocus />
                {err.name && <span className="error">{err.name}</span>}
              </label>
              <div className={a.types} role="radiogroup" aria-label="Package type">
                <label className={a.typeCard}>
                  <input type="radio" name="t" checked={!online} onChange={() => setOnline(false)} />
                  <span className={a.typeIc}><Dumbbell size={20} /></span>
                  <span><b>In-gym</b><small>Trains at the gym. PT can be added.</small></span>
                  <Check size={16} className={a.tick} aria-hidden="true" />
                </label>
                <label className={a.typeCard}>
                  <input type="radio" name="t" checked={online} onChange={() => setOnline(true)} />
                  <span className={a.typeIc}><MonitorSmartphone size={20} /></span>
                  <span><b>Online coaching</b><small>App, videos, plan and check-ins.</small></span>
                  <Check size={16} className={a.tick} aria-hidden="true" />
                </label>
              </div>
            </section>

            <section className={a.sec}>
              <h3><span>2</span>Billing</h3>
              <div className="field">
                <span className={a.lbl}>Billed every</span>
                <div className={a.plans} role="radiogroup" aria-label="Duration">
                  {DURS.map(([k, l, m]) => (
                    <label key={k} className={a.plan}>
                      <input type="radio" name="d" checked={dur === k} onChange={() => setDur(k)} />
                      <b>{l}</b><strong className="num">{m}</strong><small>month{m === 1 ? "" : "s"}</small>
                    </label>
                  ))}
                </div>
                {err.duration && <span className="error">{err.duration}</span>}
              </div>
              <div className="field">
                <label htmlFor="pk-price" className={a.lbl}>Price</label>
                <div className={`${a.prefix}${err.price ? ` ${a.bad}` : ""}`}><span>{currencySymbol()}</span>
                  <input id="pk-price" className="num" name="price" type="number" min={0} step={1} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="60" />
                </div>
                {err.price && <span className="error">{err.price}</span>}
              </div>
            </section>

            <section className={s.preview} aria-live="polite" aria-label="Preview">
              <span className="label">Preview</span>
              <div className={s.pvRow}>
                <div>
                  <b>{name.trim() || "New package"}</b>
                  <small>{online ? "Online coaching" : "In-gym"} · billed every {months === 1 ? "month" : months === 12 ? "year" : `${months} months`}</small>
                </div>
                <div className={s.pvPrice}><b className="num">{fmtMoney(p)}</b><small className="num">{fmtMoney(p / months)}/mo</small></div>
              </div>
            </section>
          </div>
          <footer className={a.foot}>
            <span className={a.hint} style={{ marginRight: "auto" }}>{pkg ? "Existing members keep their fee." : "Shows up in Add member right away."}</span>
            <button type="button" className="btn btn-s" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-p" disabled={pending}><Check size={17} />{pending ? "Saving…" : pkg ? "Save changes" : "Add package"}</button>
          </footer>
        </form>
      </aside>
    </>
  );
}
