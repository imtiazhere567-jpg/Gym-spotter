/* Reminder engine check against an in-memory PGlite.
   Run: npx tsx --conditions react-server scripts/engine-check.ts */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { and, eq, like, sql } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";
import { runScheduler } from "../src/lib/scheduler";
import { at, dayOf, timeOf } from "../src/lib/dates";

let failed = 0;
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed++;
};

(async () => {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "src/db/migrations" });
  await seed(db as never);
  const D = db as never;
  const N = schema.notifications;

  const user = async (email: string) => (await db.query.users.findFirst({ where: eq(schema.users.email, email) }))!;
  const ali = await user("alex@spotter.demo");
  const kamran = await user("kevin.brooks@spotter.demo");
  const msgs = (userId: number, type: string) =>
    db.select().from(N).where(and(eq(N.recipientUserId, userId), eq(N.type, type)));

  const before = (await db.select({ n: sql<number>`count(*)::int` }).from(N))[0].n;
  const t0 = Date.now();
  let r = await runScheduler(D, at("2026-11-25", "09:00"));
  console.log(`25 Nov 09:00 → queued ${r.queued}, sent ${r.sent} (seed had ${before}) in ${Date.now() - t0} ms`);
  r = await runScheduler(D, at("2026-11-25", "09:00"));
  check(r.queued === 0 && r.sent === 0, `second run at the same time adds nothing (queued ${r.queued}, sent ${r.sent})`);

  // Step the clock in 30-minute ticks to 28 Nov 09:00, like the demo bar / a 30-min cron.
  let total = 0;
  for (let t = at("2026-11-25", "09:30"); t <= at("2026-11-28", "09:00"); t = new Date(t.getTime() + 30 * 60 * 1000)) {
    const x = await runScheduler(D, t);
    total += x.queued;
  }
  console.log(`25 Nov 09:30 → 28 Nov 09:00: ${total} messages queued`);

  const fee3 = await msgs(ali.id, "fee_3day");
  check(fee3.length === 1 && dayOf(fee3[0].scheduledFor) === "2026-11-28" && timeOf(fee3[0].scheduledFor) === "09:00",
    `Alex has exactly one fee_3day, at 28 Nov 09:00 (${fee3.map((m) => m.scheduledFor.toISOString()).join(", ")})`);
  check(fee3[0]?.status === "delivered" && !(fee3[0]?.meta as { cta?: string })?.cta, "Alex's fee_3day is delivered as a heads-up (the invoice link comes on the due date)");
  console.log("   ", fee3[0]?.body);

  r = await runScheduler(D, at("2026-11-28", "09:00"));
  check(r.queued === 0, `re-run at 28 Nov 09:00 adds 0 (queued ${r.queued})`);

  const kOver = await db.select().from(N).where(and(eq(N.recipientUserId, kamran.id), like(N.dedupeKey, "fee_overdue:%:2026-11-27")));
  check(kOver.length === 1 && timeOf(kOver[0].scheduledFor) === "09:00", `Kevin gets fee_overdue on 27 Nov (${kOver[0]?.dedupeKey})`);
  const kAll = await msgs(kamran.id, "fee_overdue");
  check(new Set(kAll.map((m) => m.dedupeKey)).size === kAll.length, `Kevin's overdue reminders are unique (${kAll.length})`);

  const pt = await msgs(ali.id, "pt_1h");
  const pt25 = pt.filter((m) => dayOf(m.scheduledFor) === "2026-11-25");
  check(pt25.length === 1 && timeOf(pt25[0].scheduledFor) === "18:00", `Alex gets pt_1h at 18:00 on 25 Nov (${pt25.map((m) => timeOf(m.scheduledFor))})`);
  console.log("   ", pt25[0]?.body);

  const sessionId = (pt25[0]?.meta as { sessionId?: number } | null)?.sessionId;
  const sess = sessionId ? await db.query.ptSessions.findFirst({ where: eq(schema.ptSessions.id, sessionId) }) : undefined;
  check(sess?.status === "done", `Alex's 25 Nov 19:00 session auto-marked done (${sess?.status})`);
  const post = (await msgs(ali.id, "diet_post")).filter((m) => m.dedupeKey === `diet_post:${sessionId}`);
  check(post.length === 1 && timeOf(post[0].scheduledFor) === "20:30", `Alex gets diet_post after his 19:00 session (${post.map((m) => timeOf(m.scheduledFor))})`);
  console.log("   ", post[0]?.body);

  const trainerSess = await db.select().from(N).where(eq(N.dedupeKey, `trainer_session:${sessionId}`));
  check(trainerSess.length === 1 && timeOf(trainerSess[0].scheduledFor) === "18:30", "Ryan gets trainer_session 30 min before Alex's session");

  const usman = await user("ryan@spotter.demo");
  const day26 = await db.select().from(N).where(eq(N.dedupeKey, `trainer_day:${usman.id}:2026-11-26`));
  check(day26.length === 1 && timeOf(day26[0].scheduledFor) === "07:00", `Ryan gets trainer_day at 07:00 on 26 Nov: ${day26[0]?.body}`);

  const owner = await user("owner@spotter.demo");
  const sums = await msgs(owner.id, "owner_summary");
  check(["2026-11-26", "2026-11-27", "2026-11-28"].every((d) => sums.some((m) => m.dedupeKey === `owner_summary:${d}`)), `owner_summary daily (${sums.length} total)`);

  const meals = await db.select().from(N).where(and(eq(N.recipientUserId, ali.id), like(N.dedupeKey, "diet_meal:%:2026-11-27")));
  check(meals.length === 5, `Alex gets 5 meal reminders on 27 Nov (${meals.length})`);

  const ahead = await db.select({ n: sql<number>`count(*)::int` }).from(schema.ptSessions).where(sql`${schema.ptSessions.scheduledAt} >= ${at("2026-12-11")}`);
  check(ahead[0].n > 0, `PT sessions generated up to 14 days ahead (${ahead[0].n} on/after 11 Dec)`);

  const queued = await db.select({ n: sql<number>`count(*)::int` }).from(N).where(eq(N.status, "queued"));
  check(queued[0].n === 0, "nothing left queued");

  // Expiry (quarterly/yearly 7 days before due): Daniel (yearly, due 2 Dec) → 25 Nov 09:00.
  const danish = await user("daniel.reed@spotter.demo");
  const exp = await msgs(danish.id, "expiry");
  check(exp.length === 1, `Daniel gets an expiry reminder (${exp[0]?.dedupeKey} · ${exp[0] && dayOf(exp[0].scheduledFor)})`);

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll engine checks passed");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
