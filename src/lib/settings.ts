import "server-only";
import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { settings } from "@/db/schema";
import { CURRENCIES, DEFAULT_LOCALE, TIMEZONES, setLocale } from "./dates";

/* Owner settings stored in the `settings` table (key → jsonb). Every read is normalised against defaults,
   so a missing or partly-written row never breaks a page. Secrets (tokens, API keys) are never stored in full:
   only a "set" flag and the last 4 characters, so nothing secret can be echoed back to the browser. */

export type GymProfile = { phone: string; email: string; timezone: string; currency: string };
export type Reminders = { beforeDays: number[]; dueDay: boolean; overdue: boolean; overdueEvery: number; sendTime: string; summaryTime: string; graceDays: number };
export type PtSettings = { leadMinutes: number; trainerLeadMinutes: number; dietFollowUp: boolean; dietAfterMinutes: number; mealReminders: boolean };
export type PayMethod = "card" | "applePay" | "googlePay" | "cash" | "bank";
export type BankDetails = { accountName: string; bankName: string; accountNumber: string; routingNumber: string; note: string };
export type PaymentSettings = { methods: Record<PayMethod, boolean>; invoicePrefix: string; receiptFooter: string; bank: BankDetails };
export type Branding = { senderName: string; logo: string };

export type SecretInfo = { set: boolean; last4: string };
export type WhatsAppIntegration = {
  connected: boolean; connectedAt: string | null; provider: "meta" | "twilio";
  phoneNumberId: string; waNumber: string; businessAccountId: string; token: SecretInfo; verifyToken: string;
};
export type SmsIntegration = { connected: boolean; connectedAt: string | null; accountSid: string; authToken: SecretInfo; fromNumber: string };
export type EmailIntegration = { connected: boolean; connectedAt: string | null; apiKey: SecretInfo; fromEmail: string };
export type StripeIntegration = { connected: boolean; connectedAt: string | null; publishableKey: string; secretKey: SecretInfo };

export type SettingsMap = {
  gym_profile: GymProfile;
  reminders: Reminders;
  pt: PtSettings;
  payments: PaymentSettings;
  branding: Branding;
  integration_whatsapp: WhatsAppIntegration;
  integration_sms: SmsIntegration;
  integration_email: EmailIntegration;
  integration_stripe: StripeIntegration;
};
export type SettingKey = keyof SettingsMap;

export const PAY_METHODS: PayMethod[] = ["card", "applePay", "googlePay", "cash", "bank"];
export const OVERDUE_EVERY = [2, 3, 5, 7];
export const LEAD_MINUTES = [30, 60, 90, 120];

const NO_SECRET: SecretInfo = { set: false, last4: "" };

export const DEFAULTS: SettingsMap = {
  gym_profile: { phone: "+1 718 555 0100", email: "hello@spotterfitness.demo", timezone: DEFAULT_LOCALE.tz, currency: DEFAULT_LOCALE.currency },
  reminders: { beforeDays: [3], dueDay: true, overdue: true, overdueEvery: 3, sendTime: "09:00", summaryTime: "09:00", graceDays: 0 },
  pt: { leadMinutes: 60, trainerLeadMinutes: 30, dietFollowUp: true, dietAfterMinutes: 30, mealReminders: true },
  payments: { methods: { card: true, applePay: true, googlePay: true, cash: true, bank: false }, invoicePrefix: "INV", receiptFooter: "Thanks for training with us. See you on the floor!", bank: { accountName: "", bankName: "", accountNumber: "", routingNumber: "", note: "" } },
  branding: { senderName: "Spotter Fitness", logo: "" },
  integration_whatsapp: { connected: false, connectedAt: null, provider: "meta", phoneNumberId: "", waNumber: "", businessAccountId: "", token: NO_SECRET, verifyToken: "" },
  integration_sms: { connected: false, connectedAt: null, accountSid: "", authToken: NO_SECRET, fromNumber: "" },
  integration_email: { connected: false, connectedAt: null, apiKey: NO_SECRET, fromEmail: "" },
  integration_stripe: { connected: false, connectedAt: null, publishableKey: "", secretKey: NO_SECRET },
};

