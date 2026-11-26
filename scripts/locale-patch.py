"""One-off: editable timezone + currency across the app."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), ".."))

def edit(p, pairs):
    s = open(p, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", p, a[:70])
        s = s.replace(a, b, 1)
    open(p, "w", encoding="utf8").write(s)

# settings: gym_profile gets timezone + currency
edit("src/lib/settings.ts", [
    ('export type GymProfile = { phone: string; email: string };', 'export type GymProfile = { phone: string; email: string; timezone: string; currency: string };'),
    ('import { settings } from "@/db/schema";', 'import { settings } from "@/db/schema";\nimport { CURRENCIES, DEFAULT_LOCALE, TIMEZONES, setLocale } from "./dates";'),
    ('  gym_profile: { phone: "+1 718 555 0100", email: "hello@spotterfitness.demo" },',
     '  gym_profile: { phone: "+1 718 555 0100", email: "hello@spotterfitness.demo", timezone: DEFAULT_LOCALE.tz, currency: DEFAULT_LOCALE.currency },'),
    ('    return { phone: str(o.phone, d.phone, 30), email: str(o.email, d.email, 120) };',
     '    return {\n      phone: str(o.phone, d.phone, 30), email: str(o.email, d.email, 120),\n      timezone: oneOf(o.timezone, TIMEZONES.map((t) => t.value), d.timezone), currency: oneOf(o.currency, CURRENCIES.map((c) => c.value), d.currency),\n    };'),
])
s = open("src/lib/settings.ts", encoding="utf8").read()
s += '''
/** Load the gym's timezone + currency into the date/money helpers (call after the DB is ready, and after saving the profile). */
export async function applyLocale(db: DB): Promise<void> {
  const p = await getSetting(db, "gym_profile");
  setLocale({ tz: p.timezone, currency: p.currency });
}
'''
open("src/lib/settings.ts", "w", encoding="utf8").write(s)

# db: apply locale once ready
edit("src/db/index.ts", [
    ('    await seedIfEmpty(db);\n', '    await seedIfEmpty(db);\n    const { applyLocale } = await import("../lib/settings");\n    await applyLocale(db);\n'),
])

# root layout: hand the locale to the browser before any script runs
edit("src/app/layout.tsx", [
    ('import "./globals.css";', 'import { getLocale } from "@/lib/dates";\nimport "./globals.css";'),
    ('      <body>\n', '      <body>\n        <script dangerouslySetInnerHTML={{ __html: `globalThis.__spotterLocale=${JSON.stringify(getLocale())}` }} />\n'),
])

# reset demo → back to New York / USD
edit("src/app/owner/demo-actions.ts", [
    ('import { fmtClock } from "@/lib/dates";', 'import { DEFAULT_LOCALE, fmtClock, setLocale } from "@/lib/dates";'),
    ('  await resetDemo(db);\n', '  await resetDemo(db);\n  setLocale(DEFAULT_LOCALE);\n'),
])

# settings: save timezone + currency
edit("src/app/owner/settings/actions.ts", [
    ('import { PAY_METHODS, getSetting, saveSetting, type PayMethod } from "@/lib/settings";',
     'import { PAY_METHODS, applyLocale, getSetting, saveSetting, type PayMethod } from "@/lib/settings";\nimport { CURRENCIES, TIMEZONES } from "@/lib/dates";'),
    ('''  const db = await getDb();
  const gym = await db.query.gyms.findFirst();
  if (gym) await db.update(gyms).set({ name, address }).where(eq(gyms.id, gym.id));
  else await db.insert(gyms).values({ name, address, timezone: "America/New_York", currency: "USD" });
  await saveSetting(db, "gym_profile", { phone, email });''', '''  const timezone = txt(f, "timezone");
  const currency = txt(f, "currency");
  if (!TIMEZONES.some((t) => t.value === timezone)) return { error: "Choose a timezone." };
  if (!CURRENCIES.some((c) => c.value === currency)) return { error: "Choose a currency." };
  const db = await getDb();
  const gym = await db.query.gyms.findFirst();
  if (gym) await db.update(gyms).set({ name, address, timezone, currency }).where(eq(gyms.id, gym.id));
  else await db.insert(gyms).values({ name, address, timezone, currency });
  await saveSetting(db, "gym_profile", { phone, email, timezone, currency });
  await applyLocale(db);'''),
])

# profile form: editable timezone + currency
edit("src/app/owner/settings/SettingsForms.tsx", [
    ('import { addDays, fmtTime } from "@/lib/dates";', 'import { CURRENCIES, TIMEZONES, addDays, fmtTime, getLocale } from "@/lib/dates";\nimport { useEffect } from "react";'),
    ('''  const [email, setEmail] = useState(profile.email);
  return (''', '''  const [email, setEmail] = useState(profile.email);
  const [tz, setTz] = useState(profile.timezone);
  const [cur, setCur] = useState(profile.currency);
  // A new timezone/currency must reach every screen and helper: reload once after a successful save.
  useEffect(() => {
    if (state.ok && (getLocale().tz !== tz || getLocale().currency !== cur)) setTimeout(() => window.location.reload(), 700);
  }, [state, tz, cur]);
  const now = new Date();
  const localTime = (zone: string) => new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(now);
  const sample = (c: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(60);
  return ('''),
    ('''      <div className={s.row2}>
        <div className="field"><span className={s.lbl}>Timezone</span>
          <div className={s.ro}><Globe size={16} /><b>America/New_York</b> Eastern<span className={s.lock}><Lock size={12} /></span></div>
        </div>
        <div className="field"><span className={s.lbl}>Currency</span>
          <div className={s.ro}><Banknote size={16} /><b>USD</b> US dollar ($)<span className={s.lock}><Lock size={12} /></span></div>
        </div>
      </div>''', '''      <div className={s.row2}>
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
      </div>'''),
])

# hard-coded "$" in client screens
edit("src/app/owner/members/AddMemberDrawer.tsx", [
    ('                        <span>$</span>', '                        <span>{currencySymbol()}</span>'),
    ('import { addDays, addMonths, fmtDay, fmtDayLong, fmtMoney } from "@/lib/dates";', 'import { addDays, addMonths, currencySymbol, fmtDay, fmtDayLong, fmtMoney } from "@/lib/dates";'),
])
edit("src/app/owner/members/[id]/EditMemberDrawer.tsx", [
    ('hint: `$${p.price}`', 'hint: fmtMoney(p.price)'),
    ('import Select from "@/components/Select";', 'import Select from "@/components/Select";\nimport { fmtMoney } from "@/lib/dates";'),
])
edit("src/app/owner/packages/PackageDrawer.tsx", [
    ('<span>$</span>', '<span>{currencySymbol()}</span>'),
    ('<b className="num">${p.toLocaleString("en-US")}</b><small className="num">${(p / months).toFixed(0)}/mo</small>', '<b className="num">{fmtMoney(p)}</b><small className="num">{fmtMoney(p / months)}/mo</small>'),
    ('import { useToast } from "@/components/Toast";', 'import { useToast } from "@/components/Toast";\nimport { currencySymbol, fmtMoney } from "@/lib/dates";'),
])
edit("src/app/owner/packages/PackagesBoard.tsx", [
    ('const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");', 'const money = (n: number) => fmtMoney(n);'),
    ('import Dropdown from "@/components/Dropdown";', 'import Dropdown from "@/components/Dropdown";\nimport { fmtMoney } from "@/lib/dates";'),
])
print("done")
