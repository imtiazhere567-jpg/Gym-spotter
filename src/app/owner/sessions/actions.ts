"use server";
import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { members, ptSchedules, trainers, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { requireRole } from "@/lib/session";
import { sendNow } from "@/lib/notify";
import { DAY_NAMES, fmtTime } from "@/lib/dates";
import { cancelUpcoming, generateSessions } from "./generate";

export type FormState = { ok?: boolean; message?: string; error?: string; nonce?: number };

export async function addScheduleAction(_: FormState, form: FormData): Promise<FormState> {
  await requireRole("owner");
  const memberId = Number(form.get("memberId"));
  const trainerId = Number(form.get("trainerId"));
  const days = [...new Set(form.getAll("days").map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  const time = String(form.get("time") ?? "");
  const focus = String(form.get("focus") ?? "").trim().slice(0, 60) || null;
  const durationMin = Number(form.get("duration") ?? 60);

  if (!memberId) return { error: "Pick a member." };
  if (!trainerId) return { error: "Pick a trainer." };
  if (!days.length) return { error: "Tick at least one training day." };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: "Enter a start time, for example 19:00." };
  if (!Number.isInteger(durationMin) || durationMin < 15 || durationMin > 180) return { error: "Session length should be between 15 and 180 minutes." };

  const db = await getDb();
  const [m] = await db.select({ id: members.id, type: members.type, name: users.name }).from(members).innerJoin(users, eq(users.id, members.userId)).where(eq(members.id, memberId)).limit(1);
  if (!m) return { error: "That member doesn't exist." };
  if (m.type !== "offline") return { error: "PT schedules are for gym (offline) members. Online clients are coached remotely." };
  const t = await db.query.trainers.findFirst({ where: eq(trainers.id, trainerId) });
  if (!t) return { error: "That trainer doesn't exist." };

  const [sch] = await db.insert(ptSchedules).values({ memberId, trainerId, days, startTime: time, durationMin, focus, active: true }).returning();
  await db.update(members).set({ hasPt: true, trainerId }).where(eq(members.id, memberId));
  const created = await generateSessions(db, sch.id, await getNow(db), 14);

  revalidatePath("/", "layout");
  return { ok: true, nonce: Date.now(), message: `PT schedule added for ${m.name} · ${created} session${created === 1 ? "" : "s"} booked for the next 2 weeks` };
}

export async function deactivateScheduleAction(scheduleId: number): Promise<{ ok: boolean; message: string }> {
  await requireRole("owner");
  const db = await getDb();
  const sch = await db.query.ptSchedules.findFirst({ where: eq(ptSchedules.id, scheduleId) });
  if (!sch) return { ok: false, message: "That schedule no longer exists." };
  if (!sch.active) return { ok: true, message: "This schedule is already inactive." };

  await db.update(ptSchedules).set({ active: false }).where(eq(ptSchedules.id, scheduleId));
  const cancelled = await cancelUpcoming(db, scheduleId, await getNow(db));
  const others = await db.query.ptSchedules.findFirst({
    where: and(eq(ptSchedules.memberId, sch.memberId), eq(ptSchedules.active, true), ne(ptSchedules.id, scheduleId)),
  });
  if (!others) await db.update(members).set({ hasPt: false }).where(eq(members.id, sch.memberId));

  // WhatsApp: the member, and the trainer
  const now = await getNow(db);
  const m = await db.query.members.findFirst({ where: eq(members.id, sch.memberId) });
  const mu = m ? await db.query.users.findFirst({ where: eq(users.id, m.userId) }) : undefined;
  const tr = await db.query.trainers.findFirst({ where: eq(trainers.id, sch.trainerId) });
  const tu = tr ? await db.query.users.findFirst({ where: eq(users.id, tr.userId) }) : undefined;
  const when = `${[...sch.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_NAMES[d]).join("/")} at ${fmtTime(sch.startTime)}`;
  if (mu) {
    await sendNow(db, {
      recipientUserId: mu.id, type: "pt_stopped", scheduledFor: now, meta: { scheduleId },
      body: `Hi ${mu.name.split(" ")[0]}, your personal training sessions with ${tu?.name.split(" ")[0] ?? "your trainer"} (${when}) have been stopped${cancelled ? ` and your ${cancelled} upcoming session${cancelled === 1 ? " is" : "s are"} cancelled` : ""}. Your gym membership stays active. Want to restart PT? Just reply or ask at the front desk. – Spotter Fitness`,
    });
  }
  if (tu && mu) {
    await sendNow(db, {
      recipientUserId: tu.id, type: "pt_stopped", scheduledFor: now, meta: { scheduleId },
      body: `${mu.name}'s PT schedule (${when}) has been stopped by the gym. ${cancelled} upcoming session${cancelled === 1 ? "" : "s"} removed from your calendar.`,
    });
  }

  revalidatePath("/", "layout");
  return { ok: true, message: `Schedule stopped · ${cancelled} session${cancelled === 1 ? "" : "s"} cancelled · ${mu?.name.split(" ")[0] ?? "Member"} and the trainer were told on WhatsApp` };
}
