import "server-only";
import { and, eq, gte, inArray, lt, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { DB } from "@/db";
import {
  dietMeals, dietPlans, members, notifications, packages, payments, ptSchedules, ptSessions, trainers, users,
} from "@/db/schema";
import { refreshFeeStatuses } from "./fees";
import { deliverDue } from "./notify";
import { links, msg } from "./messages";
import { addDays, at, dayOf, diffDays, timeOf, weekday } from "./dates";
import { getSettings } from "./settings";

export type SchedulerResult = { queued: number; sent: number };

const HOUR = 60 * 60 * 1000;
const MIN = 60 * 1000;
/** Time-of-day reminders (PT, trainer, diet) are only created if due in (now − 3h, now]: a late meal or session reminder is never sent. */
const WINDOW_MS = 3 * HOUR;
/** Fee reminders look back a little further (2 days) so a missed daily cron still catches them. */
const FEE_WINDOW_MS = 48 * HOUR;
/** PT sessions are kept generated this many days ahead. */
const SESSION_DAYS_AHEAD = 14;

type Candidate = typeof notifications.$inferInsert & { dedupeKey: string };

/**
 * The reminder engine. Idempotent: safe to run any number of times (dedupe keys in lib/notify.ts).
 * 1. Fee statuses refreshed, PT sessions kept 14 days ahead, finished sessions marked done.
 * 2. Every reminder whose time falls in the look-back window and is ≤ now is queued (once per dedupe key).
 * 3. Everything queued and due is delivered.
 */
export async function runScheduler(db: DB, now: Date): Promise<SchedulerResult> {
  const today = dayOf(now);
  await refreshFeeStatuses(db, today, true);
  const { reminders: rem, pt: ptCfg } = await getSettings(db, ["reminders", "pt"]);

  const winStart = new Date(now.getTime() - WINDOW_MS);
  const feeStart = new Date(now.getTime() - FEE_WINDOW_MS);
  const inWin = (t: Date) => t > winStart && t <= now;
  const inFeeWin = (t: Date) => t > feeStart && t <= now;
  const daysBetween = (from: Date) => {
    const out: string[] = [];
    for (let d = dayOf(from); d <= today; d = addDays(d, 1)) out.push(d);
    return out;
  };
  const winDays = daysBetween(winStart);
  const feeDays = daysBetween(feeStart);

  const out: Candidate[] = [];
  const add = (c: Omit<Candidate, "scheduledFor"> & { scheduledFor: Date }) => out.push(c);

  // ---------- PT sessions: generate ahead, auto-complete finished ones ----------
  const schedules = await db.select().from(ptSchedules).where(eq(ptSchedules.active, true));
  const genRows: (typeof ptSessions.$inferInsert)[] = [];
  for (const s of schedules) {
    for (let d = winDays[0]; d <= addDays(today, SESSION_DAYS_AHEAD); d = addDays(d, 1)) {
      if (s.days.includes(weekday(d))) genRows.push({ scheduleId: s.id, scheduledAt: at(d, s.startTime), status: "scheduled", focus: s.focus });
    }
  }
  for (let i = 0; i < genRows.length; i += 200) {
    await db.insert(ptSessions).values(genRows.slice(i, i + 200)).onConflictDoNothing({ target: [ptSessions.scheduleId, ptSessions.scheduledAt] });
  }

  const pending = await db
    .select({ id: ptSessions.id, at: ptSessions.scheduledAt, dur: ptSchedules.durationMin })
    .from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(eq(ptSessions.status, "scheduled"), lt(ptSessions.scheduledAt, now)));
  const finished = pending.filter((p) => p.at.getTime() + p.dur * MIN <= now.getTime()).map((p) => p.id);
  if (finished.length) await db.update(ptSessions).set({ status: "done" }).where(inArray(ptSessions.id, finished));

  // Sessions around the window (yesterday … tomorrow), with member + trainer details.
  const memberUser = alias(users, "member_user");
  const trainerUser = alias(users, "trainer_user");
  const sessions = await db
    .select({
      id: ptSessions.id, at: ptSessions.scheduledAt, status: ptSessions.status, focus: ptSessions.focus, dur: ptSchedules.durationMin,
      memberId: members.id, memberUserId: memberUser.id, memberName: memberUser.name,
      trainerUserId: trainerUser.id, trainerName: trainerUser.name,
    })
    .from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .innerJoin(members, eq(members.id, ptSchedules.memberId))
    .innerJoin(memberUser, eq(memberUser.id, members.userId))
    .innerJoin(trainers, eq(trainers.id, ptSchedules.trainerId))
    .innerJoin(trainerUser, eq(trainerUser.id, trainers.userId))
    .where(and(
      gte(ptSessions.scheduledAt, at(addDays(winDays[0], -1))),
      lt(ptSessions.scheduledAt, at(addDays(today, 2))),
      ne(ptSessions.status, "cancelled"),
    ));

  // Active diet plans (post-workout note + meal reminders).
  const plans = await db
    .select({ planId: dietPlans.id, memberId: dietPlans.memberId, note: dietPlans.postWorkoutNote, userId: members.userId, type: members.type })
    .from(dietPlans)
    .innerJoin(members, eq(members.id, dietPlans.memberId))
    .where(and(eq(dietPlans.active, true), ne(members.status, "frozen")));
  const noteByMember = new Map(plans.map((p) => [p.memberId, p.note]));

  for (const s of sessions) {
    const time = timeOf(s.at);
    const pt1h = new Date(s.at.getTime() - ptCfg.leadMinutes * MIN);
    if (inWin(pt1h)) {
      add({ recipientUserId: s.memberUserId, type: "pt_1h", dedupeKey: `pt_1h:${s.id}`, scheduledFor: pt1h,
        body: msg.pt1h(time, s.trainerName, ptCfg.leadMinutes), meta: { sessionId: s.id, trainer: s.trainerName, time, focus: s.focus, push: true, link: links.app("/member/schedule", "See your session in the app") } });
    }
    const tr = new Date(s.at.getTime() - ptCfg.trainerLeadMinutes * MIN);
    if (inWin(tr)) {
      add({ recipientUserId: s.trainerUserId, type: "trainer_session", dedupeKey: `trainer_session:${s.id}`, scheduledFor: tr,
        body: msg.trainerSession(time, s.memberName, s.focus), meta: { sessionId: s.id, member: s.memberName, time, focus: s.focus } });
    }
    const post = new Date(s.at.getTime() + (s.dur + ptCfg.dietAfterMinutes) * MIN);
    if (ptCfg.dietFollowUp && s.status === "done" && inWin(post)) {
      add({ recipientUserId: s.memberUserId, type: "diet_post", dedupeKey: `diet_post:${s.id}`, scheduledFor: post,
        body: msg.dietPost(s.memberName, noteByMember.get(s.memberId)), meta: { sessionId: s.id, push: true, link: links.app("/member/diet", "Open your diet checklist") } });
    }
  }

  // Trainer day plan at 07:00.
  const trainerUsers = await db.select({ id: users.id }).from(users).where(eq(users.role, "trainer"));
  for (const d of winDays) {
    const when = at(d, "07:00");
    if (!inWin(when)) continue;
    for (const t of trainerUsers) {
      const items = sessions
        .filter((s) => s.trainerUserId === t.id && dayOf(s.at) === d && s.status !== "missed")
        .sort((a, b) => a.at.getTime() - b.at.getTime())
        .map((s) => ({ time: timeOf(s.at), member: s.memberName }));
      add({ recipientUserId: t.id, type: "trainer_day", dedupeKey: `trainer_day:${t.id}:${d}`, scheduledFor: when,
        body: msg.trainerDay(items), meta: { day: d, sessions: items.length } });
    }
  }

  // Diet meal reminders.
  if (plans.length && ptCfg.mealReminders) {
    const meals = await db.select().from(dietMeals).where(inArray(dietMeals.dietPlanId, plans.map((p) => p.planId)));
    const userByPlan = new Map(plans.map((p) => [p.planId, p.userId]));
    const typeByPlan = new Map(plans.map((p) => [p.planId, p.type]));
    for (const m of meals) {
      for (const d of winDays) {
        const when = at(d, m.timeOfDay);
        if (!inWin(when)) continue;
        add({ recipientUserId: userByPlan.get(m.dietPlanId)!, type: "diet_meal", dedupeKey: `diet_meal:${m.id}:${d}`, scheduledFor: when,
          body: msg.dietMeal(m.label, m.description),
          meta: { mealId: m.id, push: true, ...(typeByPlan.get(m.dietPlanId) === "offline" ? { link: links.app("/member/diet", "Open your diet checklist") } : {}) } });
      }
    }
  }

  // ---------- Fees ----------
  const open = await db
    .select({
      id: payments.id, amount: payments.amount, due: payments.dueDate, userId: users.id, name: users.name,
      pkg: packages.name, duration: packages.duration,
    })
    .from(payments)
    .innerJoin(members, eq(members.id, payments.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(and(inArray(payments.status, ["pending", "overdue"]), ne(members.status, "frozen")));

  for (const p of open) {
    const meta = { paymentId: p.id, cta: "pay", link: links.bill(p.id, p.amount) };
    // Before the due date: one reminder per chosen day (3 days keeps its original key).
    for (const n of rem.beforeDays) {
      const when = at(addDays(p.due, -n), rem.sendTime);
      if (inFeeWin(when)) {
        add({ recipientUserId: p.userId, type: n === 3 ? "fee_3day" : "fee_before", dedupeKey: n === 3 ? `fee_3day:${p.id}` : `fee_${n}day:${p.id}`, scheduledFor: when,
          body: msg.fee3day(p.name, p.pkg, p.amount, p.due, n), meta: { paymentId: p.id, daysBefore: n } });
      }
    }
    const dueAt = at(p.due, rem.sendTime);
    if (rem.dueDay && inFeeWin(dueAt)) {
      add({ recipientUserId: p.userId, type: "fee_due", dedupeKey: `fee_due:${p.id}`, scheduledFor: dueAt,
        body: msg.feeDue(p.name, p.amount), meta });
    }
    for (const d of feeDays) {
      const late = diffDays(p.due, d) - rem.graceDays;
      const when = at(d, rem.sendTime);
      if (rem.overdue && late > 0 && late % rem.overdueEvery === 0 && inFeeWin(when)) {
        add({ recipientUserId: p.userId, type: "fee_overdue", dedupeKey: `fee_overdue:${p.id}:${d}`, scheduledFor: when,
          body: msg.feeOverdue(p.name, p.amount, p.due), meta });
      }
    }
    if (p.duration === "quarterly" || p.duration === "yearly") {
      const exp = at(addDays(p.due, -7), rem.sendTime);
      if (inFeeWin(exp)) {
        add({ recipientUserId: p.userId, type: "expiry", dedupeKey: `expiry:${p.id}`, scheduledFor: exp,
          body: msg.expiry(p.name, p.pkg, p.due), meta });
      }
    }
  }

  // ---------- Owner daily summary at 09:00 ----------
  const owners = await db.select({ id: users.id }).from(users).where(eq(users.role, "owner"));
  for (const d of winDays) {
    const when = at(d, rem.summaryTime);
    if (!inWin(when) || owners.length === 0) continue;
    const dueToday = open.filter((p) => p.due === d);
    const over = open.filter((p) => p.due < d);
    const sum = (a: typeof open) => a.reduce((x, p) => x + p.amount, 0);
    const sessionsToday = sessions.filter((s) => dayOf(s.at) === d).length;
    const body = msg.ownerSummary(dueToday.length, sum(dueToday), over.length, sum(over), sessionsToday);
    owners.forEach((o, i) => {
      // Dedupe key format is per day (one owner in the demo); extra owners get a suffixed key.
      add({ recipientUserId: o.id, type: "owner_summary", dedupeKey: i === 0 ? `owner_summary:${d}` : `owner_summary:${d}:${o.id}`,
        scheduledFor: when, body, meta: { day: d } });
    });
  }

  // ---------- Queue (skip keys that already exist), then deliver ----------
  const queued = await insertNew(db, out);
  const sent = await deliverDue(db, now);
  return { queued, sent };
}

async function insertNew(db: DB, list: Candidate[]): Promise<number> {
  const unique = new Map<string, Candidate>();
  for (const c of list) if (!unique.has(c.dedupeKey)) unique.set(c.dedupeKey, c);
  const keys = [...unique.keys()];
  const existing = new Set<string>();
  for (let i = 0; i < keys.length; i += 500) {
    const rows = await db.select({ k: notifications.dedupeKey }).from(notifications).where(inArray(notifications.dedupeKey, keys.slice(i, i + 500)));
    for (const r of rows) if (r.k) existing.add(r.k);
  }
  const fresh = [...unique.values()]
    .filter((c) => !existing.has(c.dedupeKey))
    .sort((a, b) => (a.scheduledFor as Date).getTime() - (b.scheduledFor as Date).getTime())
    .map((c) => ({ ...c, status: "queued" as const, direction: "out" as const }));
  let n = 0;
  for (let i = 0; i < fresh.length; i += 100) {
    const rows = await db.insert(notifications).values(fresh.slice(i, i + 100))
      .onConflictDoNothing({ target: notifications.dedupeKey })
      .returning({ id: notifications.id });
    n += rows.length;
  }
  return n;
}

/** Look-back window in hours, for display. */
export const SCHEDULER_WINDOW_HOURS = WINDOW_MS / HOUR;
