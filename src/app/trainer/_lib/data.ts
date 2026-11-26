import "server-only";
import { and, asc, desc, eq, gte, inArray, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import type { DB } from "@/db";
import { members, packages, payments, progressEntries, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { getActing } from "@/lib/acting";
import { DAY_NAMES, dayOf, diffDays, fmtDay, fmtTime, timeOf, weekday } from "@/lib/dates";

/** The trainer whose app is shown (self, or the owner's "View as" pick). Use in every trainer page and action. */
export async function getTrainerCtx(db: DB) {
  const acting = await getActing(db, "trainer");
  const trainer = await db.query.trainers.findFirst({ where: eq(trainers.userId, acting.userId) });
  if (!trainer) redirect("/login");
  return { acting, trainer, firstName: acting.name.split(" ")[0] };
}

export type FeeStatus = { kind: "paid" | "due" | "overdue"; label: string; cls: string };

export function feeStatus(open: { status: string; dueDate: string } | undefined, today: string): FeeStatus {
  if (!open) return { kind: "paid", label: "Paid", cls: "b-paid" };
  if (open.status === "overdue" || open.dueDate < today) {
    const d = diffDays(open.dueDate, today);
    return { kind: "overdue", label: `Overdue · ${d} ${d === 1 ? "day" : "days"}`, cls: "b-over" };
  }
  if (open.dueDate === today) return { kind: "due", label: "Due today", cls: "b-pend" };
  return { kind: "paid", label: "Paid", cls: "b-paid" };
}

/** "Mon/Wed/Fri · 7:00 pm" */
export function scheduleLabel(days: number[], startTime: string) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const sorted = [...days].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return `${sorted.map((d) => DAY_NAMES[d]).join("/")} · ${fmtTime(startTime)}`;
}

export type ClientRow = Awaited<ReturnType<typeof listClients>>[number];

/** All members this trainer coaches (PT members and online clients) with fee status, next session and last check-in. */
export async function listClients(db: DB, trainerId: number, today: string, now: Date) {
  const rows = await db
    .select({ member: members, name: users.name, pkgName: packages.name, pkgPrice: packages.price })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(eq(members.trainerId, trainerId))
    .orderBy(asc(users.name));
  const ids = rows.map((r) => r.member.id);
  if (!ids.length) return [];

  const open = await db
    .select({ memberId: payments.memberId, status: payments.status, dueDate: payments.dueDate })
    .from(payments)
    .where(and(inArray(payments.memberId, ids), ne(payments.status, "paid")))
    .orderBy(asc(payments.dueDate));
  const schedules = await db.select().from(ptSchedules).where(and(inArray(ptSchedules.memberId, ids), eq(ptSchedules.active, true)));
  const upcoming = await db
    .select({ memberId: ptSchedules.memberId, at: ptSessions.scheduledAt })
    .from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(inArray(ptSchedules.memberId, ids), eq(ptSessions.status, "scheduled"), gte(ptSessions.scheduledAt, now)))
    .orderBy(asc(ptSessions.scheduledAt));
  const checkins = await db
    .select({ memberId: progressEntries.memberId, weekStart: progressEntries.weekStart, createdAt: progressEntries.createdAt, reviewedAt: progressEntries.reviewedAt })
    .from(progressEntries)
    .where(inArray(progressEntries.memberId, ids))
    .orderBy(desc(progressEntries.createdAt));

  return rows.map((r) => {
    const id = r.member.id;
    const sched = schedules.find((s) => s.memberId === id);
    const last = checkins.find((c) => c.memberId === id);
    return {
      ...r,
      fee: feeStatus(open.find((o) => o.memberId === id), today),
      schedule: sched ?? null,
      nextSession: upcoming.find((u) => u.memberId === id)?.at ?? null,
      lastCheckin: last ?? null,
      toReview: checkins.filter((c) => c.memberId === id && !c.reviewedAt).length,
    };
  });
}

/** "Today 7:00 pm", "Tomorrow 6:00 pm", "Fri 27 Nov 7:00 pm" */
export function fmtWhen(d: Date, today: string) {
  const day = dayOf(d);
  const label = day === today ? "Today" : diffDays(today, day) === 1 ? "Tomorrow" : `${DAY_NAMES[weekday(day)]} ${fmtDay(day)}`;
  return `${label} ${fmtTime(timeOf(d))}`;
}
