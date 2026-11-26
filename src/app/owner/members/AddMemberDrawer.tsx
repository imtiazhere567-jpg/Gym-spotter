"use client";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, BellRing, CalendarCheck, Check, CreditCard, Dumbbell, Landmark, MessageCircle, MonitorSmartphone, Receipt, UserPlus, UserX, X } from "lucide-react";
import Dropdown from "@/components/Dropdown";
import TimePicker from "@/components/TimePicker";
import DatePicker from "@/components/DatePicker";
import { useToast } from "@/components/Toast";
import { initials } from "@/components/Logo";
import { addDays, addMonths, currencySymbol, fmtDay, fmtDayLong, fmtMoney } from "@/lib/dates";
import { createMember, type AddMemberState } from "./actions";
import a from "./add-member.module.css";

type Pkg = { id: number; name: string; months: number; price: number; isOnline: boolean };
type Trainer = { id: number; name: string; specialty: string };

const DAYS: [number, string][] = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]];
type PayMethod = "cash" | "card" | "bank";
const PAY: { id: PayMethod; label: string; hint: string; Icon: typeof Banknote; ref: string; refHint: string }[] = [
  { id: "cash", label: "Cash", hint: "Paid in hand at the desk", Icon: Banknote, ref: "Receipt book no.", refHint: "e.g. 0421" },
  { id: "card", label: "Card", hint: "Card machine at the desk", Icon: CreditCard, ref: "Card last 4 digits", refHint: "e.g. 4242" },
  { id: "bank", label: "Bank transfer", hint: "Sent to the gym account", Icon: Landmark, ref: "Transfer reference", refHint: "e.g. TRX-88213" },
];
const duration = (m: number) => (m === 1 ? "1 month" : m === 12 ? "1 year" : `${m} months`);