// ---------- small sanitisers ----------
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const str = (v: unknown, d: string, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : d);
const oneOf = <T>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const int = (v: unknown, d: number, min: number, max: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
};
const hhmm = (v: unknown, d: string) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
const secret = (v: unknown): SecretInfo => {
  const o = obj(v);
  const last4 = str(o.last4, "", 4);
  return { set: bool(o.set, false) && last4.length > 0, last4 };
};
const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

/** Bring any stored value back to a full, valid shape (unknown fields dropped, bad values replaced by defaults). */
export const normalize: { [K in SettingKey]: (raw: unknown) => SettingsMap[K] } = {
  gym_profile: (raw) => {
    const o = obj(raw), d = DEFAULTS.gym_profile;
    return {
      phone: str(o.phone, d.phone, 30), email: str(o.email, d.email, 120),
      timezone: oneOf(o.timezone, TIMEZONES.map((t) => t.value), d.timezone), currency: oneOf(o.currency, CURRENCIES.map((c) => c.value), d.currency),
    };
  },
  reminders: (raw) => {
    const o = obj(raw), d = DEFAULTS.reminders;
    // Days before the due date: 1–30, unique, biggest first, max 5. Old rows had a single "threeDay" switch.
    const rawDays = Array.isArray(o.beforeDays) ? o.beforeDays : typeof o.threeDay === "boolean" ? (o.threeDay ? [3] : []) : d.beforeDays;
    const beforeDays = [...new Set(rawDays.map((x) => int(x, 0, 0, 30)).filter((x) => x >= 1))].sort((a, b) => b - a).slice(0, 5);
    return {
      beforeDays, dueDay: bool(o.dueDay, d.dueDay), overdue: bool(o.overdue, d.overdue),
      overdueEvery: int(o.overdueEvery, d.overdueEvery, 1, 30), sendTime: hhmm(o.sendTime, d.sendTime),
      summaryTime: hhmm(o.summaryTime, d.summaryTime), graceDays: int(o.graceDays, d.graceDays, 0, 14),
    };
  },
  pt: (raw) => {
    const o = obj(raw), d = DEFAULTS.pt;
    return {
      leadMinutes: int(o.leadMinutes, d.leadMinutes, 5, 720), trainerLeadMinutes: int(o.trainerLeadMinutes, d.trainerLeadMinutes, 5, 240),
      dietFollowUp: bool(o.dietFollowUp, d.dietFollowUp), dietAfterMinutes: int(o.dietAfterMinutes, d.dietAfterMinutes, 0, 240),
      mealReminders: bool(o.mealReminders, d.mealReminders),
    };
  },
  payments: (raw) => {
    const o = obj(raw), d = DEFAULTS.payments, m = obj(o.methods);
    const methods = Object.fromEntries(PAY_METHODS.map((k) => [k, bool(m[k], d.methods[k])])) as Record<PayMethod, boolean>;
    const prefix = str(o.invoicePrefix, d.invoicePrefix, 8).toUpperCase().replace(/[^A-Z0-9-]/g, "");
    const b = obj(o.bank);
    const bank = {
      accountName: str(b.accountName, "", 80), bankName: str(b.bankName, "", 80),
      accountNumber: str(b.accountNumber, "", 20).replace(/[^\d]/g, ""), routingNumber: str(b.routingNumber, "", 12).replace(/[^\d]/g, ""),
      note: str(b.note, "", 160),
    };
    // Bank transfer can only be on when the details are complete.
    if (methods.bank && !(bank.accountName && bank.bankName && bank.accountNumber.length >= 4)) methods.bank = false;
    return { methods, invoicePrefix: prefix || d.invoicePrefix, receiptFooter: str(o.receiptFooter, d.receiptFooter, 200), bank };
  },
  branding: (raw) => {
    const o = obj(raw), d = DEFAULTS.branding;
    const logo = typeof o.logo === "string" && /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(o.logo) && o.logo.length <= 400_000 ? o.logo : "";
    return { senderName: str(o.senderName, d.senderName, 40) || d.senderName, logo };
  },
  integration_whatsapp: (raw) => {
    const o = obj(raw), d = DEFAULTS.integration_whatsapp;
    return {
      connected: bool(o.connected, false), connectedAt: iso(o.connectedAt), provider: oneOf(o.provider, ["meta", "twilio"] as const, d.provider),
      phoneNumberId: str(o.phoneNumberId, "", 40), waNumber: str(o.waNumber, "", 20), businessAccountId: str(o.businessAccountId, "", 40),
      token: secret(o.token), verifyToken: str(o.verifyToken, "", 64),
    };
  },
  integration_sms: (raw) => {
    const o = obj(raw);
    return { connected: bool(o.connected, false), connectedAt: iso(o.connectedAt), accountSid: str(o.accountSid, "", 64), authToken: secret(o.authToken), fromNumber: str(o.fromNumber, "", 20) };
  },
  integration_email: (raw) => {
    const o = obj(raw);
    return { connected: bool(o.connected, false), connectedAt: iso(o.connectedAt), apiKey: secret(o.apiKey), fromEmail: str(o.fromEmail, "", 120) };
  },
  integration_stripe: (raw) => {
    const o = obj(raw);
    return { connected: bool(o.connected, false), connectedAt: iso(o.connectedAt), publishableKey: str(o.publishableKey, "", 200), secretKey: secret(o.secretKey) };
  },
};

