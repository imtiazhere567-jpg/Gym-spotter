import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, lt, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { DB } from "@/db";
import { members, notifications, packages, payments, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { addDays, addMonths, at, dayOf, diffDays, fmtDay, timeOf } from "@/lib/dates";

/* Shared owner-area queries. Pure reads: every function takes the db and the demo "today"/"now"
   (from lib/clock) so nothing here calls new Date() for business logic. */

export type OpenPayment = typeof payments.$inferSelect;

export type MemberRow = {
  id: number;
  userId: number;
  name: string;
  email: string;
  phone: string | null;
  type: "offline" | "online";
  status: "active" | "expired" | "frozen";
  joiningDate: string;
  nextDueDate: string;
  feeAmount: number;
  hasPt: boolean;
  goal: string | null;
  packageId: number;
  packageName: string;
  packageMonths: number;
  trainerId: number | null;
  trainerName: string | null;
  open: OpenPayment | null;
};

/** Every member with user, package, trainer and their open (pending/overdue) payment. Sorted by name. */
export async function listMembers(db: DB): Promise<MemberRow[]> {
  const tu = alias(users, "trainer_user");
  const rows = await db
    .select({
      m: members,
      name: users.name,
      email: users.email,
      phone: users.phone,
      packageName: packages.name,
      packageMonths: packages.months,
      trainerName: tu.name,
    })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .leftJoin(trainers, eq(trainers.id, members.trainerId))
    .leftJoin(tu, eq(tu.id, trainers.userId))
    .orderBy(users.name);

  const open = await db.select().from(payments).where(inArray(payments.status, ["pending", "overdue"]));
  const openBy = new Map<number, OpenPayment>();
  for (const p of open) {
    const cur = openBy.get(p.memberId);
    if (!cur || p.dueDate < cur.dueDate) openBy.set(p.memberId, p);
  }

  return rows.map((r) => ({
    id: r.m.id,
    userId: r.m.userId,
    name: r.name,
    email: r.email,
    phone: r.phone,
    type: r.m.type,
    status: r.m.status,
    joiningDate: r.m.joiningDate,
    nextDueDate: r.m.nextDueDate,
    feeAmount: r.m.feeAmount,
    hasPt: r.m.hasPt,
    goal: r.m.goal,
    packageId: r.m.packageId,
    packageName: r.packageName,
    packageMonths: r.packageMonths,
    trainerId: r.m.trainerId,
    trainerName: r.trainerName ?? null,
    open: openBy.get(r.m.id) ?? null,
  }));
}

/** One member (same shape as listMembers), or null. */
export async function getMember(db: DB, memberId: number): Promise<MemberRow | null> {
  const all = await listMembers(db);
  return all.find((m) => m.id === memberId) ?? null;
}

export type FeeState =
  | { kind: "overdue"; days: number }
  | { kind: "today" }
  | { kind: "soon"; days: number }
  | { kind: "paid" }
  | { kind: "none" };

/** Fee state of a member's open payment relative to today. "soon" = due within 3 days. */
export function feeState(open: OpenPayment | null, today: string): FeeState {
  if (!open) return { kind: "none" };
  const d = diffDays(today, open.dueDate);
  if (open.status === "overdue" || d < 0) return { kind: "overdue", days: Math.max(1, -d) };
  if (d === 0) return { kind: "today" };
  if (d <= 3) return { kind: "soon", days: d };
  return { kind: "paid" };
}

/** Latest fee-related reminder per user: { day, time, channel }. */
export async function lastFeeReminders(db: DB, userIds: number[]) {
  const out = new Map<number, { at: Date; channel: string; type: string }>();
  if (!userIds.length) return out;
  const rows = await db
    .select({ uid: notifications.recipientUserId, sentAt: notifications.sentAt, channel: notifications.channel, type: notifications.type })
    .from(notifications)
    .where(and(
      inArray(notifications.recipientUserId, userIds),
      inArray(notifications.type, ["fee_3day", "fee_due", "fee_overdue", "fee_manual"]),
      eq(notifications.direction, "out"),
      isNotNull(notifications.sentAt),
    ))
    .orderBy(desc(notifications.sentAt));
  for (const r of rows) if (!out.has(r.uid) && r.sentAt) out.set(r.uid, { at: r.sentAt, channel: r.channel, type: r.type });
  return out;
}

/** "Today 09:01 · SMS", "Yesterday", "22 Nov". */
export function fmtWhen(d: Date, today: string, channel?: string): string {
  const day = dayOf(d);
  const via = channel && channel !== "whatsapp" ? ` · ${channel.toUpperCase()}` : "";
  if (day === today) return `Today ${timeOf(d)}${via}`;
  if (day === addDays(today, -1)) return `Yesterday${via}`;
  return `${fmtDay(day)}${via}`;
}

/** Paid totals per calendar month (New York), for the `count` months ending with today's month. */
export async function collectedByMonth(db: DB, today: string, count = 6) {
  const firstOfThis = today.slice(0, 8) + "01";
  const start = addMonths(firstOfThis, -(count - 1));
  const rows = await db
    .select({ amount: payments.amount, paidAt: payments.paidAt })
    .from(payments)
    .where(and(eq(payments.status, "paid"), gte(payments.paidAt, at(start)), lt(payments.paidAt, at(addMonths(firstOfThis, 1)))));
  const months: { key: string; total: number }[] = [];
  for (let i = 0; i < count; i++) months.push({ key: addMonths(start, i).slice(0, 7), total: 0 });
  for (const r of rows) {
    if (!r.paidAt) continue;
    const k = dayOf(r.paidAt).slice(0, 7);
    const m = months.find((x) => x.key === k);
    if (m) m.total += r.amount;
  }
  return months;
}

export type TodaySession = {
  id: number;
  at: Date;
  status: "scheduled" | "done" | "missed" | "cancelled";
  focus: string | null;
  memberId: number;
  memberName: string;
  trainerName: string;
};

/** PT sessions on a calendar day, in time order. */
export async function sessionsOn(db: DB, day: string): Promise<TodaySession[]> {
  const rows = await db
    .select({ s: ptSessions, memberId: members.id, memberName: users.name, trainerUserId: trainers.userId, schedFocus: ptSchedules.focus })
    .from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .innerJoin(members, eq(members.id, ptSchedules.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(trainers, eq(trainers.id, ptSchedules.trainerId))
    .where(and(gte(ptSessions.scheduledAt, at(day)), lt(ptSessions.scheduledAt, at(addDays(day, 1)))))
    .orderBy(ptSessions.scheduledAt);
  const tIds = [...new Set(rows.map((r) => r.trainerUserId))];
  const tNames = tIds.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, tIds)) : [];
  const nameOf = new Map(tNames.map((t) => [t.id, t.name]));
  return rows.map((r) => ({
    id: r.s.id,
    at: r.s.scheduledAt,
    status: r.s.status,
    focus: r.s.focus ?? r.schedFocus,
    memberId: r.memberId,
    memberName: r.memberName,
    trainerName: nameOf.get(r.trainerUserId) ?? "Trainer",
  }));
}

export type DashboardKpis = {
  total: number; offline: number; online: number; pt: number;
  dueTodayCount: number; dueTodayAmount: number;
  overdueCount: number; overdueAmount: number;
  collectedThisMonth: number; collectedLastMonth: number;
  pendingThisMonth: number;
};

/** Headline numbers for the owner dashboard. */
export async function dashboardKpis(db: DB, today: string): Promise<DashboardKpis> {
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      offline: sql<number>`count(*) filter (where ${members.type} = 'offline')::int`,
      online: sql<number>`count(*) filter (where ${members.type} = 'online')::int`,
      pt: sql<number>`count(*) filter (where ${members.hasPt})::int`,
    })
    .from(members);

  const monthEnd = addDays(addMonths(today.slice(0, 8) + "01", 1), -1);
  const [fees] = await db
    .select({
      dueTodayCount: sql<number>`count(*) filter (where ${payments.status} = 'pending' and ${payments.dueDate} = ${today})::int`,
      dueTodayAmount: sql<number>`coalesce(sum(${payments.amount}) filter (where ${payments.status} = 'pending' and ${payments.dueDate} = ${today}), 0)::int`,
      overdueCount: sql<number>`count(*) filter (where ${payments.status} = 'overdue')::int`,
      overdueAmount: sql<number>`coalesce(sum(${payments.amount}) filter (where ${payments.status} = 'overdue'), 0)::int`,
      pendingThisMonth: sql<number>`coalesce(sum(${payments.amount}) filter (where ${payments.dueDate} <= ${monthEnd}), 0)::int`,
    })
    .from(payments)
    .where(inArray(payments.status, ["pending", "overdue"]));

  const months = await collectedByMonth(db, today, 2);
  return {
    total: counts?.total ?? 0,
    offline: counts?.offline ?? 0,
    online: counts?.online ?? 0,
    pt: counts?.pt ?? 0,
    dueTodayCount: fees?.dueTodayCount ?? 0,
    dueTodayAmount: fees?.dueTodayAmount ?? 0,
    overdueCount: fees?.overdueCount ?? 0,
    overdueAmount: fees?.overdueAmount ?? 0,
    collectedThisMonth: months[1]?.total ?? 0,
    collectedLastMonth: months[0]?.total ?? 0,
    pendingThisMonth: fees?.pendingThisMonth ?? 0,
  };
}

