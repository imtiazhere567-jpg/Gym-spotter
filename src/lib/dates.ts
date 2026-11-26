/* Date + money helpers. The gym's timezone and currency come from Settings (gym profile).
   - Server: set once from the database (setLocale) and kept in globalThis.
   - Browser: the root layout writes globalThis.__spotterLocale before any script runs.
   Calendar days are 'YYYY-MM-DD' strings; moments are JS Dates. Daylight saving is handled by Intl. */

export type Locale = { tz: string; currency: string };
export const DEFAULT_LOCALE: Locale = { tz: "America/New_York", currency: "USD" };

/** Timezones and currencies the owner can pick in Settings. */
export const TIMEZONES: { value: string; label: string }[] = [
  { value: "America/New_York", label: "New York (Eastern)" },
  { value: "America/Chicago", label: "Chicago (Central)" },
  { value: "America/Denver", label: "Denver (Mountain)" },
  { value: "America/Los_Angeles", label: "Los Angeles (Pacific)" },
  { value: "America/Toronto", label: "Toronto" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Paris", label: "Paris / Berlin" },
  { value: "Asia/Dubai", label: "Dubai" },
  { value: "Asia/Singapore", label: "Singapore" },
  { value: "Australia/Sydney", label: "Sydney" },
];
export const CURRENCIES: { value: string; label: string }[] = [
  { value: "USD", label: "US dollar" }, { value: "CAD", label: "Canadian dollar" }, { value: "GBP", label: "British pound" },
  { value: "EUR", label: "Euro" }, { value: "AED", label: "UAE dirham" }, { value: "SGD", label: "Singapore dollar" }, { value: "AUD", label: "Australian dollar" },
];

const g = globalThis as unknown as { __spotterLocale?: Locale };
export function getLocale(): Locale {
  return g.__spotterLocale ?? DEFAULT_LOCALE;
}
export function setLocale(l: Partial<Locale>): void {
  const cur = getLocale();
  const tz = l.tz && TIMEZONES.some((t) => t.value === l.tz) ? l.tz : cur.tz;
  const currency = l.currency && CURRENCIES.some((c) => c.value === l.currency) ? l.currency : cur.currency;
  g.__spotterLocale = { tz, currency };
}

/** Default demo "now": Wednesday Nov 25, 2026, 9:00 AM New York. */
export const DEMO_START_ISO = "2026-11-25T09:00:00-05:00";

// ---------- timezone maths ----------
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function partsIn(tz: string, d: Date) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    fmtCache.set(tz, f);
  }
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(d)) if (p.type !== "literal") o[p.type] = Number(p.value);
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}
/** Milliseconds the zone is ahead of UTC at that moment (negative for the Americas). */
function offsetMs(tz: string, d: Date): number {
  const p = partsIn(tz, d);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(d.getTime() / 1000) * 1000;
}

/** Calendar day in the gym's timezone for a moment. */
export function dayOf(d: Date): string {
  const p = partsIn(getLocale().tz, d);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** "HH:mm" in the gym's timezone for a moment. */
export function timeOf(d: Date): string {
  const p = partsIn(getLocale().tz, d);
  return `${String(p.hour % 24).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/** The moment for a gym-local calendar day + "HH:mm" (handles daylight saving). */
export function at(day: string, hhmm = "00:00"): Date {
  const tz = getLocale().tz;
  const naive = Date.parse(`${day}T${hhmm}:00Z`);
  let t = naive - offsetMs(tz, new Date(naive));
  const again = naive - offsetMs(tz, new Date(t));
  if (again !== t) t = again;
  return new Date(t);
}

function parts(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return { y, m, d };
}
function fmt(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function addDays(day: string, n: number): string {
  const { y, m, d } = parts(day);
  return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10);
}

/** Add calendar months, clamping to the month's last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(day: string, n: number): string {
  const { y, m, d } = parts(day);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return fmt(ny, nm, Math.min(d, last));
}

/** Whole days from a to b (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(day: string): number {
  return new Date(day + "T00:00:00Z").getUTCDay();
}

/** Monday of the week containing day. */
export function mondayOf(day: string): string {
  const wd = weekday(day);
  return addDays(day, wd === 0 ? -6 : 1 - wd);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAY_NAMES = DAYS;

/** "Dec 1" */
export function fmtDay(day: string): string {
  const { m, d } = parts(day);
  return `${MONTHS[m - 1]} ${d}`;
}
/** "Dec 1, 2026" */
export function fmtDayLong(day: string): string {
  const { y, m, d } = parts(day);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
/** "Wed, Nov 25" */
export function fmtDayWeek(day: string): string {
  return `${DAYS[weekday(day)]}, ${fmtDay(day)}`;
}
export function monthName(m: number): string {
  return MONTHS[m - 1];
}
/** "7:00 PM" from "19:00" */
export function fmtTime(hhmm: string): string {
  const [h, mi] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(mi).padStart(2, "0")} ${suffix}`;
}

// ---------- money ----------
const moneyCache = new Map<string, Intl.NumberFormat>();
/** "$60", "£45", "€60", "AED 250" in the gym's currency (whole units). */
export function fmtMoney(n: number): string {
  const cur = getLocale().currency;
  let f = moneyCache.get(cur);
  if (!f) {
    f = new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: 0, minimumFractionDigits: 0 });
    moneyCache.set(cur, f);
  }
  return f.format(Math.round(n)).replace(/^([A-Z]{3})\s?/, "$1 ");
}
/** "$", "£", "€", "AED" for input prefixes. */
export function currencySymbol(): string {
  return fmtMoney(0).replace(/[\d\s.,]/g, "") || getLocale().currency;
}
/** Short name of the gym's timezone at a moment, e.g. "EST" / "EDT" / "GMT". */
export function tzAbbr(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: getLocale().tz, timeZoneName: "short" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? "";
}

/** "Wed, Nov 25, 2026 · 9:00 AM" */
export function fmtClock(d: Date): string {
  const day = dayOf(d);
  return `${DAYS[weekday(day)]}, ${fmtDayLong(day)} · ${fmtTime(timeOf(d))}`;
}
