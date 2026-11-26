"use client";
import { useState, useTransition } from "react";
import {
  AlarmClock, Banknote, Building2, CalendarX2, Clock, CreditCard, Dumbbell, FileText, Globe,
  Landmark, MessageCircle, Palette, ReceiptText, RotateCcw, Salad, Smartphone, SmartphoneNfc, Utensils, Wallet, Database, Bell,
} from "lucide-react";
import Select from "@/components/Select";
import TimePicker from "@/components/TimePicker";
import { useConfirm } from "@/components/Confirm";
import { useToast } from "@/components/Toast";
import { GymLogo, LogoMark, Wordmark } from "@/components/Logo";
import { msg } from "@/lib/messages";
import { CURRENCIES, TIMEZONES, addDays, fmtTime, getLocale } from "@/lib/dates";
import { useEffect } from "react";
import { resetDemoData } from "../demo-actions";
import { saveBrandingAction, savePaymentsAction, saveProfileAction, savePtAction, saveRemindersAction } from "./actions";
import { Section, Stepper, Switch, useSave } from "./Controls";
import s from "./settings.module.css";

// Types mirror src/lib/settings.ts (imported as types only so no server code reaches the browser).
import type { Branding, GymProfile, PaymentSettings, PayMethod, PtSettings, Reminders } from "@/lib/settings";


// ---------- Gym profile ----------
export function ProfileForm({ name: n0, address: a0, profile }: { name: string; address: string; profile: GymProfile }) {
  const { state, formAction, pending } = useSave(saveProfileAction);
  const [name, setName] = useState(n0);
  const [address, setAddress] = useState(a0);
  const [phone, setPhone] = useState(profile.phone);
  const [email, setEmail] = useState(profile.email);
  const [tz, setTz] = useState(profile.timezone);
  const [cur, setCur] = useState(profile.currency);
  // A new timezone/currency must reach every screen and helper: reload once after a successful save.
  useEffect(() => {
    if (state.ok && (getLocale().tz !== tz || getLocale().currency !== cur)) setTimeout(() => window.location.reload(), 700);
  }, [state, tz, cur]);
  const now = new Date();
  const localTime = (zone: string) => new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(now);
  const sample = (c: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(60);
  return (
    <Section action={formAction} pending={pending} error={state.error} icon={<Building2 size={22} />} title="Gym profile"
      desc="How your gym appears on invoices, receipts and WhatsApp messages." footNote="The gym name also shows in the sidebar.">
      <div className={s.row2}>
        <label className="field"><span>Gym name</span>
          <input name="name" className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field"><span>Address</span>
          <input name="address" className="input" required maxLength={160} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Atlantic Ave, Brooklyn, NY" />
        </label>
        <label className="field"><span>Front desk phone</span>
          <input name="phone" type="tel" className="input" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 718 555 0100" />
        </label>
        <label className="field"><span>Contact email</span>
          <input name="email" type="email" className="input" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="hello@yourgym.com" />
        </label>
      </div>
      <div className={s.row2}>
        <div className="field"><span className={s.lbl}>Timezone</span>
          <Select name="timezone" label="Timezone" value={tz} onChange={setTz} searchable
            options={TIMEZONES.map((t) => ({ value: t.value, label: t.label, hint: `${t.value} · now ${localTime(t.value)}`, icon: <Globe size={16} /> }))} />
          <span className={s.hint}>All reminders, sessions and the demo clock follow this timezone (daylight saving included).</span>
        </div>
        <div className="field"><span className={s.lbl}>Currency</span>
          <Select name="currency" label="Currency" value={cur} onChange={setCur}
            options={CURRENCIES.map((c) => ({ value: c.value, label: `${c.value} · ${c.label}`, hint: `e.g. ${sample(c.value)}`, icon: <Banknote size={16} /> }))} />
          <span className={s.hint}>Prices aren&apos;t converted: the numbers stay the same, only the currency sign changes.</span>
        </div>
      </div>
    </Section>
  );
}

// ---------- Fee reminders ----------
const DAY_CHOICES = [1, 2, 3, 5, 7, 10, 14];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Pick any number of days (1–30) from quick chips or type your own. */
function DayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const [custom, setCustom] = useState("");
  const toggle = (n: number) => onChange(value.includes(n) ? value.filter((x) => x !== n) : [...value, n].sort((a, b) => b - a).slice(0, 5));
  const extra = value.filter((n) => !DAY_CHOICES.includes(n));
  const add = () => {
    const n = Math.round(Number(custom));
    if (n >= 1 && n <= 30 && !value.includes(n)) onChange([...value, n].sort((a, b) => b - a).slice(0, 5));
    setCustom("");
  };
  return (
    <div className={s.dayPick}>
      <input type="hidden" name="beforeDays" value={value.join(",")} />
      <div className={s.chips} role="group" aria-label="Days before the due date">
        {[...DAY_CHOICES, ...extra].sort((a, b) => a - b).map((n) => (
          <button key={n} type="button" className={`${s.chip} ${value.includes(n) ? s.chipOn : ""}`} aria-pressed={value.includes(n)} onClick={() => toggle(n)}>
            {n} day{n === 1 ? "" : "s"}
          </button>
        ))}
      </div>
      <div className={s.customRow}>
        <input className="input num" inputMode="numeric" placeholder="Other: 1–30" value={custom} aria-label="Custom number of days"
          onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 2))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <button type="button" className="btn btn-s btn-sm" onClick={add} disabled={!custom}>Add day</button>
        <span className={s.hint}>{value.length ? `Sends ${value.map((n) => plural(n, "day")).join(", ")} before.` : "No reminders before the due date."} Up to 5.</span>
      </div>
    </div>
  );
}