/** Open payments due between from and to (inclusive), with member + package. */
export async function openPaymentsDueBetween(db: DB, from: string, to: string) {
  return db
    .select({ p: payments, memberId: members.id, name: users.name, type: members.type, hasPt: members.hasPt, packageName: packages.name })
    .from(payments)
    .innerJoin(members, eq(members.id, payments.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(and(inArray(payments.status, ["pending", "overdue"]), gte(payments.dueDate, from), lte(payments.dueDate, to)))
    .orderBy(payments.dueDate, users.name);
}

/** Overdue open payments, oldest first. */
export async function overduePayments(db: DB) {
  return db
    .select({ p: payments, memberId: members.id, userId: members.userId, name: users.name, type: members.type, hasPt: members.hasPt, packageName: packages.name })
    .from(payments)
    .innerJoin(members, eq(members.id, payments.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(eq(payments.status, "overdue"))
    .orderBy(payments.dueDate, users.name);
}

/** Pending payments due exactly today. */
export async function dueTodayPayments(db: DB, today: string) {
  return db
    .select({ p: payments, memberId: members.id, userId: members.userId, name: users.name, type: members.type, hasPt: members.hasPt, packageName: packages.name })
    .from(payments)
    .innerJoin(members, eq(members.id, payments.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(and(eq(payments.status, "pending"), eq(payments.dueDate, today)))
    .orderBy(users.name);
}

/** Members who joined between the first of today's month and today. */
export async function newMembersThisMonth(db: DB, today: string) {
  return db
    .select({ id: members.id, name: users.name, type: members.type, hasPt: members.hasPt, joiningDate: members.joiningDate, packageName: packages.name })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(and(gte(members.joiningDate, today.slice(0, 8) + "01"), lte(members.joiningDate, today)))
    .orderBy(members.joiningDate);
}

export type MessageRow = typeof notifications.$inferSelect & { recipientName: string; recipientRole: string };

/** Outgoing messages, newest first. Filter by recipient and/or sent on a day (up to `until`). */
export async function recentMessages(db: DB, opts: { userId?: number; day?: string; until?: Date; limit: number }): Promise<MessageRow[]> {
  const conds = [eq(notifications.direction, "out")];
  if (opts.userId) conds.push(eq(notifications.recipientUserId, opts.userId));
  if (opts.day) {
    conds.push(gte(notifications.sentAt, at(opts.day)), lt(notifications.sentAt, at(addDays(opts.day, 1))));
  }
  if (opts.until) conds.push(lte(sql`coalesce(${notifications.sentAt}, ${notifications.scheduledFor})`, opts.until));
  const rows = await db
    .select({ n: notifications, recipientName: users.name, recipientRole: users.role })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.recipientUserId))
    .where(and(...conds))
    .orderBy(desc(sql`coalesce(${notifications.sentAt}, ${notifications.scheduledFor})`), desc(notifications.id))
    .limit(opts.limit);
  return rows.map((r) => ({ ...r.n, recipientName: r.recipientName, recipientRole: r.recipientRole }));
}

/** Human label for a notification type. */
export const MESSAGE_TYPE_LABEL: Record<string, string> = {
  fee_3day: "3-day reminder",
  fee_due: "Due today",
  fee_overdue: "Overdue",
  fee_manual: "Manual reminder",
  invoice: "Invoice",
  pt_1h: "PT reminder",
  trainer_session: "Session alert",
  trainer_day: "Day plan",
  diet_post: "Diet",
  diet_meal: "Meal",
  owner_summary: "Daily summary",
  expiry: "Expiry",
  test: "Test",
  reply: "Reply",
  welcome: "Welcome",
  fee_before: "Fee reminder",
  bank_claim: "Bank transfer",
  diet_plan: "Diet plan",
  pt_stopped: "PT stopped",
  progress_feedback: "Feedback",
  checkin: "Check-in",
};

/** Longer title for a notification type (member detail message log). */
export const MESSAGE_TYPE_TITLE: Record<string, string> = {
  fee_3day: "3-day fee reminder",
  fee_due: "Fee due today",
  fee_overdue: "Overdue fee reminder",
  fee_manual: "Fee reminder (sent by you)",
  invoice: "Invoice",
  pt_1h: "PT session reminder",
  trainer_session: "Session alert",
  trainer_day: "Trainer day plan",
  diet_post: "Diet follow-up",
  diet_meal: "Meal reminder",
  owner_summary: "Daily summary",
  expiry: "Package expiry",
  test: "Test message",
  reply: "Reply",
  welcome: "Welcome / registration",
  fee_before: "Fee reminder (days before)",
  bank_claim: "Bank transfer sent",
  diet_plan: "Diet plan from trainer",
  pt_stopped: "PT schedule stopped",
  progress_feedback: "Check-in feedback",
  checkin: "Weekly check-in",
};

/** Short category badge for a notification type. */
export function messageCategory(type: string): string {
  if (type.startsWith("fee_")) return "Reminder";
  if (type === "invoice") return "Invoice";
  if (type.startsWith("pt_") || type.startsWith("trainer_")) return "PT";
  if (type.startsWith("diet_")) return "Diet";
  return MESSAGE_TYPE_LABEL[type] ?? type;
}

/** Badge class for a notification type. */
export function messageTypeBadge(type: string): string {
  if (type === "invoice") return "b-paid";
  if (type === "fee_overdue") return "b-over";
  if (type.startsWith("fee_") || type === "expiry") return "b-pend";
  return "b-muted";
}

/** Package counts: how many members are on each package. */
export async function packagesWithCounts(db: DB) {
  return db
    .select({
      id: packages.id, name: packages.name, duration: packages.duration, months: packages.months, price: packages.price, isOnline: packages.isOnline,
      members: sql<number>`count(${members.id})::int`,
    })
    .from(packages)
    .leftJoin(members, eq(members.packageId, packages.id))
    .groupBy(packages.id)
    .orderBy(packages.isOnline, packages.months, packages.id);
}

/** Trainers with their user name (for selects). */
export async function listTrainers(db: DB) {
  return db
    .select({ id: trainers.id, name: users.name, specialty: trainers.specialty })
    .from(trainers)
    .innerJoin(users, eq(users.id, trainers.userId))
    .orderBy(users.name);
}
