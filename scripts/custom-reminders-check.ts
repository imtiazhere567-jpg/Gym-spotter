/* Custom reminder settings drive the engine.
   Run: npx tsx --conditions=react-server scripts/custom-reminders-check.ts */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { and, eq, like } from "drizzle-orm";
import * as s from "../src/db/schema";
import { seed } from "../src/db/seed";
import { addDays, at, dayOf, timeOf } from "../src/lib/dates";
import { saveSetting } from "../src/lib/settings";
import { runScheduler } from "../src/lib/scheduler";

let fails = 0;
const check = (ok: boolean, label: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) fails++; };

(async () => {
  const db = drizzle(new PGlite(), { schema: s });
  await migrate(db, { migrationsFolder: "src/db/migrations" });
  const D = db as never;
  await seed(D);
  await saveSetting(D, "reminders", { beforeDays: [7, 1], dueDay: true, overdue: true, overdueEvery: 2, sendTime: "10:00", summaryTime: "08:00", graceDays: 1 });
  await saveSetting(D, "pt", { leadMinutes: 30, trainerLeadMinutes: 15, dietFollowUp: false, dietAfterMinutes: 30, mealReminders: false });

  const alex = (await db.query.users.findFirst({ where: eq(s.users.email, "alex@spotter.demo") }))!;
  const kevin = (await db.query.users.findFirst({ where: eq(s.users.email, "kevin.brooks@spotter.demo") }))!;
  // Alex's fee is due Dec 1 → 7 days before = Nov 24 (already past), 1 day before = Nov 30 10:00.
  for (let t = at("2026-11-25", "09:30"); t <= at("2026-12-01", "11:00"); t = new Date(t.getTime() + 30 * 60 * 1000)) await runScheduler(D, t);
  const N = s.notifications;
  const mine = await db.select().from(N).where(eq(N.recipientUserId, alex.id));
  const before1 = mine.filter((n) => n.dedupeKey?.startsWith("fee_1day:"));
  check(before1.length === 1 && dayOf(before1[0].scheduledFor) === "2026-11-30" && timeOf(before1[0].scheduledFor) === "10:00", "1-day reminder on Nov 30 at 10:00 AM");
  check(!mine.some((n) => n.dedupeKey?.startsWith("fee_3day:") && dayOf(n.scheduledFor) === "2026-11-28"), "no 3-day reminder (not chosen)");
  const due = mine.filter((n) => n.type === "fee_due");
  check(due.some((n) => timeOf(n.scheduledFor) === "10:00" && dayOf(n.scheduledFor) === "2026-12-01"), "due-day message at 10:00 AM");
  const pt = mine.filter((n) => n.type === "pt_1h" && n.scheduledFor > at("2026-11-25", "09:30"));
  check(pt.length > 0 && pt.every((n) => timeOf(n.scheduledFor) === "18:30") && pt[0].body.startsWith("Session in 30 minutes"), "session reminder 30 min before (6:30 PM)");
  check(!mine.some((n) => n.type === "diet_post" && n.scheduledFor > at("2026-11-25", "09:30")), "no diet follow-up (switched off)");
  check(!mine.some((n) => n.type === "diet_meal" && n.scheduledFor > at("2026-11-25", "09:30")), "no meal reminders (switched off)");
  // Kevin: due Nov 12, grace 1, every 2 → late days 3, 5, 7… i.e. Nov 15, 17, 19 … in window: Nov 25, 27, 29, Dec 1
  const over = await db.select().from(N).where(and(eq(N.recipientUserId, kevin.id), like(N.dedupeKey, "fee_overdue:%")));
  const newDays = over.map((n) => dayOf(n.scheduledFor)).filter((d) => d > "2026-11-25").sort();
  check(JSON.stringify(newDays) === JSON.stringify(["2026-11-27", "2026-11-29", "2026-12-01"]), `overdue every 2 days after 1 grace day (${newDays.join(", ")})`);
  const owner = (await db.query.users.findFirst({ where: eq(s.users.role, "owner") }))!;
  const sums = await db.select().from(N).where(and(eq(N.recipientUserId, owner.id), like(N.dedupeKey, "owner_summary:%")));
  check(sums.filter((n) => dayOf(n.scheduledFor) > "2026-11-25").every((n) => timeOf(n.scheduledFor) === "08:00"), "owner summary at 8:00 AM");
  void addDays;
  console.log(fails ? `${fails} check(s) failed` : "All custom reminder checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