/** Read one setting (with defaults filled in). */
export async function getSetting<K extends SettingKey>(db: DB, key: K): Promise<SettingsMap[K]> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, key) });
  return normalize[key](row?.value);
}

/** Read several settings in one query. */
export async function getSettings<K extends SettingKey>(db: DB, keys: K[]): Promise<{ [P in K]: SettingsMap[P] }> {
  const rows = await db.query.settings.findMany();
  const by = new Map(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(keys.map((k) => [k, normalize[k](by.get(k))])) as { [P in K]: SettingsMap[P] };
}

/** Write one setting (normalised first, so only clean values are stored). Returns what was stored. */
export async function saveSetting<K extends SettingKey>(db: DB, key: K, value: SettingsMap[K]): Promise<SettingsMap[K]> {
  const clean = normalize[key](value);
  await db.insert(settings).values({ key, value: clean }).onConflictDoUpdate({ target: settings.key, set: { value: clean } });
  return clean;
}

/** A newly typed secret replaces the old one (only last 4 kept); an empty field keeps whatever was stored. */
export function applySecret(prev: SecretInfo, typed: string | null | undefined): SecretInfo {
  const t = (typed ?? "").trim();
  if (!t) return prev;
  return { set: true, last4: t.slice(-4) };
}

/** "••••••••3f9a" for display. */
export const maskedSecret = (s: SecretInfo) => (s.set ? `••••••••${s.last4}` : "");

/** Server messaging mode (MESSAGING_MODE=live to use real providers). */
export const MESSAGING_MODE: "demo" | "live" = process.env.MESSAGING_MODE === "live" ? "live" : "demo";

/** Load the gym's timezone + currency into the date/money helpers (call after the DB is ready, and after saving the profile). */
export async function applyLocale(db: DB): Promise<void> {
  const p = await getSetting(db, "gym_profile");
  setLocale({ tz: p.timezone, currency: p.currency });
}

/** The gym's uploaded logo (data URL) or "" for the Spotter mark. */
export async function getLogo(db: DB): Promise<string> {
  return (await getSetting(db, "branding")).logo;
}
