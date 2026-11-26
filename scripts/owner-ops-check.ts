/* Checks for /owner/sessions + /owner/fees logic against an in-memory PGlite.
   Run: npx tsx --conditions=react-server scripts/owner-ops-check.ts */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { and, eq, inArray } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";
import { generateSessions, cancelUpcoming } from "../src/app/owner/sessions/generate";
import { markPaid } from "../src/lib/fees";
import { DEMO_START_ISO } from "../src/lib/dates";

const ok = (cond: unknown, label: string) => { console.log(cond ? "PASS" : "FAIL", label); if (!cond) process.exitCode = 1; };

(async () => {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "src/db/migrations" });
  await seed(db as never);
  const now = new Date(DEMO_START_ISO);
  const D = db as never;

  // Sessions: new schedule for an offline member without PT, Mon/Wed/Fri 19:00 and Wed 08:00 (before now → skipped today).
  const m = await db.query.members.findFirst({ where: and(eq(schema.members.type, "offline"), eq(schema.members.hasPt, false)) });
  const t = await db.query.trainers.findFirst();
  const [sch] = await db.insert(schema.ptSchedules).values({ memberId: m!.id, trainerId: t!.id, days: [1, 3, 5], startTime: "19:00", durationMin: 60, focus: "Test" }).returning();
  const n1 = await generateSessions(D, sch.id, now, 14);
  const n2 = await generateSessions(D, sch.id, now, 14);
  ok(n1 === 6, `14 days of Mon/Wed/Fri from Wed 25 Nov 09:00 → 6 sessions (got ${n1})`);
  ok(n2 === 0, `regenerating creates no duplicates (got ${n2})`);
  const [early] = await db.insert(schema.ptSchedules).values({ memberId: m!.id, trainerId: t!.id, days: [3], startTime: "08:00" }).returning();
  const n3 = await generateSessions(D, early.id, now, 14);
  ok(n3 === 1, `Wed 08:00 skips today's past slot → 1 session (got ${n3})`);
  const c = await cancelUpcoming(D, sch.id, now);
  ok(c === 6, `deactivate cancels 6 upcoming sessions (got ${c})`);

  // Fees: mark an overdue payment paid → invoice + next period opened + invoice message.
  const p = await db.query.payments.findFirst({ where: eq(schema.payments.status, "overdue") });
  const r = await markPaid(D, p!.id, { method: "bank", byUserId: 1, now });
  const after = await db.query.payments.findFirst({ where: eq(schema.payments.id, p!.id) });
  const openNow = await db.query.payments.findMany({ where: and(eq(schema.payments.memberId, p!.memberId), inArray(schema.payments.status, ["pending", "overdue"])) });
  ok(after?.status === "paid" && after.method === "bank", "payment marked paid by bank");
  ok(r.invoiceNo === "INV-2026-0413", `next invoice number is INV-2026-0413 (got ${r.invoiceNo})`);
  ok(openNow.length === 1 && openNow[0].dueDate === r.nextDueDate, "exactly one new open period at the next due date");
  const msg = await db.query.notifications.findFirst({ where: eq(schema.notifications.dedupeKey, `invoice:${p!.id}`) });
  ok(msg?.status === "delivered", "invoice sent on WhatsApp");
})().catch((e) => { console.error(e); process.exit(1); });
