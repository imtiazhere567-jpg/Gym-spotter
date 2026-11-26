"""One-off: new Fee reminders + PT & diet forms (custom days and times)."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), ".."))
p = "src/app/owner/settings/SettingsForms.tsx"
s = open(p, encoding="utf8").read()

start = s.index("// ---------- Fee reminders ----------")
end = s.index("// ---------- Payments ----------")
new = r'''// ---------- Fee reminders ----------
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

'''
s = s[:start] + new + s[end:]
open(p, "w", encoding="utf8").write(s)

css = open("src/app/owner/settings/settings.module.css", encoding="utf8").read()
if ".chips" not in css:
    css += """
/* Day / minute pickers */
.dayPick { display: flex; flex-direction: column; gap: 8px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { height: 32px; padding: 0 12px; border-radius: 999px; border: 1.5px solid var(--line); background: var(--card); font-weight: 600; font-size: 12.5px; color: var(--text); }
.chip:hover { border-color: var(--volt-700); }
.chipOn { background: var(--ink-950); border-color: var(--ink-950); color: var(--volt-400); }
.customRow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.customRow :global(.input) { width: 150px; height: 34px; }
"""
    open("src/app/owner/settings/settings.module.css", "w", encoding="utf8").write(css)
print("done")