export function RemindersForm({ value, today, sender }: { value: Reminders; today: string; sender: string }) {
  const { state, formAction, pending } = useSave(saveRemindersAction);
  const [r, setR] = useState(value);
  const set = <K extends keyof Reminders>(k: K, v: Reminders[K]) => setR((x) => ({ ...x, [k]: v }));
  const due = addDays(today, 3);
  const overdueFrom = addDays(today, -(r.graceDays + r.overdueEvery));
  return (
    <Section action={formAction} pending={pending} error={state.error} icon={<Bell size={22} />} title="Fee reminders"
      desc="Choose exactly when members get WhatsApp messages about their fee." footNote="The reminder engine uses these settings right away.">
      <div className={s.remGrid}>
        <div className={s.group}>
          <span className={s.groupT}>Before the due date</span>
          <DayPicker value={r.beforeDays} onChange={(v) => set("beforeDays", v)} />
          <div className="field"><span className={s.lbl}>Send fee messages at</span>
            <TimePicker name="sendTime" label="Fee message time" value={r.sendTime} onChange={(v) => set("sendTime", v)} from={6} to={21} step={30} />
          </div>

          <span className={s.groupT} style={{ marginTop: 6 }}>On and after the due date</span>
          <Switch name="dueDay" checked={r.dueDay} onChange={(v) => set("dueDay", v)} icon={<ReceiptText size={18} />}
            title="Due-day invoice link" desc="On the due day, send the invoice with a pay link." />
          <Switch name="overdue" checked={r.overdue} onChange={(v) => set("overdue", v)} icon={<CalendarX2 size={18} />}
            title="Overdue reminders" desc="Keep nudging until the fee is paid." />
          <div className={s.row2}>
            <div className="field"><span className={s.lbl}>Repeat overdue reminder every</span>
              <Stepper name="overdueEvery" label="Overdue repeat" value={r.overdueEvery} onChange={(v) => set("overdueEvery", v)} min={1} max={30} unit={(n) => plural(n, "day")} />
            </div>
            <div className="field"><span className={s.lbl}>Grace period after the due date</span>
              <Stepper name="graceDays" label="Grace period" value={r.graceDays} onChange={(v) => set("graceDays", v)} min={0} max={14}
                unit={(n) => (n === 0 ? "None" : plural(n, "day"))} />
            </div>
          </div>

          <span className={s.groupT} style={{ marginTop: 6 }}>Your messages</span>
          <div className="field"><span className={s.lbl}>Owner daily summary at</span>
            <TimePicker name="summaryTime" label="Owner daily summary time" value={r.summaryTime} onChange={(v) => set("summaryTime", v)} from={5} to={12} step={30} />
            <span className={s.hint}>One WhatsApp every morning: fees due, overdue and today&apos;s PT sessions.</span>
          </div>
        </div>

        <aside className={s.preview} aria-label="WhatsApp preview">
          <div className={s.pvHead}>
            <span className={s.pvAv}><LogoMark size={22} /></span>
            <div style={{ flex: 1, minWidth: 0 }}><b>{sender}</b><small>Live preview · sample member</small></div>
            <span className={s.pvTag}><MessageCircle size={12} />WhatsApp</span>
          </div>
          {r.beforeDays.length === 0 && <div className={`${s.bubble} ${s.bubbleOff}`}>No reminders before the due date.<time>Turned off</time></div>}
          {r.beforeDays.map((n) => (
            <div key={n} className={s.bubble}>
              {msg.fee3day("Alex Turner", "Monthly", 60, due, n)}
              <time>{plural(n, "day")} before · {fmtTime(r.sendTime)}</time>
            </div>
          ))}
          <div className={`${s.bubble} ${r.dueDay ? "" : s.bubbleOff}`}>
            {msg.feeDue("Alex Turner", 60)}
            <span className={s.bubbleLink}><FileText size={14} />Invoice · View and pay</span>
            <time>Due day · {fmtTime(r.sendTime)}</time>
          </div>
          <div className={`${s.bubble} ${r.overdue ? "" : s.bubbleOff}`}>
            {msg.feeOverdue("Alex Turner", 60, overdueFrom)}
            <time>{r.graceDays ? `${plural(r.graceDays, "grace day")}, then ` : ""}every {plural(r.overdueEvery, "day")} · {fmtTime(r.sendTime)}</time>
          </div>
          <div className={s.bubble}>
            {msg.ownerSummary(4, 240, 3, 180, 6)}
            <time>To you · {fmtTime(r.summaryTime)}</time>
          </div>
        </aside>
      </div>
    </Section>
  );
}

