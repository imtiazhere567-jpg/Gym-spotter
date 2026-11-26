/* Settings save/load helpers against an in-memory PGlite.
   Run: npx tsx --conditions react-server scripts/settings-check.ts */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { DEFAULTS, applySecret, getSetting, getSettings, maskedSecret, normalize, saveSetting } from "../src/lib/settings";

let failed = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed++;
};
const eqJ = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "src/db/migrations" });
  const D = db as never;

  // Defaults when nothing is stored
  check(eqJ(await getSetting(D, "reminders"), DEFAULTS.reminders), "reminders default when missing");
  check(eqJ(await getSetting(D, "integration_whatsapp"), DEFAULTS.integration_whatsapp), "whatsapp default when missing");
  check((await getSetting(D, "payments")).invoicePrefix === "INV", "invoice prefix defaults to INV");
  check((await getSetting(D, "branding")).senderName === "Spotter Fitness", "sender name defaults to Spotter Fitness");

  // Round trip
  const rem = { beforeDays: [7, 1], dueDay: true, overdue: true, overdueEvery: 5, sendTime: "10:00", summaryTime: "07:30", graceDays: 2 };
  await saveSetting(D, "reminders", rem);
  check(eqJ(await getSetting(D, "reminders"), rem), "reminders save → load round trip");
  await saveSetting(D, "reminders", { ...rem, overdueEvery: 7 });
  check((await getSetting(D, "reminders")).overdueEvery === 7, "second save overwrites (upsert)");

  // Sanitising bad values
  const bad = normalize.reminders({ beforeDays: [3, 3, 0, 45, "7"], overdueEvery: 99, summaryTime: "25:00", graceDays: 99, junk: 1 });
  check(JSON.stringify(bad.beforeDays) === "[30,7,3]" && bad.overdueEvery === 30 && bad.summaryTime === "09:00" && bad.graceDays === 14 && !("junk" in bad), "bad reminder values fall back / clamp");
  check(JSON.stringify(normalize.reminders({ threeDay: true }).beforeDays) === "[3]" && normalize.reminders({ threeDay: false }).beforeDays.length === 0, "old 3-day switch still understood");
  check(normalize.pt({ leadMinutes: 45 }).leadMinutes === 45 && normalize.pt({ leadMinutes: "1" }).leadMinutes === 5 && normalize.pt({}).dietAfterMinutes === 30, "PT custom minutes clamp to 5–720, defaults filled");
  const pay = normalize.payments({ methods: { bank: true, card: false }, invoicePrefix: "sp fit!", bank: { accountName: "Spotter Fitness LLC", bankName: "Chase", accountNumber: "0001-2345-6789" } });
  check(!normalize.payments({ methods: { bank: true } }).methods.bank, "bank transfer stays off without bank details");
  check(pay.bank.accountNumber === "000123456789", "account number keeps digits only");
  check(pay.methods.bank && !pay.methods.card && pay.methods.cash && pay.invoicePrefix === "SPFIT", "payments merge methods + clean prefix");
  check(normalize.payments({ invoicePrefix: "!!!" }).invoicePrefix === "INV", "empty prefix falls back to INV");
  check(eqJ(normalize.gym_profile(null), DEFAULTS.gym_profile) && eqJ(normalize.branding([1, 2]), DEFAULTS.branding), "null / array values give defaults");

  // Secrets: only last 4 + set flag are ever stored
  const tok = "EAAGsuperSecretToken1234abcd";
  const info = applySecret({ set: false, last4: "" }, tok);
  check(info.set && info.last4 === "abcd", "applySecret keeps only last 4");
  check(eqJ(applySecret(info, "   "), info), "blank secret keeps the stored one");
  check(maskedSecret(info) === "••••••••abcd" && maskedSecret({ set: false, last4: "" }) === "", "masked display");
  await saveSetting(D, "integration_whatsapp", { ...DEFAULTS.integration_whatsapp, connected: true, connectedAt: new Date().toISOString(), waNumber: "+17185550100", phoneNumberId: "109876543210987", businessAccountId: "102938475610293", token: info, verifyToken: "spotter_abc123abc123abc123" });
  const raw = await db.query.settings.findFirst({ where: eq(schema.settings.key, "integration_whatsapp") });
  check(!JSON.stringify(raw?.value).includes("superSecret"), "full token never reaches the database");
  const wa = await getSetting(D, "integration_whatsapp");
  check(wa.connected && wa.token.set && wa.token.last4 === "abcd" && wa.waNumber === "+17185550100", "whatsapp connected state loads back");
  // A crafted value with a full token is cut to 4 chars on save
  await saveSetting(D, "integration_sms", { ...DEFAULTS.integration_sms, authToken: { set: true, last4: "FULLSECRETVALUE" } });
  check((await getSetting(D, "integration_sms")).authToken.last4 === "FULL", "secret last4 is capped at 4 chars on save");
  check(normalize.integration_email({ apiKey: { set: true, last4: "" } }).apiKey.set === false, "set flag without last4 is not trusted");

  // getSettings (bulk)
  const all = await getSettings(D, ["reminders", "pt", "integration_whatsapp"]);
  check(all.reminders.overdueEvery === 7 && all.pt.leadMinutes === 60 && all.integration_whatsapp.connected, "getSettings reads several keys");

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll settings checks passed");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
