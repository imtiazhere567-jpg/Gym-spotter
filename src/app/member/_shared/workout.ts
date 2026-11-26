import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { progressEntries, workoutItems, workoutPlans } from "@/db/schema";
import { weekday } from "@/lib/dates";

/** 1 = Mon … 7 = Sun (workout_items.day_of_week) for a day. */
export function isoDay(day: string): number {
  const w = weekday(day);
  return w === 0 ? 7 : w;
}

/** The member's workout plan for the week starting on monday, with its items in order. */
export async function weekPlan(db: DB, memberId: number, monday: string) {
  const plan = await db.query.workoutPlans.findFirst({ where: and(eq(workoutPlans.memberId, memberId), eq(workoutPlans.weekStart, monday)) });
  if (!plan) return null;
  const items = await db.select().from(workoutItems).where(eq(workoutItems.workoutPlanId, plan.id)).orderBy(asc(workoutItems.dayOfWeek), asc(workoutItems.sort), asc(workoutItems.id));
  return { plan, items };
}

export type WorkoutItem = typeof workoutItems.$inferSelect;

/** A rest day has only items without sets/reps (or a title of "Rest"). */
export function isRestDay(items: WorkoutItem[]): boolean {
  return items.length === 0 || items.every((i) => i.sets == null && i.reps == null) || /^rest/i.test(items[0]?.dayTitle ?? "");
}

export async function progressList(db: DB, memberId: number) {
  return db.select().from(progressEntries).where(eq(progressEntries.memberId, memberId)).orderBy(asc(progressEntries.weekStart));
}

export async function latestProgress(db: DB, memberId: number) {
  return db.query.progressEntries.findFirst({ where: eq(progressEntries.memberId, memberId), orderBy: [desc(progressEntries.weekStart)] });
}