// ---------- PT & diet ----------
const LEAD_CHOICES = [15, 30, 60, 90, 120];
const mins = (n: number) => (n % 60 === 0 ? plural(n / 60, "hour") : n > 60 ? `${Math.floor(n / 60)} h ${n % 60} min` : `${n} min`);

/** Preset chips + a custom minutes field. */
function MinutesPicker({ name, value, onChange, choices, min, max, label }: { name: string; value: number; onChange: (v: number) => void; choices: number[]; min: number; max: number; label: string }) {
  const [custom, setCustom] = useState(choices.includes(value) ? "" : String(value));
  return (
    <div className={s.dayPick}>
      <input type="hidden" name={name} value={value} />
      <div className={s.chips} role="radiogroup" aria-label={label}>
        {choices.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} className={`${s.chip} ${value === n ? s.chipOn : ""}`} onClick={() => { onChange(n); setCustom(""); }}>{mins(n)}</button>
        ))}
      </div>
      <div className={s.customRow}>
        <input className="input num" inputMode="numeric" placeholder={`Custom: ${min}–${max} min`} value={custom} aria-label={`${label}, custom minutes`}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 3); setCustom(v); const n = Number(v); if (n >= min && n <= max) onChange(n); }} />
        <span className={s.hint}>Now: <b>{mins(value)}</b></span>
      </div>
    </div>
  );
}

export function PtForm({ value }: { value: PtSettings }) {
  const { state, formAction, pending } = useSave(savePtAction);
  const [p, setP] = useState(value);
  return (
    <Section action={formAction} pending={pending} error={state.error} icon={<Dumbbell size={22} />} title="PT & diet"
      desc="When PT members and trainers get session and diet messages." footNote="The reminder engine uses these settings right away.">
      <div className={s.group}>
        <span className={s.groupT}>Member session reminder · before each session</span>
        <MinutesPicker name="leadMinutes" label="Member session reminder" value={p.leadMinutes} onChange={(v) => setP({ ...p, leadMinutes: v })} choices={LEAD_CHOICES} min={5} max={720} />
      </div>
      <div className={s.group}>
        <span className={s.groupT}>Trainer reminder · before each session</span>
        <MinutesPicker name="trainerLeadMinutes" label="Trainer reminder" value={p.trainerLeadMinutes} onChange={(v) => setP({ ...p, trainerLeadMinutes: v })} choices={[10, 15, 30, 45, 60]} min={5} max={240} />
      </div>
      <div className={s.group}>
        <Switch name="dietFollowUp" checked={p.dietFollowUp} onChange={(v) => setP({ ...p, dietFollowUp: v })} icon={<Salad size={18} />}
          title="Diet follow-up after session" desc="Send the trainer's post-workout note (e.g. protein shake)." />
        {p.dietFollowUp && (
          <div className="field" style={{ paddingLeft: 4 }}><span className={s.lbl}>Send it this long after the session ends</span>
            <MinutesPicker name="dietAfterMinutes" label="Diet follow-up delay" value={p.dietAfterMinutes} onChange={(v) => setP({ ...p, dietAfterMinutes: v })} choices={[0, 15, 30, 60]} min={0} max={240} />
          </div>
        )}
        {!p.dietFollowUp && <input type="hidden" name="dietAfterMinutes" value={p.dietAfterMinutes} />}
        <Switch name="mealReminders" checked={p.mealReminders} onChange={(v) => setP({ ...p, mealReminders: v })} icon={<Utensils size={18} />}
          title="Meal reminders" desc="Remind PT members at each meal time in their diet plan." />
      </div>
    </Section>
  );
}

