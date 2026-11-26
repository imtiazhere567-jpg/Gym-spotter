import "server-only";
import { and, asc, desc, eq, gte, lt } from "drizzle-orm";
import type { DB } from "@/db";
import { dietMeals, dietPlans, ptSchedules, ptSessions } from "@/db/schema";

const cols = {
  id: ptSessions.id, scheduledAt: ptSessions.scheduledAt, status: ptSessions.status, focus: ptSessions.focus, notes: ptSessions.notes,
  durationMin: ptSchedules.durationMin, scheduleFocus: ptSchedules.focus,
};

/** The member's PT sessions in [from, to). */
export async function sessionsBetween(db: DB, memberId: number, from: Date, to: Date) {
  return db.select(cols).from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(eq(ptSchedules.memberId, memberId), gte(ptSessions.scheduledAt, from), lt(ptSessions.scheduledAt, to)))
    .orderBy(asc(ptSessions.scheduledAt));
}

/** Scheduled sessions that haven't ended yet (a session counts as "next" until it finishes). */
export async function upcomingSessions(db: DB, memberId: number, now: Date, limit: number) {
  const rows = await db.select(cols).from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(eq(ptSchedules.memberId, memberId), eq(ptSessions.status, "scheduled"), gte(ptSessions.scheduledAt, new Date(now.getTime() - 3 * 3600 * 1000))))
    .orderBy(asc(ptSessions.scheduledAt)).limit(limit + 3);
  return rows.filter((r) => r.scheduledAt.getTime() + r.durationMin * 60000 > now.getTime()).slice(0, limit);
}

/** Past sessions (done / missed / cancelled), newest first. */
export async function pastSessions(db: DB, memberId: number, now: Date, limit: number) {
  const rows = await db.select(cols).from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(eq(ptSchedules.memberId, memberId), lt(ptSessions.scheduledAt, now)))
    .orderBy(desc(ptSessions.scheduledAt)).limit(limit + 2);
  return rows.filter((r) => r.status !== "scheduled").slice(0, limit);
}

export async function activeSchedule(db: DB, memberId: number) {
  return db.query.ptSchedules.findFirst({ where: and(eq(ptSchedules.memberId, memberId), eq(ptSchedules.active, true)) });
}

export async function activeDiet(db: DB, memberId: number) {
  const plan = await db.query.dietPlans.findFirst({ where: and(eq(dietPlans.memberId, memberId), eq(dietPlans.active, true)), orderBy: (t, { desc }) => [desc(t.id)] });
  if (!plan) return null;
  const meals = await db.select().from(dietMeals).where(eq(dietMeals.dietPlanId, plan.id)).orderBy(asc(dietMeals.timeOfDay), asc(dietMeals.id));
  return { plan, meals };
}
