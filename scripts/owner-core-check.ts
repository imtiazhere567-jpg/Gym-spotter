/* Owner-core checks against an in-memory PGlite seeded with demo data.
   Run: npx tsx --conditions=react-server scripts/owner-core-check.ts */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";
import type { DB } from "../src/db";
import {
  collectedByMonth, dashboardKpis, dueTodayPayments, feeState, lastFeeReminders, listMembers, newMembersThisMonth,
  openPaymentsDueBetween, overduePayments, packagesWithCounts, recentMessages, sessionsOn,
} from "../src/app/owner/_lib/queries";
import { markPaid, openPayment } from "../src/lib/fees";
import { addDays, at, DEMO_START_ISO } from "../src/lib/dates";

const TODAY = "2026-11-25";
const NOW = new Date(DEMO_START_ISO);
let fails = 0;
const check = (label: string, ok: boolean, got?: unknown) => {
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${got !== undefined ? `  → ${JSON.stringify(got)}` : ""}`);
};

(async () => {
  const raw = drizzle(new PGlite(), { schema });
  await migrate(raw, { migrationsFolder: "src/db/migrations" });
  await seed(raw as never);
  const db = raw as unknown as DB;

  const k = await dashboardKpis(db, TODAY);
  check("members 40 = 28 offline + 12 online, 8 PT", k.total === 40 && k.offline === 28 && k.online === 12 && k.pt === 8, k);
  check("due today 4 / $225", k.dueTodayCount === 4 && k.dueTodayAmount === 225, [k.dueTodayCount, k.dueTodayAmount]);
  check("overdue 6 / $435", k.overdueCount === 6 && k.overdueAmount === 435, [k.overdueCount, k.overdueAmount]);
  const months = await collectedByMonth(db, TODAY, 6);
  check("6 months Jun–Nov, Nov = KPI", months.length === 6 && months[0].key === "2026-06" && months[5].total === k.collectedThisMonth, months);

  const s = await sessionsOn(db, TODAY);
  check("5 PT sessions today, first Sam 06:00", s.length === 5 && s[0].memberName === "Sam Mills", s.map((x) => x.memberName));

  const over = await overduePayments(db);
  check("overdue list starts with Kevin Brooks", over[0]?.name === "Kevin Brooks", over.map((o) => o.name));
  const due = await dueTodayPayments(db, TODAY);
  check("due today: Ben, Emma, Mia, Oliver", due.map((d) => d.name).join() === "Blake Adams,Emma Wilson,Mia Thompson,Oliver Ford", due.map((d) => d.name));
  const last = await lastFeeReminders(db, over.map((o) => o.userId));
  check("last reminder known for every overdue member", over.every((o) => last.has(o.userId)));

  const nm = await newMembersThisMonth(db, TODAY);
  check("new members: Harry, Megan, Lucas", nm.map((x) => x.name).join() === "Harry James,Megan Ashford,Lucas Reid", nm.map((x) => x.name));
  const exp = await openPaymentsDueBetween(db, addDays(TODAY, 1), addDays(TODAY, 7));
  check("expiring includes Fiona 28 Nov and Daniel 2 Dec", exp.some((e) => e.name === "Fiona Hayes" && e.p.dueDate === "2026-11-28") && exp.some((e) => e.name === "Daniel Reed"), exp.map((e) => `${e.name} ${e.p.dueDate}`));

  const msgs = await recentMessages(db, { day: TODAY, until: NOW, limit: 5 });
  check("5 messages sent today, all at/before now", msgs.length === 5 && msgs.every((m) => m.sentAt && m.sentAt <= NOW));

  const all = await listMembers(db);
  const ali = all.find((m) => m.name === "Alex Turner")!;
  check("Alex: PT with Ryan, next due 1 Dec, state paid", ali.hasPt && ali.trainerName === "Ryan Cooper" && ali.open?.dueDate === "2026-12-01" && feeState(ali.open, TODAY).kind === "paid", ali);
  const kamran = all.find((m) => m.name === "Kevin Brooks")!;
  check("Kevin: overdue 13d", JSON.stringify(feeState(kamran.open, TODAY)) === JSON.stringify({ kind: "overdue", days: 13 }));
  const pk = await packagesWithCounts(db);
  check("package member counts add to 40", pk.reduce((a, p) => a + p.members, 0) === 40, pk.map((p) => `${p.name}:${p.members}`));

  // Mark Kevin paid (what markPaidAction does) → KPIs move.
  const r = await markPaid(db, kamran.open!.id, { method: "cash", byUserId: 1, now: NOW });
  const k2 = await dashboardKpis(db, TODAY);
  check("after Mark as Paid: overdue 5 / $375, collected +$60", k2.overdueCount === 5 && k2.overdueAmount === 375 && k2.collectedThisMonth === k.collectedThisMonth + 60, [r.invoiceNo, k2.overdueAmount]);
  const next = await openPayment(db, kamran.id);
  check("Kevin's next period opened on 12 Dec", next?.dueDate === "2026-12-12", next?.dueDate);

  // Add-member flow (what createMember does, minus auth): first payment on joining day, markPaid, next due = +1 month.
  const [u] = await db.insert(schema.users).values({ name: "Test Person", email: "test.person@spotter.demo", passwordHash: "x", role: "member", phone: "+923339998877" }).returning();
  const [m] = await db.insert(schema.members).values({ userId: u.id, gymId: 1, type: "offline", joiningDate: TODAY, packageId: 1, feeAmount: 4500, nextDueDate: TODAY }).returning();
  const [p] = await db.insert(schema.payments).values({ memberId: m.id, amount: 4500, periodStart: TODAY, periodEnd: "2026-12-24", dueDate: TODAY, status: "pending" }).returning();
  await markPaid(db, p.id, { method: "cash", byUserId: 1, now: NOW });
  const fresh = await db.query.members.findFirst({ where: eq(schema.members.id, m.id) });
  check("new member next due 25 Dec, open payment pending 4,500", fresh?.nextDueDate === "2026-12-25" && (await openPayment(db, m.id))?.amount === 4500);
  const inv = await recentMessages(db, { userId: u.id, limit: 5 });
  check("new member got the receipt on WhatsApp", inv.some((x) => x.type === "invoice" && x.status === "delivered"), inv.map((x) => x.type));
  check("at() sanity", at(TODAY, "09:00").getTime() === NOW.getTime());

  console.log(fails ? `\n${fails} check(s) failed` : "\nAll owner-core checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
