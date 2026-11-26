import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import {
  dietMeals, dietPlans, members, progressEntries, ptSchedules, ptSessions, users, videoAssignments, workoutItems, workoutPlans,
} from "@/db/schema";
import { addDays } from "@/lib/dates";
import { msg } from "@/lib/messages";
import { sendNow } from "@/lib/notify";

/* Trainer-app mutations. Pure DB logic (no Next APIs) so it can be tested against an in-memory PGlite.
   Every op checks that the member belongs to the acting trainer. */

export type Result = { ok: boolean; message: string };
const first = (name: string) => name.split(" ")[0];

/** The member (with their user row) if they are coached by this trainer, else null. */
export async function ownMember(db: DB, trainerId: number, memberId: number) {
  if (!Number.isFinite(memberId)) return null;
  const [row] = await db
    .select({ member: members, user: users })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(and(eq(members.id, memberId), eq(members.trainerId, trainerId)));
  return row ?? null;
}

/* ---------------- Today: sessions ---------------- */

export async function markSessionOp(db: DB, trainerId: number, sessionId: number, status: "done" | "missed", now: Date): Promise<Result> {
  const [row] = await db
    .select({ session: ptSessions, memberId: ptSchedules.memberId })
    .from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(eq(ptSessions.id, sessionId), eq(ptSchedules.trainerId, trainerId)));
  if (!row) return { ok: false, message: "That session isn't on your schedule." };
  const own = await ownMember(db, trainerId, row.memberId);
  const member = own ?? (await db
    .select({ member: members, user: users })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(eq(members.id, row.memberId)))[0];
  if (!member) return { ok: false, message: "Member not found." };

  await db.update(ptSessions).set({ status }).where(eq(ptSessions.id, sessionId));
  const name = member.user.name;
  if (status === "missed") return { ok: true, message: `Marked ${first(name)}'s session as missed` };

  const plan = await db.query.dietPlans.findFirst({
    where: and(eq(dietPlans.memberId, row.memberId), eq(dietPlans.active, true)),
    orderBy: desc(dietPlans.id),
  });
  const id = await sendNow(db, {
    recipientUserId: member.user.id,
    type: "diet_post",
    dedupeKey: `diet_post:${sessionId}`,
    scheduledFor: now,
    body: msg.dietPost(name, plan?.postWorkoutNote),
    meta: { sessionId },
  });
  return id
    ? { ok: true, message: `Diet follow-up sent to ${name} on WhatsApp` }
    : { ok: true, message: `Session marked done. ${first(name)} already got the diet follow-up.` };
}

/* ---------------- Client: diet ---------------- */

export type MealInput = { label: string; timeOfDay: string; description: string; kcal: number | null; protein: number | null };
export type DietInput = {
  title: string; kcalTarget: number | null; proteinTarget: number | null; notes: string | null; postWorkoutNote: string | null; meals: MealInput[];
};

export async function saveDietOp(db: DB, trainerId: number, memberId: number, d: DietInput): Promise<Result> {
  const own = await ownMember(db, trainerId, memberId);
  if (!own) return { ok: false, message: "This client isn't on your list." };
  if (!d.title.trim()) return { ok: false, message: "Give the diet plan a title." };
  const meals = d.meals.filter((m) => m.label.trim() || m.description.trim());
  if (meals.some((m) => !m.label.trim() || !m.description.trim() || !/^\d{2}:\d{2}$/.test(m.timeOfDay))) {
    return { ok: false, message: "Each meal needs a name, a time and what to eat." };
  }

  const values = {
    title: d.title.trim(), kcalTarget: d.kcalTarget, proteinTarget: d.proteinTarget,
    notes: d.notes?.trim() || null, postWorkoutNote: d.postWorkoutNote?.trim() || null,
  };
  let plan = await db.query.dietPlans.findFirst({
    where: and(eq(dietPlans.memberId, memberId), eq(dietPlans.active, true)),
    orderBy: desc(dietPlans.id),
  });
  if (plan) {
    await db.update(dietPlans).set({ ...values, trainerId }).where(eq(dietPlans.id, plan.id));
  } else {
    [plan] = await db.insert(dietPlans).values({ ...values, memberId, trainerId, active: true }).returning();
  }
  await db.delete(dietMeals).where(eq(dietMeals.dietPlanId, plan.id));
  if (meals.length) {
    await db.insert(dietMeals).values(meals.map((m) => ({
      dietPlanId: plan!.id, label: m.label.trim(), timeOfDay: m.timeOfDay, description: m.description.trim(), kcal: m.kcal, protein: m.protein,
    })));
  }
  return { ok: true, message: `Diet plan saved for ${first(own.user.name)}` };
}

/* ---------------- Client: notes ---------------- */

export async function addNoteOp(db: DB, trainerId: number, memberId: number, note: string): Promise<Result> {
  const own = await ownMember(db, trainerId, memberId);
  if (!own) return { ok: false, message: "This client isn't on your list." };
  const text = note.trim();
  if (!text) return { ok: false, message: "Write a note first." };
  const [last] = await db
    .select({ id: ptSessions.id, notes: ptSessions.notes })
    .from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(eq(ptSchedules.memberId, memberId), eq(ptSessions.status, "done")))
    .orderBy(desc(ptSessions.scheduledAt))
    .limit(1);
  if (!last) return { ok: false, message: "No finished session yet to add a note to." };
  await db.update(ptSessions).set({ notes: last.notes ? `${last.notes}\n${text}` : text }).where(eq(ptSessions.id, last.id));
  return { ok: true, message: `Note saved to ${first(own.user.name)}'s last session` };
}