export default function AddMemberDrawer({ today, packages, trainers, initialOpen }: { today: string; packages: Pkg[]; trainers: Trainer[]; initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const [state, action, pending] = useActionState<AddMemberState, FormData>(createMember, { ok: false });
  const [type, setType] = useState<"offline" | "online">("offline");
  const pkgsFor = (t: "offline" | "online") => packages.filter((p) => p.isOnline === (t === "online"));
  const [pkgId, setPkgId] = useState<number>(pkgsFor("offline")[0]?.id ?? packages[0]?.id ?? 0);
  const [fee, setFee] = useState<string>(String(pkgsFor("offline")[0]?.price ?? packages[0]?.price ?? ""));
  const [join, setJoin] = useState(today);
  const [pt, setPt] = useState(false);
  const [name, setName] = useState("");
  const [coach, setCoach] = useState<string>(String(trainers[0]?.id ?? ""));
  const [payMethod, setPayMethod] = useState<PayMethod>("cash");
  const [formKey, setFormKey] = useState(0);
  const lastNonce = useRef<number | undefined>(undefined);
  const nameRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const toast = useToast();

  const pkg = packages.find((p) => p.id === pkgId);
  const validJoin = /^\d{4}-\d{2}-\d{2}$/.test(join);
  const nextDue = pkg && validJoin ? addMonths(join, pkg.months) : null;
  const err = state.errors ?? {};
  const feeNum = Number(fee) || 0;

  const reset = () => {
    setType("offline");
    const first = pkgsFor("offline")[0] ?? packages[0];
    setPkgId(first?.id ?? 0);
    setFee(String(first?.price ?? ""));
    setJoin(today);
    setPt(false);
    setName("");
    setCoach(String(trainers[0]?.id ?? ""));
    setPayMethod("cash");
    setFormKey((k) => k + 1);
  };
  const close = () => {
    setOpen(false);
    if (initialOpen) router.replace("/owner/members", { scroll: false });
  };

  useEffect(() => {
    if (!state.nonce || state.nonce === lastNonce.current) return;
    lastNonce.current = state.nonce;
    if (state.ok) {
      toast(state.message ?? "Member added");
      setOpen(false);
      reset();
      router.replace(`/owner/members?new=${state.memberId}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  useEffect(() => {
    if (!open) return;
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const changeType = (t: "offline" | "online") => {
    setType(t);
    if (t === "online") setPt(false);
    const first = pkgsFor(t)[0];
    if (first) { setPkgId(first.id); setFee(String(first.price)); }
  };
  const changePkg = (id: number) => {
    setPkgId(id);
    const p = packages.find((x) => x.id === id);
    if (p) setFee(String(p.price));
  };
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };

  const inputCls = (k: string) => `input${err[k] ? ` ${a.bad}` : ""}`;
  const errEl = (k: string) => (err[k] ? <span className="error" id={`am-${k}-err`}>{err[k]}</span> : null);
  const desc = (k: string, hint?: string) => (err[k] ? `am-${k}-err` : hint);
  const shown = name.trim() ? initials(name.trim()) : "";

  return (
    <>
      <button className="btn btn-p" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}><UserPlus size={17} />Add member</button>
      {open && (
        <>
          <div className="scrim" onClick={close} />
          <aside className={a.drawer} role="dialog" aria-modal="true" aria-labelledby="am-title">
            <form key={formKey} className={a.form} onSubmit={onSubmit} noValidate>
              <header className={a.head}>
                <span className={`${a.avatar} ${shown ? a.avatarOn : ""}`} aria-hidden="true">{shown || <UserPlus size={22} />}</span>
                <div className={a.headText}>
                  <h2 id="am-title">{name.trim() || "Add member"}</h2>
                  <p>{name.trim() ? `New ${type === "online" ? "online coaching client" : "in-gym member"}${pt ? " with personal training" : ""}` : "Register a member in under a minute."}</p>
                </div>
                <button type="button" className={a.x} onClick={close} aria-label="Close"><X size={18} /></button>
              </header>

              <div className={a.body}>
                {state.message && !state.ok && <div className={a.formErr} role="alert">{state.message}</div>}

                {/* 1 · Member */}
                <section className={a.sec} aria-labelledby="am-s1">
                  <h3 id="am-s1"><span>1</span>Member</h3>
                  <label className="field">
                    <span>Full name</span>
                    <input ref={nameRef} className={inputCls("name")} name="name" required placeholder="e.g. Jordan Blake" autoComplete="off"
                      value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!err.name} aria-describedby={desc("name")} />
                    {errEl("name")}
                  </label>
                  <div className={a.row2}>
                    <div className="field">
                      <label htmlFor="am-phone" className={a.lbl}>WhatsApp number</label>
                      <div className={`${a.prefix}${err.phone ? ` ${a.bad}` : ""}`}>
                        <span>+1</span>
                        <input id="am-phone" name="phone" inputMode="numeric" required placeholder="718 555 0123" maxLength={14} autoComplete="off" aria-invalid={!!err.phone} aria-describedby={desc("phone", "am-phone-hint")} />
                      </div>
                      {err.phone ? errEl("phone") : <span className={a.hint} id="am-phone-hint">Reminders and invoices go here.</span>}
                    </div>
                    <label className="field">
                      <span>Email <em className={a.opt}>optional</em></span>
                      <input className={inputCls("email")} name="email" type="email" placeholder="jordan@email.com" autoComplete="off" aria-invalid={!!err.email} aria-describedby={desc("email", "am-email-hint")} />
                      {err.email ? errEl("email") : <span className={a.hint} id="am-email-hint">For app login. Demo password: demo1234</span>}
                    </label>
                  </div>
                </section>

                {/* 2 · Membership */}
                <section className={a.sec} aria-labelledby="am-s2">
                  <h3 id="am-s2"><span>2</span>Membership</h3>
                  <div className={a.types} role="radiogroup" aria-label="Membership type">
                    <label className={a.typeCard}>
                      <input type="radio" name="type" value="offline" checked={type === "offline"} onChange={() => changeType("offline")} />
                      <span className={a.typeIc}><Dumbbell size={20} /></span>
                      <span><b>In-gym</b><small>Trains at the gym. Personal training available.</small></span>
                      <Check size={16} className={a.tick} aria-hidden="true" />
                    </label>
                    <label className={a.typeCard}>
                      <input type="radio" name="type" value="online" checked={type === "online"} onChange={() => changeType("online")} />
                      <span className={a.typeIc}><MonitorSmartphone size={20} /></span>
                      <span><b>Online coaching</b><small>Trains from home with the app, videos and check-ins.</small></span>
                      <Check size={16} className={a.tick} aria-hidden="true" />
                    </label>
                  </div>

                  <div className="field">
                    <span className={a.lbl} id="am-plan">Plan</span>
                    <div className={a.plans} role="radiogroup" aria-labelledby="am-plan">
                      {pkgsFor(type).map((p) => (
                        <label key={p.id} className={a.plan}>
                          <input type="radio" name="packageId" value={p.id} checked={pkgId === p.id} onChange={() => changePkg(p.id)} />
                          <b>{p.name}</b>
                          <strong className="num">{fmtMoney(p.price)}</strong>
                          <small>{duration(p.months)}</small>
                        </label>
                      ))}
                      {pkgsFor(type).length === 0 && <p className={a.hint}>No {type === "online" ? "online" : "in-gym"} plans yet. Add one under Packages.</p>}
                    </div>
                    {errEl("packageId")}
                  </div>

                  <div className={a.row2}>
                    <label className="field">
                      <span>Joining date</span>
                      <DatePicker name="joiningDate" label="Joining date" value={join} onChange={setJoin} today={today} invalid={!!err.joiningDate} />
                      {errEl("joiningDate")}
                    </label>
                    <div className="field">
                      <label htmlFor="am-fee" className={a.lbl}>Fee amount</label>
                      <div className={`${a.prefix}${err.feeAmount ? ` ${a.bad}` : ""}`}>
                        <span>{currencySymbol()}</span>
                        <input id="am-fee" className="num" name="feeAmount" type="number" min={0} step={1} value={fee} onChange={(e) => setFee(e.target.value)} required aria-invalid={!!err.feeAmount} />
                      </div>
                      {err.feeAmount ? errEl("feeAmount") : <span className={a.hint}>{pkg && feeNum !== pkg.price ? `Custom price (plan is ${fmtMoney(pkg.price)})` : "Plan price. Change it for a discount."}</span>}
                    </div>
                  </div>
                </section>

                {/* 3 · Training */}
                <section className={a.sec} aria-labelledby="am-s3">
                  <h3 id="am-s3"><span>3</span>{type === "online" ? "Coach" : "Personal training"}</h3>
                  {type === "online" ? (
                    <div className="field">
                      <span className={a.lbl}>Online coach <em className={a.opt}>optional</em></span>
                      <input type="hidden" name="coachId" value={coach} />
                      <div className={a.ddFull}>
                        <Dropdown
                          size="md" label="Online coach" value={coach} onChange={setCoach}
                          options={[
                            ...trainers.map((t) => ({ value: String(t.id), label: t.name, hint: t.specialty, icon: <span className={a.ddAv}>{initials(t.name)}</span> })),
                            { value: "", label: "No coach yet", hint: "Assign one later from the member profile", icon: <UserX size={16} /> },
                          ]}
                        />
                      </div>
                      <span className={a.hint}>The coach builds their weekly plan, assigns videos and reviews check-ins.</span>
                    </div>
                  ) : (
                    <>
                      <label className={`${a.toggle} ${pt ? a.toggleOn : ""}`}>
                        <span className={a.typeIc}><Dumbbell size={18} /></span>
                        <span><b>Add personal training</b><small>Recurring sessions with a trainer, reminders and a diet plan.</small></span>
                        <input type="checkbox" name="pt" checked={pt} onChange={(e) => setPt(e.target.checked)} />
                        <span className={a.switch} aria-hidden="true" />
                      </label>
                      {pt && (
                        <div className={a.ptBox}>
                          <div className="field">
                            <span className={a.lbl} id="am-tr">Trainer</span>
                            <div className={a.trainers} role="radiogroup" aria-labelledby="am-tr">
                              {trainers.map((t, i) => (
                                <label key={t.id} className={a.trainer}>
                                  <input type="radio" name="trainerId" value={t.id} defaultChecked={i === 0} />
                                  <span className={a.tAv}>{initials(t.name)}</span>
                                  <span><b>{t.name.split(" ")[0]}</b><small>{t.specialty}</small></span>
                                </label>
                              ))}
                            </div>
                            {errEl("trainerId")}
                          </div>
                          <div className="field">
                            <span className={a.lbl} id="am-days">Training days</span>
                            <div className={a.days} role="group" aria-labelledby="am-days">
                              {DAYS.map(([n, label]) => (
                                <label key={n}><input type="checkbox" name="days" value={n} defaultChecked={n === 1 || n === 3 || n === 5} /><span>{label}</span></label>
                              ))}
                            </div>
                            {errEl("days")}
                          </div>
                          <div className={a.row2}>
                            <label className="field">
                              <span>Session time</span>
                              <TimePicker name="time" label="Session time" invalid={!!err.time} />
                              {errEl("time")}
                            </label>
                            <label className="field">
                              <span>Focus <em className={a.opt}>optional</em></span>
                              <input className={inputCls("focus")} name="focus" placeholder="Strength, Mobility…" autoComplete="off" />
                              {errEl("focus")}
                            </label>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </section>

                {/* 4 · First payment */}
                <section className={a.sec} aria-labelledby="am-s4">
                  <h3 id="am-s4"><span>4</span>First payment</h3>
                  <div className="field">
                    <span className={a.lbl} id="am-pay">How did they pay {fmtMoney(feeNum)}?</span>
                    <div className={a.payMethods} role="radiogroup" aria-labelledby="am-pay">
                      {PAY.map(({ id, label, hint, Icon }) => (
                        <label key={id} className={a.payCard}>
                          <input type="radio" name="payMethod" value={id} checked={payMethod === id} onChange={() => setPayMethod(id)} />
                          <span className={a.typeIc}><Icon size={18} /></span>
                          <span><b>{label}</b><small>{hint}</small></span>
                          <Check size={15} className={a.tick} aria-hidden="true" />
                        </label>
                      ))}
                    </div>
                    {errEl("payMethod")}
                  </div>
                  {(() => {
                    const cur = PAY.find((p) => p.id === payMethod)!;
                    return (
                      <label className="field">
                        <span>{cur.ref} <em className={a.opt}>optional</em></span>
                        <input key={payMethod} className={inputCls("payRef")} name="payRef" placeholder={cur.refHint} autoComplete="off" maxLength={60}
                          inputMode={payMethod === "card" ? "numeric" : undefined} aria-invalid={!!err.payRef} />
                        {err.payRef ? errEl("payRef") : <span className={a.hint}>Saved on the payment record and shown in Fees and the member profile.</span>}
                      </label>
                    );
                  })()}
                </section>

                {/* Summary */}
                <section className={a.summary} aria-live="polite" aria-label="What happens when you save">
                  <span className="label">When you save</span>
                  {nextDue && nextDue < today && (
                    <div className={a.warn} role="alert">
                      The next due date ({fmtDayLong(nextDue)}) has already passed: today is {fmtDayLong(today)} on the demo clock. This member will show as <b>overdue</b> right away. Pick a later joining date, or use &ldquo;Back to today&rdquo; in the top bar.
                    </div>
                  )}
                  <ul>
                    <li><Receipt size={16} /><span>First fee <b>{fmtMoney(feeNum)}</b> recorded as paid by <b>{PAY.find((p) => p.id === payMethod)!.label.toLowerCase()}</b></span></li>
                    <li><MessageCircle size={16} /><span>Welcome message and receipt go out on WhatsApp</span></li>
                    <li><CalendarCheck size={16} /><span>Next fee due <b>{nextDue ? fmtDayLong(nextDue) : "—"}</b></span></li>
                    <li><BellRing size={16} /><span>Reminder on {nextDue ? fmtDay(addDays(nextDue, -3)) : "—"}, 3 days before</span></li>
                  </ul>
                </section>
              </div>

              <footer className={a.foot}>
                <div className={a.total}><small>Paid today · {PAY.find((p) => p.id === payMethod)!.label}</small><b className="num">{fmtMoney(feeNum)}</b></div>
                <button type="button" className="btn btn-s" onClick={close}>Cancel</button>
                <button type="submit" className="btn btn-p" disabled={pending}><Check size={17} />{pending ? "Saving…" : "Save member"}</button>
              </footer>
            </form>
          </aside>
        </>
      )}
    </>
  );
}
