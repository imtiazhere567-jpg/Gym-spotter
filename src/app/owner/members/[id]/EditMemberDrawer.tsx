"use client";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Check, Package, Pencil, UserX, X } from "lucide-react";
import { useToast } from "@/components/Toast";
import Select from "@/components/Select";
import { fmtMoney } from "@/lib/dates";
import s from "../../_lib/owner.module.css";
import { updateMember, type EditMemberState } from "./actions";

type Pkg = { id: number; name: string; price: number; isOnline: boolean };
type Trainer = { id: number; name: string; specialty: string };

export default function EditMemberDrawer(props: {
  memberId: number;
  type: "offline" | "online";
  packageId: number;
  feeAmount: number;
  phone: string;
  status: "active" | "expired" | "frozen";
  trainerId: number | null;
  hasPt: boolean;
  packages: Pkg[];
  trainers: Trainer[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<EditMemberState, FormData>(updateMember, { ok: false });
  const pkgs = props.packages.filter((p) => p.isOnline === (props.type === "online"));
  const [pkgId, setPkgId] = useState(props.packageId);
  const [fee, setFee] = useState(String(props.feeAmount));
  const last = useRef<number | undefined>(undefined);
  const toast = useToast();
  const err = state.errors ?? {};

  useEffect(() => {
    if (!state.nonce || state.nonce === last.current) return;
    last.current = state.nonce;
    if (state.ok) { toast(state.message ?? "Saved"); setOpen(false); }
  }, [state, toast]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const openDrawer = () => {
    setPkgId(props.packageId);
    setFee(String(props.feeAmount));
    setOpen(true);
  };
  const errEl = (k: string) => (err[k] ? <span className="error">{err[k]}</span> : null);
  const bad = (base: string, k: string) => (err[k] ? `${base} ${s.inputBad}` : base);
  const local = props.phone.replace(/^\+1/, "");

  return (
    <>
      <button className="btn btn-s" type="button" aria-haspopup="dialog" onClick={openDrawer}><Pencil size={16} />Edit</button>
      {open && (
        <>
          <div className="scrim" onClick={() => setOpen(false)} />
          <aside className={`drawer ${s.drawerAnim}`} role="dialog" aria-modal="true" aria-labelledby="em-title">
            <form
              className={s.drawerForm}
              noValidate
              onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}
            >
              <input type="hidden" name="memberId" value={props.memberId} />
              <div className={s.drawerH}>
                <div><h2 id="em-title">Edit member</h2><p>Changes apply to the current bill and future reminders.</p></div>
                <button type="button" className={s.x} onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
              </div>
              <div className="drawer-b">
                {state.message && !state.ok && <div className={s.formErr} role="alert">{state.message}</div>}
                <div className={s.row2}>
                  <div className="field">
                    <span>Package</span>
                    <Select name="packageId" label="Package" value={String(pkgId)} invalid={!!err.packageId}
                      onChange={(v) => {
                        const id = Number(v);
                        setPkgId(id);
                        const p = props.packages.find((x) => x.id === id);
                        if (p) setFee(String(p.price));
                      }}
                      options={pkgs.map((p) => ({ value: String(p.id), label: p.name, hint: fmtMoney(p.price), icon: <Package size={16} /> }))} />
                    {errEl("packageId")}
                  </div>
                  <label className="field">
                    <span>Fee amount ($)</span>
                    <input className={bad("input num", "feeAmount")} name="feeAmount" type="number" min={0} step={500} value={fee} onChange={(e) => setFee(e.target.value)} />
                    {errEl("feeAmount")}
                  </label>
                </div>
                <div className="field">
                  <label htmlFor="em-phone" style={{ fontSize: 12.5, fontWeight: 600 }}>WhatsApp number</label>
                  <div className={`${s.prefix}${err.phone ? ` ${s.inputBad}` : ""}`}>
                    <span>+1</span>
                    <input id="em-phone" name="phone" inputMode="numeric" defaultValue={local} maxLength={12} autoComplete="off" />
                  </div>
                  {errEl("phone")}
                </div>
                <div className="field">
                  <span id="em-status">Status</span>
                  <div className={s.seg} role="radiogroup" aria-labelledby="em-status">
                    <label><input type="radio" name="status" value="active" defaultChecked={props.status !== "frozen"} />Active</label>
                    <label><input type="radio" name="status" value="frozen" defaultChecked={props.status === "frozen"} />Frozen</label>
                  </div>
                  <span className={s.hint}>Freeze a membership while someone is away. Paying a fee makes it active again.</span>
                </div>
                <div className="field">
                  <span>{props.hasPt ? "PT trainer" : props.type === "online" ? "Online coach" : "Trainer"}</span>
                  <Select name="trainerId" label="Trainer" defaultValue={props.trainerId ? String(props.trainerId) : ""} invalid={!!err.trainerId}
                    options={[
                      ...props.trainers.map((t) => ({ value: String(t.id), label: t.name, hint: t.specialty, icon: <span className="dd-av dd-av-ink">{t.name.split(" ").map((x) => x[0]).join("").slice(0, 2)}</span> })),
                      { value: "", label: "No trainer", icon: <UserX size={16} /> },
                    ]} />
                  {errEl("trainerId")}
                </div>
              </div>
              <div className="drawer-f">
                <button type="button" className="btn btn-s" onClick={() => setOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-p" disabled={pending}><Check size={17} />{pending ? "Saving…" : "Save changes"}</button>
              </div>
            </form>
          </aside>
        </>
      )}
    </>
  );
}
