import { and, eq, gt } from "drizzle-orm";
import type { DB } from "@/db";
import { ptSchedules, ptSessions } from "@/db/schema";
import { addDays, at, dayOf, weekday } from "@/lib/dates";

/**
 * Create pt_sessions for a schedule over the next `days` days (from now's calendar day), skipping
 * moments already in the past. Safe to run repeatedly: (schedule_id, scheduled_at) is unique.
 * Returns how many new sessions were inserted.
 */
export async function generateSessions(db: DB, scheduleId: number, now: Date, days = 14): Promise<number> {
  const sch = await db.query.ptSchedules.findFirst({ where: eq(ptSchedules.id, scheduleId) });
  if (!sch || !sch.active) return 0;
  const today = dayOf(now);
  const rows: (typeof ptSessions.$inferInsert)[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(today, i);
    if (!sch.days.includes(weekday(d))) continue;
    const when = at(d, sch.startTime);
    if (when.getTime() <= now.getTime()) continue;
    rows.push({ scheduleId: sch.id, scheduledAt: when, status: "scheduled", focus: sch.focus });
  }
  if (!rows.length) return 0;
  const out = await db
    .insert(ptSessions)
    .values(rows)
    .onConflictDoNothing({ target: [ptSessions.scheduleId, ptSessions.scheduledAt] })
    .returning({ id: ptSessions.id });
  return out.length;
}

/** Cancel a schedule's upcoming sessions (past ones stay as history). */
export async function cancelUpcoming(db: DB, scheduleId: number, now: Date): Promise<number> {
  const out = await db
    .update(ptSessions)
    .set({ status: "cancelled" })
    .where(and(eq(ptSessions.scheduleId, scheduleId), eq(ptSessions.status, "scheduled"), gt(ptSessions.scheduledAt, now)))
    .returning({ id: ptSessions.id });
  return out.length;
}