// ---------- Payments ----------
const METHODS: { key: PayMethod; title: string; desc: string; icon: React.ReactNode }[] = [
  { key: "card", title: "Card", desc: "Visa, Mastercard, Amex online", icon: <CreditCard size={18} /> },
  { key: "applePay", title: "Apple Pay", desc: "One tap on iPhone", icon: <Smartphone size={18} /> },
  { key: "googlePay", title: "Google Pay", desc: "One tap on Android", icon: <SmartphoneNfc size={18} /> },
  { key: "cash", title: "Cash at desk", desc: "Marked paid by staff", icon: <Wallet size={18} /> },
  { key: "bank", title: "Bank transfer", desc: "ACH / Zelle, checked by staff", icon: <Landmark size={18} /> },
];

function BankDialog({ value, onSave, onCancel }: { value: PaymentSettings["bank"]; onSave: (b: PaymentSettings["bank"]) => void; onCancel: () => void }) {
  const [b, setB] = useState(value);
  const [err, setErr] = useState("");
  const set = (k: keyof PaymentSettings["bank"], v: string) => setB((x) => ({ ...x, [k]: v }));
  const save = () => {
    const acct = b.accountNumber.replace(/\D/g, ""), rout = b.routingNumber.replace(/\D/g, "");
    if (b.accountName.trim().length < 2 || b.bankName.trim().length < 2) return setErr("Add the account name and bank name.");
    if (acct.length < 4 || acct.length > 17) return setErr("The account number should be 4–17 digits.");
    if (rout && rout.length !== 9) return setErr("The routing number has 9 digits.");
    onSave({ ...b, accountNumber: acct, routingNumber: rout });
  };
  return (
    <>
      <div className="scrim cf-scrim" onClick={onCancel} />
      <div className="cf" role="dialog" aria-modal="true" aria-labelledby="bank-title" style={{ width: "min(480px, calc(100vw - 32px))" }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(); } if (e.key === "Escape") onCancel(); }}>
        <span className="cf-ic cf-danger"><Landmark size={22} /></span>
        <h2 id="bank-title">Bank details for transfers</h2>
        <p>Members see these on their invoice when they choose bank transfer. Staff confirm the payment once it arrives.</p>
        {err && <div className={s.err} role="alert">{err}</div>}
        <div className={s.row2}>
          <label className="field"><span>Account name</span><input className="input" value={b.accountName} onChange={(e) => set("accountName", e.target.value)} placeholder="Spotter Fitness LLC" autoFocus /></label>
          <label className="field"><span>Bank name</span><input className="input" value={b.bankName} onChange={(e) => set("bankName", e.target.value)} placeholder="Chase Bank" /></label>
          <label className="field"><span>Account number</span><input className="input num" inputMode="numeric" value={b.accountNumber} onChange={(e) => set("accountNumber", e.target.value)} placeholder="000123456789" /></label>
          <label className="field"><span>Routing number <em className={s.opt}>optional</em></span><input className="input num" inputMode="numeric" value={b.routingNumber} onChange={(e) => set("routingNumber", e.target.value)} placeholder="021000021" /></label>
        </div>
        <label className="field"><span>Note for members <em className={s.opt}>optional</em></span><input className="input" value={b.note} onChange={(e) => set("note", e.target.value)} placeholder="Use your invoice number as the reference." /></label>
        <div className="cf-actions">
          <button type="button" className="btn btn-s" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn-ink cf-go" onClick={save}>Save bank details</button>
        </div>
      </div>
    </>
  );
}

