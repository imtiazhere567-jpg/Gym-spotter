import "server-only";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { members, progressEntries, trainers, users, workoutItems, workoutPlans } from "@/db/schema";
import { mondayOf, dayOf } from "@/lib/dates";
import { markPaid, openPayment, type PaidResult } from "@/lib/fees";
import { sendNow } from "@/lib/notify";

/* Business logic behind the member/client server actions. Takes the db and the resolved member,
   so it can be tested against an in-memory PGlite (see scripts/member-client-check.ts). */

/** Demo checkout: pay the member's open fee online. */
export async function payOpenFee(db: DB, memberId: number, now: Date): Promise<PaidResult | null> {
  const p = await openPayment(db, memberId);
  if (!p) return null;
  const providerRef = "DEMO-" + Math.random().toString(36).slice(2, 10).toUpperCase();
  return markPaid(db, p.id, { method: "online", byUserId: null, now, providerRef });
}

/** Tick or untick one exercise. Only items in this member's own plans can change. */
export async function setWorkoutItemDone(db: DB, memberId: number, itemId: number, done: boolean): Promise<boolean> {
  const [row] = await db
    .select({ id: workoutItems.id })
    .from(workoutItems)
    .innerJoin(workoutPlans, eq(workoutPlans.id, workoutItems.workoutPlanId))
    .where(and(eq(workoutItems.id, itemId), eq(workoutPlans.memberId, memberId)));
  if (!row) return false;
  await db.update(workoutItems).set({ done }).where(eq(workoutItems.id, itemId));
  return true;
}

export type CheckInInput = { weightKg: number; note: string | null; photos: string[] };

/** One check-in per week (week of mondayOf(today)): updates this week's entry if it exists. Tells the coach on WhatsApp. */
export async function saveCheckIn(db: DB, memberId: number, input: CheckInInput, now: Date) {
  const member = await db.query.members.findFirst({ where: eq(members.id, memberId) });
  if (!member) throw new Error("Member not found");
  const weekStart = mondayOf(dayOf(now));
  const existing = await db.query.progressEntries.findFirst({
    where: and(eq(progressEntries.memberId, memberId), eq(progressEntries.weekStart, weekStart)),
  });
  let id: number;
  if (existing) {
    await db
      .update(progressEntries)
      .set({
        weightKg: input.weightKg,
        clientNote: input.note,
        photoUrls: input.photos.length ? input.photos : existing.photoUrls,
        createdAt: now,
      })
      .where(eq(progressEntries.id, existing.id));
    id = existing.id;
  } else {
    const [row] = await db
      .insert(progressEntries)
      .values({ memberId, weekStart, weightKg: input.weightKg, clientNote: input.note, photoUrls: input.photos, createdAt: now })
      .returning({ id: progressEntries.id });
    id = row.id;
  }

  let notified = false;
  if (member.trainerId) {
    const t = await db.query.trainers.findFirst({ where: eq(trainers.id, member.trainerId) });
    const u = await db.query.users.findFirst({ where: eq(users.id, member.userId) });
    if (t && u) {
      const first = u.name.split(" ")[0];
      await sendNow(db, {
        recipientUserId: t.userId,
        type: "checkin",
        scheduledFor: now,
        body: `${first} posted a weekly check-in: ${input.weightKg.toFixed(1)} lb${input.photos.length ? ` and ${input.photos.length} photo${input.photos.length > 1 ? "s" : ""}` : ""}. Review it in your Spotter app.`,
        meta: { progressEntryId: id, memberId },
      });
      notified = true;
    }
  }
  return { id, weekStart, updated: !!existing, notified };
}