/* ---------------- Plans ---------------- */

export type ExerciseInput = { id: number | null; exercise: string; sets: number | null; reps: string | null; videoId: number | null };

async function ensurePlan(db: DB, trainerId: number, memberId: number, week: string) {
  await db.insert(workoutPlans).values({ memberId, trainerId, weekStart: week }).onConflictDoNothing();
  const plan = await db.query.workoutPlans.findFirst({ where: and(eq(workoutPlans.memberId, memberId), eq(workoutPlans.weekStart, week)) });
  return plan!;
}

export async function saveDayOp(
  db: DB, trainerId: number, memberId: number, week: string, day: number, title: string, rows: ExerciseInput[],
): Promise<Result> {
  const own = await ownMember(db, trainerId, memberId);
  if (!own) return { ok: false, message: "This client isn't on your list." };
  if (!(day >= 1 && day <= 7) || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return { ok: false, message: "That day isn't valid." };
  const plan = await ensurePlan(db, trainerId, memberId, week);
  const existing = await db.select().from(workoutItems).where(and(eq(workoutItems.workoutPlanId, plan.id), eq(workoutItems.dayOfWeek, day)));
  const doneById = new Map(existing.map((e) => [e.id, e.done]));

  const t = title.trim() || null;
  let items = rows.filter((r) => r.exercise.trim());
  // A titled day with no exercises (e.g. "Rest") is stored as a single item so the title survives.
  if (!items.length && t) items = [{ id: null, exercise: /rest/i.test(t) ? "Rest day" : t, sets: null, reps: null, videoId: null }];

  await db.delete(workoutItems).where(and(eq(workoutItems.workoutPlanId, plan.id), eq(workoutItems.dayOfWeek, day)));
  if (items.length) {
    await db.insert(workoutItems).values(items.map((r, i) => ({
      workoutPlanId: plan.id, dayOfWeek: day, dayTitle: t, exercise: r.exercise.trim(), sets: r.sets, reps: r.reps?.trim() || null,
      videoId: r.videoId, done: r.id ? doneById.get(r.id) ?? false : false, sort: i,
    })));
  }
  const names = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return { ok: true, message: `${names[day]} saved for ${first(own.user.name)}` };
}

export async function copyLastWeekOp(db: DB, trainerId: number, memberId: number, week: string): Promise<Result> {
  const own = await ownMember(db, trainerId, memberId);
  if (!own) return { ok: false, message: "This client isn't on your list." };
  const prev = await db.query.workoutPlans.findFirst({
    where: and(eq(workoutPlans.memberId, memberId), eq(workoutPlans.weekStart, addDays(week, -7))),
  });
  const src = prev
    ? await db.select().from(workoutItems).where(eq(workoutItems.workoutPlanId, prev.id)).orderBy(asc(workoutItems.dayOfWeek), asc(workoutItems.sort))
    : [];
  if (!src.length) return { ok: false, message: "Last week has no plan to copy." };
  const plan = await ensurePlan(db, trainerId, memberId, week);
  await db.delete(workoutItems).where(eq(workoutItems.workoutPlanId, plan.id));
  await db.insert(workoutItems).values(src.map((s) => ({
    workoutPlanId: plan.id, dayOfWeek: s.dayOfWeek, dayTitle: s.dayTitle, exercise: s.exercise, sets: s.sets, reps: s.reps,
    videoId: s.videoId, done: false, sort: s.sort,
  })));
  return { ok: true, message: `Copied last week's plan for ${first(own.user.name)}` };
}

export async function setVideosOp(db: DB, trainerId: number, memberId: number, videoIds: number[], now: Date): Promise<Result> {
  const own = await ownMember(db, trainerId, memberId);
  if (!own) return { ok: false, message: "This client isn't on your list." };
  const want = new Set(videoIds.filter((n) => Number.isFinite(n)));
  const have = await db.select().from(videoAssignments).where(eq(videoAssignments.memberId, memberId));
  const remove = have.filter((h) => !want.has(h.videoId)).map((h) => h.id);
  const haveIds = new Set(have.map((h) => h.videoId));
  const add = [...want].filter((v) => !haveIds.has(v));
  if (remove.length) await db.delete(videoAssignments).where(inArray(videoAssignments.id, remove));
  if (add.length) {
    await db.insert(videoAssignments)
      .values(add.map((videoId) => ({ videoId, memberId, trainerId, assignedAt: now })))
      .onConflictDoNothing();
  }
  const n = want.size;
  return { ok: true, message: `${n} ${n === 1 ? "video" : "videos"} assigned to ${first(own.user.name)}` };
}

/* ---------------- Reviews ---------------- */

export async function reviewOp(db: DB, trainerId: number, trainerName: string, entryId: number, feedback: string, now: Date): Promise<Result> {
  const text = feedback.trim();
  if (!text) return { ok: false, message: "Write some feedback first." };
  const entry = await db.query.progressEntries.findFirst({ where: eq(progressEntries.id, entryId) });
  if (!entry) return { ok: false, message: "Check-in not found." };
  const own = await ownMember(db, trainerId, entry.memberId);
  if (!own) return { ok: false, message: "This client isn't on your list." };
  await db.update(progressEntries).set({ trainerFeedback: text, reviewedAt: now }).where(eq(progressEntries.id, entryId));
  await sendNow(db, {
    recipientUserId: own.user.id,
    type: "progress_feedback",
    scheduledFor: now,
    body: `${first(trainerName)} reviewed your check-in: ${text}`,
    meta: { progressEntryId: entryId },
  });
  return { ok: true, message: `Feedback sent to ${first(own.user.name)} on WhatsApp` };
}