export function PaymentsForm({ value }: { value: PaymentSettings }) {
  const { state, formAction, pending } = useSave(savePaymentsAction);
  const [p, setP] = useState(value);
  const [bankOpen, setBankOpen] = useState(false);
  const bankReady = !!(p.bank.accountName && p.bank.bankName && p.bank.accountNumber);
  return (
    <Section action={formAction} pending={pending} error={state.error} icon={<CreditCard size={22} />} title="Payments"
      desc="How members can pay, and what their invoices and receipts look like.">
      <div className={s.group}>
        <span className={s.groupT}>Accepted methods</span>
        <div className={s.methods}>
          {METHODS.map((m) => (
            <Switch key={m.key} name={`m_${m.key}`} checked={p.methods[m.key]}
              onChange={(v) => { if (m.key === "bank" && v && !bankReady) { setBankOpen(true); return; } setP({ ...p, methods: { ...p.methods, [m.key]: v } }); }}
              icon={m.icon} title={m.title} desc={m.desc} />
          ))}
        </div>
        {(["accountName", "bankName", "accountNumber", "routingNumber", "note"] as const).map((k) => <input key={k} type="hidden" name={`bank_${k}`} value={p.bank[k]} />)}
        {p.methods.bank && bankReady && (
          <div className={s.bankCard}>
            <span className={s.swIc}><Landmark size={18} /></span>
            <div><b>{p.bank.bankName} · {p.bank.accountName}</b><small className="num">Account ••••{p.bank.accountNumber.slice(-4)}{p.bank.routingNumber ? ` · Routing ${p.bank.routingNumber}` : ""}</small></div>
            <button type="button" className="btn btn-s btn-sm" onClick={() => setBankOpen(true)}>Edit details</button>
          </div>
        )}
        {bankOpen && (
          <BankDialog value={p.bank} onCancel={() => setBankOpen(false)}
            onSave={(bank) => { setP({ ...p, bank, methods: { ...p.methods, bank: true } }); setBankOpen(false); }} />
        )}
      </div>
      <div className={s.row2}>
        <label className="field"><span>Invoice prefix</span>
          <input name="invoicePrefix" className="input num" required maxLength={8} value={p.invoicePrefix}
            onChange={(e) => setP({ ...p, invoicePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") })} />
          <span className={s.hint}>Invoices look like <b className="num">{p.invoicePrefix || "INV"}-1042</b>.</span>
        </label>
        <label className="field"><span>Receipt footer note</span>
          <input name="receiptFooter" className="input" maxLength={200} value={p.receiptFooter} onChange={(e) => setP({ ...p, receiptFooter: e.target.value })} placeholder="Thanks for training with us!" />
          <span className={s.hint}>Printed at the bottom of every receipt.</span>
        </label>
      </div>
    </Section>
  );
}

// ---------- Branding ----------
/** Read an image file, shrink it to fit 256×256 (SVG kept as is) and return a data URL. */
async function toLogoDataUrl(file: File): Promise<string> {
  const raw = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
  if (file.type === "image/svg+xml") return raw;
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = raw; });
  const scale = Math.min(1, 256 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

export function BrandingForm({ value }: { value: Branding }) {
  const { state, formAction, pending } = useSave(saveBrandingAction);
  const [sender, setSender] = useState(value.senderName);
  const [logo, setLogo] = useState(value.logo);
  const [logoErr, setLogoErr] = useState("");
  const pick = async (file?: File | null) => {
    setLogoErr("");
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return setLogoErr("Use a PNG, JPG, WebP or SVG image.");
    if (file.size > 5_000_000) return setLogoErr("That image is over 5 MB. Try a smaller one.");
    try {
      const url = await toLogoDataUrl(file);
      if (url.length > 400_000) return setLogoErr("That logo is still too big after resizing. Try a simpler image.");
      setLogo(url);
    } catch { setLogoErr("Couldn't read that image. Try another file."); }
  };
  return (
    <Section action={formAction} pending={pending} error={state.error} icon={<Palette size={22} />} title="Branding"
      desc="Your look in the apps, and the name members see on WhatsApp.">
      <div className={s.group}>
        <span className={s.groupT}>Brand colors</span>
        <div className={s.swatches}>
          <div className={s.swatch}><i style={{ background: "#C5F82A" }} /><span><b>Volt · accent</b><small>#C5F82A</small></span></div>
          <div className={s.swatch}><i style={{ background: "#0E1116" }} /><span><b>Ink · base</b><small>#0E1116</small></span></div>
          <div className={s.swatch}><i style={{ background: "#4D7C0F" }} /><span><b>Volt 700 · text</b><small>#4D7C0F</small></span></div>
        </div>
        <span className={s.hint}>Colors come from the Spotter brand and can&apos;t be changed in this version.</span>
      </div>
      <div className={s.group}>
        <span className={s.groupT}>Logo</span>
        <input type="hidden" name="logo" value={logo} />
        <div className={s.logoBox}>
          <div className={s.logoDark}>{logo ? <GymLogo logo={logo} size={40} /> : <><LogoMark size={36} /><Wordmark /></>}</div>
          <div className={s.logoLight}>{logo ? <GymLogo logo={logo} size={40} /> : <><LogoMark size={36} /><Wordmark dark={false} /></>}</div>
        </div>
        <label className={s.drop} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files?.[0]); }}>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => void pick(e.target.files?.[0])} />
          <span className={s.swIc}><Palette size={18} /></span>
          <span><b>{logo ? "Change logo" : "Upload your logo"}</b><small>PNG, JPG, WebP or SVG · square works best · resized to 256 px</small></span>
        </label>
        {logoErr && <span className="error">{logoErr}</span>}
        {logo && <button type="button" className="btn btn-s btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setLogo("")}>Remove logo · use the Spotter mark</button>}
        <span className={s.hint}>Shows in the sidebar, login page, invoices, receipts and the mobile simulator. Remember to save.</span>
      </div>
      <div className={s.row2}>
        <label className="field"><span>WhatsApp sender name</span>
          <input name="senderName" className="input" required maxLength={40} value={sender} onChange={(e) => setSender(e.target.value)} />
          <span className={s.hint}>Shown as the chat name on members&apos; phones.</span>
        </label>
      </div>
    </Section>
  );
}

