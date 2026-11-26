"use server";
import bcrypt from "bcryptjs";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { dietMeals, dietPlans, gyms, members, packages, payments, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { VIEW_AS_COOKIE } from "@/lib/acting";
import { getNow, setNow } from "@/lib/clock";
import { addDays, at, dayOf, fmtClock, weekday } from "@/lib/dates";
import { markPaid } from "@/lib/fees";
import { links, msg } from "@/lib/messages";
import { sendNow } from "@/lib/notify";
import { runScheduler } from "@/lib/scheduler";
import { requireRole } from "@/lib/session";

export type StepResult = { ok: boolean; message: string };

async function setViewAsCookie(userId: number) {
  (await cookies()).set(VIEW_AS_COOKIE, String(userId), { path: "/", httpOnly: true, sameSite: "lax" });
}

/** Lets the phone's app screen show this member's app (owner "View as"). */
export async function viewAsMember(userId: number) {
  await requireRole("owner");
  await setViewAsCookie(userId);
}

/** Step 1: register a member (simple, or with a personal trainer). Sends the registration message on WhatsApp. */
export async function registerJourney(fd: FormData) {
  await requireRole("owner");
  const db = await getDb();
  const now = await getNow(db);
  const today = dayOf(now);
  const withPt = fd.get("type") === "pt";

  const name = String(fd.get("name") ?? "").trim().replace(/\s+/g, " ") || (withPt ? "Chris Morgan" : "Jordan Blake");
  const digits = String(fd.get("phone") ?? "").replace(/\D/g, "");
  const phone = digits.length === 10 ? `+1${digits}` : `+1718555${String(1000 + Math.floor(Math.random() * 8999))}`;
  const dueIn = Math.min(30, Math.max(4, Number(fd.get("dueIn")) || 5));
  const pkgId = Number(fd.get("packageId"));
  const pkg = (pkgId && (await db.query.packages.findFirst({ where: eq(packages.id, pkgId) })))
    || (await db.query.packages.findFirst({ where: eq(packages.isOnline, false) }));
  if (!pkg) throw new Error("No packages found. Reset the demo data first.");
  const gym = await db.query.gyms.findFirst();
  const gymId = gym?.id ?? (await db.insert(gyms).values({ name: "Spotter Fitness", address: "Atlantic Ave, Brooklyn, NY", timezone: "America/New_York", currency: "USD" }).returning())[0].id;

  const slug = name.toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/ +/g, ".") || "member";
  const [u] = await db.insert(users).values({
    name, email: `${slug}.${Date.now() % 100000}@spotter.demo`, passwordHash: bcrypt.hashSync("demo1234", 8), role: "member", phone,
  }).returning();

  // PT details
  let trainer: { id: number; name: string } | undefined;
  let days: number[] = [];
  let time = "19:00";
  if (withPt) {
    const tId = Number(fd.get("trainerId"));
    const t = tId ? await db.select({ id: trainers.id, name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(eq(trainers.id, tId)) : [];
    trainer = t[0] ?? (await db.select({ id: trainers.id, name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).limit(1))[0];
    days = fd.getAll("days").map(Number).filter((d) => d >= 0 && d <= 6);
    if (days.length === 0) days = [1, 3, 5];
    time = /^\d{2}:\d{2}$/.test(String(fd.get("time"))) ? String(fd.get("time")) : "19:00";
  }

  const due = addDays(today, dueIn);
  const [m] = await db.insert(members).values({
    userId: u.id, gymId, type: "offline", joiningDate: today, packageId: pkg.id, feeAmount: pkg.price, nextDueDate: due, status: "active",
    hasPt: withPt, trainerId: trainer?.id ?? null, goal: withPt ? "Lean muscle" : null,
  }).returning();
  await db.insert(payments).values({
    memberId: m.id, amount: pkg.price, periodStart: today, periodEnd: addDays(due, -1), dueDate: due, status: "pending",
  });

  if (withPt && trainer) {
    const [sch] = await db.insert(ptSchedules).values({ memberId: m.id, trainerId: trainer.id, days, startTime: time, durationMin: 60, focus: "Strength" }).returning();
    const rows: (typeof ptSessions.$inferInsert)[] = [];
    for (let d = today; d <= addDays(today, 14); d = addDays(d, 1)) {
      const when = at(d, time);
      if (days.includes(weekday(d)) && when > now) rows.push({ scheduleId: sch.id, scheduledAt: when, status: "scheduled", focus: "Strength" });
    }
    if (rows.length) await db.insert(ptSessions).values(rows).onConflictDoNothing();
    await sendNow(db, {
      recipientUserId: u.id, type: "welcome", dedupeKey: `welcome:${m.id}`, scheduledFor: now,
      body: msg.welcomePt(name, pkg.name, pkg.price, due, trainer.name, days, time),
      meta: { push: true, link: links.app("/member", "Open the Spotter app") },
    });
  } else {
    await sendNow(db, {
      recipientUserId: u.id, type: "welcome", dedupeKey: `welcome:${m.id}`, scheduledFor: now,
      body: msg.welcome(name, pkg.name, pkg.price, due),
    });
  }

  await setViewAsCookie(u.id);
  revalidatePath("/", "layout");
  const base = fd.get("base") === "/phone" ? "/phone" : "/owner/simulator/journey";
  redirect(`${base}?m=${m.id}`);
}

async function openPaymentOf(memberId: number) {
  const db = await getDb();
  return db.query.payments.findFirst({
    where: and(eq(payments.memberId, memberId), inArray(payments.status, ["pending", "overdue"])),
    orderBy: (t, { asc: a }) => [a(t.dueDate)],
  });
}

async function jumpTo(target: Date): Promise<Date> {
  const db = await getDb();
  const now = await getNow(db);
  const when = target > now ? target : now;
  if (target > now) await setNow(db, target);
  await runScheduler(db, when);
  revalidatePath("/", "layout");
  return when;
}

/** Fee steps: move the demo clock to 9:00 AM on the step's day and run the reminder engine. */
export async function jumpToStep(memberId: number, step: "before" | "due" | "after"): Promise<StepResult> {
  await requireRole("owner");
  const open = await openPaymentOf(memberId);
  if (!open) return { ok: false, message: "This member has no open fee." };
  const day = step === "before" ? addDays(open.dueDate, -3) : step === "due" ? open.dueDate : addDays(open.dueDate, 3);
  const when = await jumpTo(at(day, "09:00"));
  const label = step === "before" ? "3 days before the due date" : step === "due" ? "the due date" : "3 days after the due date";
  return { ok: true, message: `Clock: ${fmtClock(when)} (${label}). Check the phone.` };
}

/** Pay without opening the invoice (front desk). The invoice link in WhatsApp does the same thing. */
export async function payJourney(memberId: number, method: "cash" | "online" = "online"): Promise<StepResult> {
  await requireRole("owner");
  const db = await getDb();
  const open = await openPaymentOf(memberId);
  if (!open) return { ok: false, message: "Nothing to pay. The fee is already paid." };
  const r = await markPaid(db, open.id, { method, byUserId: null, now: await getNow(db), providerRef: method === "online" ? `DEMO-${Date.now().toString(36)}` : undefined });
  revalidatePath("/", "layout");
  return { ok: true, message: `Paid · thank-you message with receipt ${r.invoiceNo} sent on WhatsApp.` };
}

const DIET_TEMPLATE = {
  title: "Lean muscle · 2,600 kcal",
  kcal: 2600, protein: 160,
  note: "Have your protein shake within 30 minutes after training.",
  meals: [
    { label: "Breakfast", timeOfDay: "08:00", description: "Oatmeal with milk and 3 eggs", kcal: 650, protein: 40 },
    { label: "Lunch", timeOfDay: "13:00", description: "Grilled chicken with brown rice", kcal: 750, protein: 50 },
    { label: "Snack", timeOfDay: "17:00", description: "Banana, apple and a handful of almonds", kcal: 350, protein: 8 },
    { label: "Post-workout", timeOfDay: "20:15", description: "Protein shake with water", kcal: 250, protein: 30 },
    { label: "Dinner", timeOfDay: "21:30", description: "Salmon, sweet potato and salad", kcal: 600, protein: 32 },
  ],
};

/** PT step: the trainer sends the diet plan. WhatsApp gets the details + a link to the checklist in the app. */
export async function sendDietPlan(memberId: number): Promise<StepResult> {
  await requireRole("owner");
  const db = await getDb();
  const m = await db.query.members.findFirst({ where: eq(members.id, memberId) });
  if (!m?.hasPt || !m.trainerId) return { ok: false, message: "Only members with a personal trainer get a diet plan." };
  const trainer = (await db.select({ name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(eq(trainers.id, m.trainerId)))[0];
  const u = (await db.query.users.findFirst({ where: eq(users.id, m.userId) }))!;

  let plan = await db.query.dietPlans.findFirst({ where: and(eq(dietPlans.memberId, m.id), eq(dietPlans.active, true)) });
  if (!plan) {
    [plan] = await db.insert(dietPlans).values({
      memberId: m.id, trainerId: m.trainerId, title: DIET_TEMPLATE.title, notes: "Drink 100–120 oz of water a day.",
      postWorkoutNote: DIET_TEMPLATE.note, kcalTarget: DIET_TEMPLATE.kcal, proteinTarget: DIET_TEMPLATE.protein,
    }).returning();
    await db.insert(dietMeals).values(DIET_TEMPLATE.meals.map((x) => ({ ...x, dietPlanId: plan!.id })));
  }
  const meals = await db.select().from(dietMeals).where(eq(dietMeals.dietPlanId, plan.id)).orderBy(asc(dietMeals.timeOfDay));
  const id = await sendNow(db, {
    recipientUserId: u.id, type: "diet_plan", dedupeKey: `diet_plan:${plan.id}`, scheduledFor: await getNow(db),
    body: msg.dietPlan(u.name, trainer?.name ?? "Your trainer", plan.title, meals, plan.postWorkoutNote),
    meta: { push: true, link: links.app("/member/diet", "Open your diet checklist") },
  });
  revalidatePath("/", "layout");
  return { ok: true, message: id ? `Diet plan sent on WhatsApp with the checklist link.` : "The diet plan was already sent." };
}

/** PT steps: jump to 1 hour before the next session, to just after it (follow-up), or to the next meal. */
export async function jumpToPt(memberId: number, which: "before" | "after" | "meal"): Promise<StepResult> {
  await requireRole("owner");
  const db = await getDb();
  const now = await getNow(db);
  if (which === "meal") {
    const plan = await db.query.dietPlans.findFirst({ where: and(eq(dietPlans.memberId, memberId), eq(dietPlans.active, true)) });
    if (!plan) return { ok: false, message: "Send the diet plan first." };
    const meals = await db.select().from(dietMeals).where(eq(dietMeals.dietPlanId, plan.id)).orderBy(asc(dietMeals.timeOfDay));
    const today = dayOf(now);
    const next = [...meals.map((x) => at(today, x.timeOfDay)), ...meals.map((x) => at(addDays(today, 1), x.timeOfDay))].find((t) => t > now);
    if (!next) return { ok: false, message: "No meals in the plan." };
    const when = await jumpTo(next);
    return { ok: true, message: `Clock: ${fmtClock(when)} · meal reminder sent.` };
  }
  const [s] = await db.select({ at: ptSessions.scheduledAt, dur: ptSchedules.durationMin })
    .from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(eq(ptSchedules.memberId, memberId), eq(ptSessions.status, "scheduled"),
      gt(ptSessions.scheduledAt, which === "before" ? new Date(now.getTime() + 60 * 60 * 1000) : new Date(now.getTime() - 60 * 60 * 1000))))
    .orderBy(asc(ptSessions.scheduledAt)).limit(1);
  if (!s) return { ok: false, message: "No upcoming PT session." };
  const target = which === "before" ? new Date(s.at.getTime() - 60 * 60 * 1000) : new Date(s.at.getTime() + (s.dur + 30) * 60 * 1000);
  const when = await jumpTo(target);
  return { ok: true, message: which === "before" ? `Clock: ${fmtClock(when)} · session reminder sent.` : `Clock: ${fmtClock(when)} · session done, diet follow-up sent.` };
}

