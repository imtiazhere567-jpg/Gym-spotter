/* Tests the logic behind the member/client server actions against an in-memory PGlite.
   Run: NODE_OPTIONS=--conditions=react-server npx tsx scripts/member-client-check.ts */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { and, desc, eq } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";
import { payOpenFee, saveCheckIn, setWorkoutItemDone } from "../src/app/member/_shared/core";
import { openPayment } from "../src/lib/fees";
import { DEMO_START_ISO } from "../src/lib/dates";

const ok = (cond: unknown, msg: string) => {
  if (!cond) { console.error("FAIL:", msg); process.exitCode = 1; } else console.log("ok:", msg);
};

(async () => {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "src/db/migrations" });
  await seed(db as never);
  const D = db as never;
  const now = new Date(DEMO_START_ISO);

  // The demo people were renamed once (Emma/Alex → Emma/Alex); pick whichever the current seed has.
  const byEmail = async (...emails: string[]) => { for (const e of emails) { const u = await db.query.users.findFirst({ where: eq(schema.users.email, e) }); if (u) return u; } throw new Error("no user " + emails); };
  const hinaU = await byEmail("emma@spotter.demo", "emma@spotter.demo");
  const hina = (await db.query.members.findFirst({ where: eq(schema.members.userId, hinaU.id) }))!;
  const open = await openPayment(D, hina.id);
  ok(open && open.dueDate === "2026-11-25" && open.amount === hina.feeAmount, `client has open payment due 25 Nov for their package fee (got ${open?.dueDate} ${open?.amount})`);

  // Payment
  const res = await payOpenFee(D, hina.id, now);
  ok(res && /^INV-2026-\d{4}$/.test(res.invoiceNo), `invoice created: ${res?.invoiceNo}`);
  ok(res?.nextDueDate === "2026-12-25", `next due 25 Dec (got ${res?.nextDueDate})`);
  const paid = await db.query.payments.findFirst({ where: eq(schema.payments.id, open!.id) });
  ok(paid?.status === "paid" && paid.method === "online" && paid.providerRef?.startsWith("DEMO-") && paid.markedByUserId === null, `payment marked paid online, ref ${paid?.providerRef}`);
  const m2 = await db.query.members.findFirst({ where: eq(schema.members.id, hina.id) });
  ok(m2?.nextDueDate === "2026-12-25", "member next_due_date moved to 25 Dec");
  const next = await openPayment(D, hina.id);
  ok(next?.dueDate === "2026-12-25" && next.status === "pending", "next period opened (pending, 25 Dec)");
  const inv = await db.query.notifications.findFirst({ where: and(eq(schema.notifications.recipientUserId, hinaU.id), eq(schema.notifications.type, "invoice")), orderBy: [desc(schema.notifications.id)] });
  ok(inv?.body.includes(res!.invoiceNo) && inv.status === "delivered", `invoice WhatsApp sent: "${inv?.body}"`);
  const again = await payOpenFee(D, hina.id, now);
  ok(again?.nextDueDate === "2027-01-25", "paying again pays the next open period (25 Dec → 25 Jan)");

  // Workout tick
  const plan = (await db.query.workoutPlans.findFirst({ where: eq(schema.workoutPlans.memberId, hina.id) }))!;
  const item = (await db.query.workoutItems.findFirst({ where: and(eq(schema.workoutItems.workoutPlanId, plan.id), eq(schema.workoutItems.dayOfWeek, 3)) }))!;
  ok(await setWorkoutItemDone(D, hina.id, item.id, true), "tick own exercise");
  ok((await db.query.workoutItems.findFirst({ where: eq(schema.workoutItems.id, item.id) }))?.done === true, "exercise saved as done");
  const aliU = await byEmail("alex@spotter.demo", "alex@spotter.demo");
  const ali = (await db.query.members.findFirst({ where: eq(schema.members.userId, aliU.id) }))!;
  ok(!(await setWorkoutItemDone(D, ali.id, item.id, false)), "another member can't tick Emma's exercise");

  // Check-in (one per week)
  const c1 = await saveCheckIn(D, hina.id, { weightKg: 69.1, note: "Good week", photos: [] }, now);
  ok(c1.weekStart === "2026-11-23" && !c1.updated && c1.notified, "check-in inserted for week of 23 Nov, coach notified");
  const c2 = await saveCheckIn(D, hina.id, { weightKg: 69.0, note: null, photos: ["data:image/jpeg;base64,AAAA"] }, now);
  ok(c2.updated && c2.id === c1.id, "second check-in same week updates the entry");
  const rows = await db.select().from(schema.progressEntries).where(and(eq(schema.progressEntries.memberId, hina.id), eq(schema.progressEntries.weekStart, "2026-11-23")));
  ok(rows.length === 1 && rows[0].weightKg === 69 && rows[0].photoUrls.length === 1, "one entry this week, 69.0 kg with 1 photo");
  const coachT = (await db.query.trainers.findFirst({ where: eq(schema.trainers.id, hina.trainerId!) }))!;
  const sara = (await db.query.users.findFirst({ where: eq(schema.users.id, coachT.userId) }))!;
  const msg = await db.query.notifications.findFirst({ where: and(eq(schema.notifications.recipientUserId, sara.id), eq(schema.notifications.type, "checkin")), orderBy: [desc(schema.notifications.id)] });
  ok(msg?.status === "delivered" && msg.body.startsWith(hinaU.name.split(" ")[0] + " posted"), `coach message: "${msg?.body}"`);
})().catch((e) => { console.error(e); process.exit(1); });
