/* Fee journey end-to-end on an in-memory DB: register → 3-day reminder → due-date reminder → (pay → invoice) / (no pay → overdue).
   Mirrors src/app/owner/simulator/journey/actions.ts using the same library calls.
   Run: npx tsx --conditions=react-server scripts/journey-check.ts */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { and, asc, eq, inArray } from "drizzle-orm";
import * as s from "../src/db/schema";
import { seed } from "../src/db/seed";
import { DEMO_START_ISO, addDays, addMonths, at, dayOf } from "../src/lib/dates";
import { markPaid } from "../src/lib/fees";
import { msg } from "../src/lib/messages";
import { sendNow } from "../src/lib/notify";
import { runScheduler } from "../src/lib/scheduler";

let fails = 0;
const check = (ok: boolean, label: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) fails++; };

(async () => {
  const db = drizzle(new PGlite(), { schema: s });
  await migrate(db, { migrationsFolder: "src/db/migrations" });
  const D = db as never;
  await seed(D);
  let now = new Date(DEMO_START_ISO);
  const today = dayOf(now);
  const pkg = (await db.query.packages.findFirst({ where: eq(s.packages.name, "Monthly") }))!;
  const gym = (await db.query.gyms.findFirst())!;

  const register = async (name: string) => {
    const [u] = await db.insert(s.users).values({ name, email: `${name.split(" ")[0].toLowerCase()}.j@spotter.demo`, passwordHash: "x", role: "member", phone: "+17185559999" }).returning();
    const due = addDays(today, 5);
    const [m] = await db.insert(s.members).values({ userId: u.id, gymId: gym.id, type: "offline", joiningDate: today, packageId: pkg.id, feeAmount: pkg.price, nextDueDate: due }).returning();
    await db.insert(s.payments).values({ memberId: m.id, amount: pkg.price, periodStart: due, periodEnd: addDays(addMonths(due, 1), -1), dueDate: due, status: "pending" });
    await sendNow(D, { recipientUserId: u.id, type: "welcome", dedupeKey: `welcome:${m.id}`, scheduledFor: now, body: msg.welcome(name, pkg.name, pkg.price, due) });
    return { u, m, due };
  };
  const thread = async (userId: number) =>
    (await db.select().from(s.notifications).where(eq(s.notifications.recipientUserId, userId)).orderBy(asc(s.notifications.scheduledFor), asc(s.notifications.id)))
      .map((n) => `${n.type}@${dayOf(n.sentAt ?? n.scheduledFor)}:${n.status}`);
  const open = async (memberId: number) => db.query.payments.findFirst({ where: and(eq(s.payments.memberId, memberId), inArray(s.payments.status, ["pending", "overdue"])), orderBy: (t, { asc: a }) => [a(t.dueDate)] });
  const jump = async (day: string) => { const t = at(day, "09:00"); if (t > now) now = t; await runScheduler(D, now); };

  // Path A: Jordan pays on the due date.
  const A = await register("Jordan Blake");
  check((await thread(A.u.id)).join() === `welcome@${today}:delivered`, "A: welcome message delivered on registration");
  await jump(addDays(A.due, -3));
  check((await thread(A.u.id)).some((x) => x.startsWith(`fee_3day@${addDays(A.due, -3)}`)), "A: 3-day reminder arrives 3 days before");
  await jump(A.due);
  check((await thread(A.u.id)).some((x) => x.startsWith(`fee_due@${A.due}`)), "A: due-date message arrives on the due date");
  const dueMsg = (await db.select().from(s.notifications).where(and(eq(s.notifications.recipientUserId, A.u.id), eq(s.notifications.type, "fee_due"))))[0];
  const link = (dueMsg?.meta as { link?: { href: string; kind: string } } | null)?.link;
  check(link?.kind === "invoice" && /^\/bill\/\d+$/.test(link.href), `A: due-date message carries the invoice link (${link?.href})`);
  const p = (await open(A.m.id))!;
  const r = await markPaid(D, p.id, { method: "online", byUserId: null, now });
  const inv = (await db.select().from(s.notifications).where(and(eq(s.notifications.recipientUserId, A.u.id), eq(s.notifications.type, "invoice"))))[0];
  check(!!inv && inv.body.startsWith("Thank you, Jordan!"), `A: thank-you message with receipt ${r.invoiceNo} arrives after paying`);
  check((await db.query.payments.findFirst({ where: eq(s.payments.id, p.id) }))!.status === "paid", "A: status updated to Paid");
  check(r.nextDueDate === addMonths(A.due, 1), `A: next due date set to ${r.nextDueDate}`);
  await jump(addDays(A.due, 3));
  check(!(await thread(A.u.id)).some((x) => x.startsWith("fee_overdue")), "A: no overdue message after paying");

  // Path B: Casey never pays → overdue message exactly 3 days after the due date.
  now = new Date(DEMO_START_ISO);
  const B = await register("Casey Morgan");
  await jump(addDays(B.due, -3));
  await jump(B.due);
  await jump(addDays(B.due, 1));
  check(!(await thread(B.u.id)).some((x) => x.startsWith("fee_overdue")), "B: no overdue message 1 day after");
  await jump(addDays(B.due, 3));
  const tb = await thread(B.u.id);
  check(tb.filter((x) => x.startsWith(`fee_overdue@${addDays(B.due, 3)}`)).length === 1, "B: exactly one overdue message 3 days after the due date");
  check((await open(B.m.id))!.status === "overdue", "B: status is Overdue");
  console.log("B thread:", tb.join("  "));
  await runScheduler(D, now);
  check((await thread(B.u.id)).length === tb.length, "B: running the scheduler again sends nothing new");

  // Path C: a PT member gets app links + push on session reminders and diet follow-ups.
  const alex = (await db.query.users.findFirst({ where: eq(s.users.email, "alex@spotter.demo") }))!;
  const pt = (await db.select().from(s.notifications).where(and(eq(s.notifications.recipientUserId, alex.id), inArray(s.notifications.type, ["pt_1h", "diet_post", "diet_meal"]))))
    .filter((n) => n.scheduledFor > new Date(DEMO_START_ISO));
  const ok = pt.length > 0 && pt.every((n) => { const m = n.meta as { push?: boolean; link?: { kind: string } }; return m.push === true && m.link?.kind === "app"; });
  check(ok, `C: PT follow-ups carry an app link and an app notification (${pt.length} messages)`);

  console.log(fails ? `${fails} check(s) failed` : "All journey checks passed");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
