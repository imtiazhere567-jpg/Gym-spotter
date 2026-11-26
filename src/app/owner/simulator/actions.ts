"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { dietMeals, dietPlans, members, notifications, packages, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { VIEW_AS_COOKIE } from "@/lib/acting";
import { openPayment } from "@/lib/fees";
import { msg } from "@/lib/messages";
import { queueMessage, sendNow } from "@/lib/notify";
import { requireRole } from "@/lib/session";
import { timeOf } from "@/lib/dates";

const AREA: Record<string, string> = { trainer: "/trainer", member: "/member", client: "/client" };
const first = (name: string) => name.split(" ")[0];

async function setViewAs(userId: number) {
  const jar = await cookies();
  jar.set(VIEW_AS_COOKIE, String(userId), { path: "/", httpOnly: true, sameSite: "lax" });
}

/** "Open the app as…": remember the user, then either preview them in the simulator or open their full app. */
export async function viewAsAction(formData: FormData) {
  await requireRole("owner");
  const userId = Number(formData.get("userId"));
  const mode = String(formData.get("mode") ?? "preview");
  const chat = String(formData.get("chat") ?? "");
  const db = await getDb();
  const u = userId ? await db.query.users.findFirst({ where: eq(users.id, userId) }) : undefined;
  if (!u || !AREA[u.role]) redirect("/owner/simulator");
  await setViewAs(u.id);
  if (mode === "open") redirect(AREA[u.role]);
  redirect(`/owner/simulator?${chat ? `chat=${chat}&` : ""}app=${u.id}`);
}

/** "Pay now" on a fee reminder: open that member's fees screen in the app phone. */
export async function payNowAction(formData: FormData) {
  await requireRole("owner");
  const userId = Number(formData.get("userId"));
  const db = await getDb();
  const u = userId ? await db.query.users.findFirst({ where: eq(users.id, userId) }) : undefined;
  if (!u || !AREA[u.role]) redirect("/owner/simulator");
  await setViewAs(u.id);
  redirect(`/owner/simulator?chat=${u.id}&app=${u.id}&screen=fees`);
}

const REPLIES = {
  paid: { text: "Paid ✅", answer: (n: string) => `Thanks, ${first(n)}! We'll confirm it at the desk and your receipt will arrive right here.` },
  reschedule: { text: "Can we reschedule?", answer: (n: string) => `No problem, ${first(n)}. Your trainer will message you with a new time today.` },
  thanks: { text: "Thanks!", answer: (n: string) => `You're welcome, ${first(n)}! See you at the gym 💪` },
} as const;

/** Quick reply from the phone: store the user's message (inbound), then send a short automatic answer. */
export async function quickReplyAction(formData: FormData) {
  await requireRole("owner");
  const userId = Number(formData.get("userId"));
  const kind = String(formData.get("kind")) as keyof typeof REPLIES;
  const reply = REPLIES[kind];
  if (!userId || !reply) return;
  const db = await getDb();
  const u = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!u) return;
  const now = await getNow(db);

  // Replying means they've read the chat.
  await db.update(notifications).set({ status: "read" })
    .where(and(eq(notifications.recipientUserId, u.id), eq(notifications.direction, "out"), inArray(notifications.status, ["sent", "delivered"])));
  await queueMessage(db, { recipientUserId: u.id, type: "reply", direction: "in", body: reply.text, scheduledFor: now, meta: { quickReply: kind } });
  // The gym's automatic answer, one second later so it sorts after the reply.
  await sendNow(db, { recipientUserId: u.id, type: "reply", body: reply.answer(u.name), scheduledFor: new Date(now.getTime() + 1000), meta: { auto: true, inReplyTo: kind } });
  revalidatePath("/owner/simulator");
  revalidatePath("/owner/messages");
}

export type TestResult = { ok: boolean; message: string };

/** "Send a test message" from the simulator side panel. */
export async function sendTestAction(_prev: TestResult | null, formData: FormData): Promise<TestResult> {
  await requireRole("owner");
  const userId = Number(formData.get("userId"));
  const template = String(formData.get("template") ?? "custom");
  const custom = String(formData.get("text") ?? "").trim();
  const db = await getDb();
  const u = userId ? await db.query.users.findFirst({ where: eq(users.id, userId) }) : undefined;
  if (!u) return { ok: false, message: "Pick who should get the message." };
  const now = await getNow(db);
  const member = await db.query.members.findFirst({ where: eq(members.userId, u.id) });

  let body = "";
  let meta: Record<string, unknown> = { test: true };
  if (template === "fee") {
    if (!member) return { ok: false, message: `${first(u.name)} has no membership, so there is no fee to remind about.` };
    const p = await openPayment(db, member.id);
    const pkg = await db.query.packages.findFirst({ where: eq(packages.id, member.packageId) });
    const due = p?.dueDate ?? member.nextDueDate;
    body = msg.fee3day(u.name, pkg?.name ?? "membership", p?.amount ?? member.feeAmount, due);
    meta = { ...meta, paymentId: p?.id, cta: "pay" };
  } else if (template === "session") {
    const trainer = await db.query.trainers.findFirst({ where: eq(trainers.userId, u.id) });
    const scheduleWhere = trainer ? eq(ptSchedules.trainerId, trainer.id) : member ? eq(ptSchedules.memberId, member.id) : undefined;
    if (!scheduleWhere) return { ok: false, message: `${first(u.name)} has no PT sessions.` };
    const [next] = await db
      .select({ at: ptSessions.scheduledAt, focus: ptSessions.focus, memberId: ptSchedules.memberId, trainerId: ptSchedules.trainerId })
      .from(ptSessions)
      .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
      .where(and(scheduleWhere, gte(ptSessions.scheduledAt, now), eq(ptSessions.status, "scheduled")))
      .orderBy(asc(ptSessions.scheduledAt))
      .limit(1);
    if (!next) return { ok: false, message: `${first(u.name)} has no upcoming PT session.` };
    if (trainer) {
      const m = await db.select({ name: users.name }).from(members).innerJoin(users, eq(users.id, members.userId)).where(eq(members.id, next.memberId));
      body = msg.trainerSession(timeOf(next.at), m[0]?.name ?? "your client", next.focus);
    } else {
      const t = await db.select({ name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(eq(trainers.id, next.trainerId));
      body = msg.pt1h(timeOf(next.at), t[0]?.name ?? "your trainer");
      meta = { ...meta, trainer: t[0]?.name, time: timeOf(next.at), focus: next.focus };
    }
  } else if (template === "diet") {
    const plan = member ? await db.query.dietPlans.findFirst({ where: and(eq(dietPlans.memberId, member.id), eq(dietPlans.active, true)) }) : undefined;
    if (!plan) return { ok: false, message: `${first(u.name)} has no active diet plan.` };
    const meals = await db.select().from(dietMeals).where(eq(dietMeals.dietPlanId, plan.id)).orderBy(asc(dietMeals.timeOfDay));
    const nowT = timeOf(now);
    const meal = meals.find((m) => m.timeOfDay >= nowT) ?? meals[0];
    body = meal ? msg.dietMeal(meal.label, meal.description) : msg.dietPost(u.name, plan.postWorkoutNote);
  } else {
    if (!custom) return { ok: false, message: "Write the message you want to send." };
    body = custom.slice(0, 600);
  }

  await sendNow(db, { recipientUserId: u.id, type: "test", body, scheduledFor: now, meta });
  revalidatePath("/owner/simulator");
  revalidatePath("/owner/messages");
  return { ok: true, message: `Sent to ${first(u.name)}. It's in the phone now.` };
}