// ---------- Demo & data ----------
export function DemoSection({ demoMode, clock, messaging }: { demoMode: boolean; clock: string; messaging: "demo" | "live" }) {
  const confirm = useConfirm();
  const toast = useToast();
  const [pending, start] = useTransition();
  const reset = async () => {
    const ok = await confirm({
      title: "Reset all demo data?",
      message: "Every member, payment, session and message goes back to the starting demo (Wed 25 Nov 2026, 9:00 AM). Your settings and connected apps are cleared too.",
      confirmLabel: "Reset demo data", danger: true,
    });
    if (!ok) return;
    start(async () => toast((await resetDemoData()).message));
  };
  return (
    <Section icon={<Database size={22} />} title="Demo & data" desc="This is a demo gym. Try anything, then start fresh.">
      <div className={s.status}>
        <div className={s.stat}><span className="label">Demo mode</span><strong>{demoMode ? "On" : "Off"}</strong>
          <span className={`badge ${demoMode ? "b-volt" : "b-muted"}`} style={{ alignSelf: "flex-start" }}>{demoMode ? "Demo clock + simulator" : "Real time"}</span></div>
        <div className={s.stat}><span className="label">Demo clock</span><strong className="num"><Clock size={15} style={{ verticalAlign: -2, marginRight: 6 }} />{clock}</strong>
          <span className={s.hint}>Move it from the bar at the top.</span></div>
        <div className={s.stat}><span className="label">Messaging</span><strong>{messaging === "live" ? "Live" : "Demo"}</strong>
          <span className={s.hint}>{messaging === "live" ? "Messages go to real phones." : "Messages stay in the Simulator."}</span></div>
      </div>
      <div className={s.danger}>
        <span className={s.swIc} style={{ background: "var(--danger-bg)", color: "var(--danger)" }} aria-hidden="true"><AlarmClock size={18} /></span>
        <div><b>Reset demo data</b><small>Wipe everything and reload the Brooklyn demo gym. Can&apos;t be undone.</small></div>
        <button type="button" className="btn btn-ink" onClick={reset} disabled={pending}><RotateCcw size={16} />{pending ? "Resetting…" : "Reset demo data"}</button>
      </div>
    </Section>
  );
}

