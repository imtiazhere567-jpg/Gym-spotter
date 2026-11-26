"use server";
import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { dietPlans, invoices, members, notifications, packages, payments, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { getToday } from "@/lib/clock";
import { DAY_NAMES, addDays, addMonths, at, dayOf, diffDays, fmtDay, fmtDayLong, fmtDayWeek, fmtMoney, fmtTime, monthName, timeOf } from "@/lib/dates";
import { requireRole } from "@/lib/session";

/* Data for the dashboard pop-ups (member quick view, month summary). Plain JSON only. */

export type MemberQuick = {
  memberId: number; name: string; phone: string | null; email: string; type: string; status: string;
  packageName: string; fee: string; joined: string; trainer: string | null; schedule: string | null; goal: string | null;
  fee_state: { label: string; badge: string }; openPaymentId: number | null; due: string | null; dueAmount: string | null;
  lastPaid: string | null; lastInvoice: { id: number; no: string } | null; paidTotal: string;
  diet: string | null;
  session: { when: string; focus: string | null; status: string; trainer: string } | null;
  messages: { id: number; when: string; type: string; body: string; channel: string; status: string }[];
};

export async function memberQuick(memberId: number, sessionId?: number): Promise<MemberQuick | null> {
  await requireRole("owner");
  const db = await getDb();
  const today = await getToday(db);
  const m = await db.query.members.findFirst({ where: eq(members.id, memberId) });
  if (!m) return null;
  const u = (await db.query.users.findFirst({ where: eq(users.id, m.userId) }))!;
  const pkg = await db.query.packages.findFirst({ where: eq(packages.id, m.packageId) });
  const trainer = m.trainerId ? (await db.select({ name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(eq(trainers.id, m.trainerId)))[0]?.name ?? null : null;
  const sch = m.hasPt ? await db.query.ptSchedules.findFirst({ where: and(eq(ptSchedules.memberId, m.id), eq(ptSchedules.active, true)) }) : undefined;
  const open = await db.query.payments.findFirst({ where: and(eq(payments.memberId, m.id), inArray(payments.status, ["pending", "overdue"])), orderBy: (t, { asc: a }) => [a(t.dueDate)] });
  const paidRows = await db.select({ amount: payments.amount, paidAt: payments.paidAt, method: payments.method, invId: invoices.id, invNo: invoices.invoiceNo })
    .from(payments).leftJoin(invoices, eq(invoices.paymentId, payments.id))
    .where(and(eq(payments.memberId, m.id), eq(payments.status, "paid"))).orderBy(desc(payments.paidAt));
  const plan = await db.query.dietPlans.findFirst({ where: and(eq(dietPlans.memberId, m.id), eq(dietPlans.active, true)) });
  const msgs = await db.select().from(notifications).where(eq(notifications.recipientUserId, u.id)).orderBy(desc(notifications.scheduledFor), desc(notifications.id)).limit(4);

  let session: MemberQuick["session"] = null;
  if (sessionId) {
    const [x] = await db.select({ at: ptSessions.scheduledAt, focus: ptSessions.focus, status: ptSessions.status, trainer: users.name })
      .from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId)).innerJoin(trainers, eq(trainers.id, ptSchedules.trainerId)).innerJoin(users, eq(users.id, trainers.userId))
      .where(eq(ptSessions.id, sessionId));
    if (x) session = { when: `${fmtDayWeek(dayOf(x.at))}, ${fmtTime(timeOf(x.at))}`, focus: x.focus, status: x.status, trainer: x.trainer };
  }

  const st = !open ? { label: "Paid up", badge: "b-paid" }
    : open.status === "overdue" ? { label: `Overdue · ${diffDays(open.dueDate, today)} days`, badge: "b-over" }
    : open.dueDate === today ? { label: "Due today", badge: "b-pend" }
    : diffDays(today, open.dueDate) <= 7 ? { label: `Due in ${diffDays(today, open.dueDate)} days`, badge: "b-pend" }
    : { label: "Paid up", badge: "b-paid" };

  return {
    memberId: m.id, name: u.name, phone: u.phone, email: u.email, type: m.type, status: m.status,
    packageName: pkg?.name ?? "—", fee: fmtMoney(m.feeAmount), joined: fmtDayLong(m.joiningDate),
    trainer, schedule: sch ? `${sch.days.map((d) => DAY_NAMES[d]).join("/")} at ${fmtTime(sch.startTime)}` : null, goal: m.goal,
    fee_state: st, openPaymentId: open?.id ?? null, due: open ? fmtDayLong(open.dueDate) : null, dueAmount: open ? fmtMoney(open.amount) : null,
    lastPaid: paidRows[0]?.paidAt ? `${fmtDayLong(dayOf(paidRows[0].paidAt))}${paidRows[0].method ? ` · ${METHOD_LABEL[paidRows[0].method] ?? paidRows[0].method}` : ""}` : null,
    lastInvoice: paidRows[0]?.invId ? { id: paidRows[0].invId, no: paidRows[0].invNo! } : null,
    paidTotal: fmtMoney(paidRows.reduce((s, r) => s + r.amount, 0)),
    diet: plan?.title ?? null,
    session,
    messages: msgs.map((n) => ({ id: n.id, when: `${fmtDay(dayOf(n.sentAt ?? n.scheduledFor))}, ${fmtTime(timeOf(n.sentAt ?? n.scheduledFor))}`, type: n.type, body: n.body, channel: n.channel, status: n.status })),
  };
}

export type MonthQuick = {
  ym: string; label: string; total: string; count: number; avg: string;
  byMethod: { label: string; amount: string; count: number; pct: number }[];
  byPackage: { label: string; amount: string; count: number }[];
  recent: { memberId: number; name: string; amount: string; day: string; invoiceNo: string | null }[];
};

const METHOD_LABEL: Record<string, string> = { cash: "Cash · front desk", card: "Card · front desk", online: "Online", bank: "Bank transfer" };

export async function monthQuick(ym: string): Promise<MonthQuick | null> {
  await requireRole("owner");
  if (!/^\d{4}-\d{2}$/.test(ym)) return null;
  const db = await getDb();
  const start = `${ym}-01`;
  const rows = await db.select({ amount: payments.amount, method: payments.method, paidAt: payments.paidAt, memberId: members.id, name: users.name, pkg: packages.name, inv: invoices.invoiceNo })
    .from(payments).innerJoin(members, eq(members.id, payments.memberId)).innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId)).leftJoin(invoices, eq(invoices.paymentId, payments.id))
    .where(and(eq(payments.status, "paid"), gte(payments.paidAt, at(start)), lt(payments.paidAt, at(addMonths(start, 1)))))
    .orderBy(desc(payments.paidAt));
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const group = (key: (r: (typeof rows)[number]) => string) => {
    const g = new Map<string, { amount: number; count: number }>();
    for (const r of rows) { const k = key(r); const v = g.get(k) ?? { amount: 0, count: 0 }; v.amount += r.amount; v.count++; g.set(k, v); }
    return [...g.entries()].sort((a, b) => b[1].amount - a[1].amount);
  };
  return {
    ym, label: `${monthName(Number(ym.slice(5)))} ${ym.slice(0, 4)}`, total: fmtMoney(total), count: rows.length, avg: fmtMoney(rows.length ? total / rows.length : 0),
    byMethod: group((r) => METHOD_LABEL[r.method ?? ""] ?? "Other").map(([label, v]) => ({ label, amount: fmtMoney(v.amount), count: v.count, pct: total ? Math.round((v.amount / total) * 100) : 0 })),
    byPackage: group((r) => r.pkg).map(([label, v]) => ({ label, amount: fmtMoney(v.amount), count: v.count })),
    recent: rows.slice(0, 6).map((r) => ({ memberId: r.memberId, name: r.name, amount: fmtMoney(r.amount), day: fmtDay(dayOf(r.paidAt!)), invoiceNo: r.inv })),
  };
}


/* ---------- KPI card pop-ups: paginated lists ---------- */

export type ListKind = "members" | "due" | "overdue" | "collected" | "pending" | "new" | "expiring" | "messages" | "sessions" | "today" | "schedules" | "attendance" | "online" | "online_plan" | "online_checkins" | "online_overdue" | `package:${number}` | "video_assignments" | "video_categories";
export type ListQuick = {
  kind: ListKind; title: string; summary: string; fullHref: string;
  total: number; page: number; pages: number; pageSize: number;
  rows: { memberId: number; name: string; line: string; badge: { label: string; cls: string } | null; amount: string | null }[];
};

export async function listQuick(kind: ListKind, page = 1, q = "", pageSize = 8): Promise<ListQuick> {
  await requireRole("owner");
  const { listMembers, dueTodayPayments, overduePayments, feeState, newMembersThisMonth, openPaymentsDueBetween, recentMessages, MESSAGE_TYPE_LABEL, messageTypeBadge } = await import("./queries");
  const { getNow } = await import("@/lib/clock");
  const db = await getDb();
  const today = await getToday(db);
  const monthStart = today.slice(0, 8) + "01";
  const monthEnd = addDays(addMonths(monthStart, 1), -1);
  const mName = monthName(Number(today.slice(5, 7)));
  const ql = q.trim().toLowerCase();
  let title = "", summary = "", fullHref = "";
  let rows: ListQuick["rows"] = [];

  if (kind === "video_assignments" || kind === "video_categories") {
    const { videoAssignments, videoCategories, videos } = await import("@/db/schema");
    if (kind === "video_categories") {
      const cats = await db.select().from(videoCategories).orderBy(videoCategories.id);
      const vids = await db.select({ categoryId: videos.categoryId, sec: videos.durationSec }).from(videos);
      title = "Video categories";
      summary = `${cats.length} categories · ${vids.length} videos`;
      fullHref = "/owner/videos";
      rows = cats.map((c) => {
        const list = vids.filter((v) => v.categoryId === c.id);
        return { memberId: 0, name: c.name, line: `${Math.round(list.reduce((n, v) => n + v.sec, 0) / 60)} minutes of coaching`, badge: { label: `${list.length} video${list.length === 1 ? "" : "s"}`, cls: "b-volt" }, amount: null };
      });
    } else {
      const coachU = (await import("drizzle-orm/pg-core")).alias(users, "coach_u");
      const list = await db.select({ memberId: members.id, name: users.name, title: videos.title, at: videoAssignments.assignedAt, coach: coachU.name })
        .from(videoAssignments).innerJoin(members, eq(members.id, videoAssignments.memberId)).innerJoin(users, eq(users.id, members.userId))
        .innerJoin(videos, eq(videos.id, videoAssignments.videoId)).innerJoin(trainers, eq(trainers.id, videoAssignments.trainerId)).innerJoin(coachU, eq(coachU.id, trainers.userId))
        .orderBy(desc(videoAssignments.assignedAt));
      title = "Videos assigned to clients";
      summary = `${list.length} assignment${list.length === 1 ? "" : "s"} to ${new Set(list.map((x) => x.memberId)).size} clients`;
      fullHref = "/owner/videos?use=assigned";
      rows = list.map((x) => ({ memberId: x.memberId, name: x.name, line: `${x.title} · by ${x.coach.split(" ")[0]} · ${fmtDay(dayOf(x.at))}`, badge: null, amount: null }));
    }
  } else if (kind.startsWith("package:")) {
    const pid = Number(kind.slice(8));
    const pkg = await db.query.packages.findFirst({ where: eq(packages.id, pid) });
    const all = (await listMembers(db)).filter((m) => m.packageId === pid);
    title = `${pkg?.name ?? "Package"} members`;
    summary = `${all.length} member${all.length === 1 ? "" : "s"} on ${pkg?.name ?? "this package"}${pkg ? ` · ${fmtMoney(pkg.price)} per ${pkg.months === 1 ? "month" : pkg.months === 12 ? "year" : `${pkg.months} months`}` : ""}`;
    fullHref = `/owner/members?f=${pkg?.isOnline ? "online" : "offline"}`;
    rows = all.map((m) => {
      const st = feeState(m.open, today);
      const badge = st.kind === "overdue" ? { label: `Overdue · ${st.days}d`, cls: "b-over" } : st.kind === "today" ? { label: "Due today", cls: "b-pend" } : st.kind === "soon" ? { label: `Due in ${st.days}d`, cls: "b-pend" } : { label: "Paid", cls: "b-paid" };
      return { memberId: m.id, name: m.name, line: `Joined ${fmtDay(m.joiningDate)} · next due ${fmtDay(m.open?.dueDate ?? m.nextDueDate)}${m.hasPt ? " · PT" : ""}`, badge, amount: fmtMoney(m.feeAmount) };
    });
  } else if (kind === "members") {
    const all = await listMembers(db);
    title = "All members";
    summary = `${all.length} members · ${all.filter((m) => m.type === "offline").length} offline · ${all.filter((m) => m.type === "online").length} online · ${all.filter((m) => m.hasPt).length} on PT`;
    fullHref = "/owner/members";
    rows = all.map((m) => {
      const st = feeState(m.open, today);
      const badge = st.kind === "overdue" ? { label: `Overdue · ${st.days}d`, cls: "b-over" } : st.kind === "today" ? { label: "Due today", cls: "b-pend" } : st.kind === "soon" ? { label: `Due in ${st.days}d`, cls: "b-pend" } : { label: "Paid", cls: "b-paid" };
      return { memberId: m.id, name: m.name, line: `${m.type === "online" ? "Online" : "Offline"} · ${m.packageName}${m.hasPt ? " + PT" : ""} · next due ${fmtDay(m.open?.dueDate ?? m.nextDueDate)}`, badge: m.status === "frozen" ? { label: "Frozen", cls: "b-muted" } : badge, amount: fmtMoney(m.feeAmount) };
    });
  } else if (kind === "due" || kind === "overdue") {
    const list = kind === "due" ? await dueTodayPayments(db, today) : await overduePayments(db);
    const sum = list.reduce((s, r) => s + r.p.amount, 0);
    title = kind === "due" ? "Fees due today" : "Overdue fees";
    summary = `${list.length} fee${list.length === 1 ? "" : "s"} · ${fmtMoney(sum)} ${kind === "due" ? "to collect" : "outstanding"}`;
    fullHref = `/owner/fees?tab=${kind === "due" ? "today" : "overdue"}`;
    rows = list.map((r) => ({
      memberId: r.memberId, name: r.name, line: `${r.packageName}${r.hasPt ? " + PT" : ""} · due ${fmtDay(r.p.dueDate)}`,
      badge: kind === "due" ? { label: "Due today", cls: "b-pend" } : { label: `Overdue · ${diffDays(r.p.dueDate, today)}d`, cls: "b-over" }, amount: fmtMoney(r.p.amount),
    }));
  } else if (kind === "collected") {
    const list = await db.select({ memberId: members.id, name: users.name, amount: payments.amount, paidAt: payments.paidAt, method: payments.method, pkg: packages.name, inv: invoices.invoiceNo })
      .from(payments).innerJoin(members, eq(members.id, payments.memberId)).innerJoin(users, eq(users.id, members.userId))
      .innerJoin(packages, eq(packages.id, members.packageId)).leftJoin(invoices, eq(invoices.paymentId, payments.id))
      .where(and(eq(payments.status, "paid"), gte(payments.paidAt, at(monthStart)), lt(payments.paidAt, at(addMonths(monthStart, 1))))).orderBy(desc(payments.paidAt));
    const sum = list.reduce((s, r) => s + r.amount, 0);
    title = `Collected · ${mName}`;
    summary = `${list.length} payment${list.length === 1 ? "" : "s"} · ${fmtMoney(sum)} collected`;
    fullHref = `/owner/fees?tab=paid&month=${today.slice(0, 7)}`;
    rows = list.map((r) => ({
      memberId: r.memberId, name: r.name, line: `${r.pkg} · paid ${fmtDay(dayOf(r.paidAt!))} · ${METHOD_LABEL[r.method ?? ""] ?? "—"}${r.inv ? ` · ${r.inv}` : ""}`,
      badge: { label: "Paid", cls: "b-paid" }, amount: fmtMoney(r.amount),
    }));
  } else if (kind === "new") {
    const list = await newMembersThisMonth(db, today);
    title = `New members · ${mName}`;
    summary = `${list.length} joined since ${fmtDay(monthStart)}`;
    fullHref = "/owner/members";
    rows = list.map((m) => ({ memberId: m.id, name: m.name, line: `${m.type === "online" ? "Online" : "Offline"} · ${m.packageName}${m.hasPt ? " + PT" : ""} · joined ${fmtDay(m.joiningDate)}`, badge: { label: "New", cls: "b-volt" }, amount: null }));
  } else if (kind === "expiring") {
    const list = await openPaymentsDueBetween(db, addDays(today, 1), addDays(today, 7));
    title = "Packages expiring";
    summary = `${list.length} due in the next 7 days · ${fmtMoney(list.reduce((x, r) => x + r.p.amount, 0))}`;
    fullHref = "/owner/fees?tab=due";
    rows = list.map((r) => { const d = diffDays(today, r.p.dueDate); return { memberId: r.memberId, name: r.name, line: `${r.packageName} · ends ${fmtDay(r.p.dueDate)}`, badge: { label: `In ${d} day${d === 1 ? "" : "s"}`, cls: "b-pend" }, amount: fmtMoney(r.p.amount) }; });
  } else if (kind === "messages") {
    const now = await getNow(db);
    const list = await recentMessages(db, { day: today, until: now, limit: 500 });
    const ids = [...new Set(list.map((m) => m.recipientUserId))];
    const mem = ids.length ? await db.select({ id: members.id, userId: members.userId }).from(members).where(inArray(members.userId, ids)) : [];
    const byUser = new Map(mem.map((x) => [x.userId, x.id]));
    title = "Messages sent today";
    summary = `${list.length} message${list.length === 1 ? "" : "s"} · WhatsApp first, then SMS or email`;
    fullHref = "/owner/messages";
    rows = list.map((m) => ({
      memberId: byUser.get(m.recipientUserId) ?? 0,
      name: m.recipientRole === "owner" ? "You (owner)" : m.recipientRole === "trainer" ? `${m.recipientName} (trainer)` : m.recipientName,
      line: `${fmtTime(timeOf(m.sentAt ?? m.scheduledFor))} · ${m.body}`,
      badge: m.status === "failed" ? { label: "Failed", cls: "b-over" } : { label: MESSAGE_TYPE_LABEL[m.type] ?? m.type, cls: messageTypeBadge(m.type) },
      amount: null,
    }));
  } else if (kind === "online" || kind === "online_plan" || kind === "online_checkins" || kind === "online_overdue") {
    const { progressEntries, workoutPlans } = await import("@/db/schema");
    const coachU = (await import("drizzle-orm/pg-core")).alias(users, "coach_u");
    const week = (await import("@/lib/dates")).mondayOf(today);
    const list = await db.select({ memberId: members.id, name: users.name, goal: members.goal, status: members.status, coach: coachU.name })
      .from(members).innerJoin(users, eq(users.id, members.userId)).leftJoin(trainers, eq(trainers.id, members.trainerId)).leftJoin(coachU, eq(coachU.id, trainers.userId))
      .where(eq(members.type, "online")).orderBy(users.name);
    const ids = list.map((x) => x.memberId);
    const [open, prog, plans] = ids.length ? await Promise.all([
      db.select({ memberId: payments.memberId, status: payments.status, due: payments.dueDate, amount: payments.amount }).from(payments).where(and(inArray(payments.memberId, ids), inArray(payments.status, ["pending", "overdue"]))),
      db.select({ memberId: progressEntries.memberId, weight: progressEntries.weightKg, at: progressEntries.createdAt, weekStart: progressEntries.weekStart, reviewed: progressEntries.reviewedAt }).from(progressEntries).where(inArray(progressEntries.memberId, ids)).orderBy(desc(progressEntries.createdAt)),
      db.select({ memberId: workoutPlans.memberId }).from(workoutPlans).where(and(inArray(workoutPlans.memberId, ids), eq(workoutPlans.weekStart, week))),
    ]) : [[], [], []];
    const lastOf = (id: number) => prog.find((p) => p.memberId === id);
    const hasPlan = (id: number) => plans.some((p) => p.memberId === id);
    const coachOf = (c: string | null) => (c ? `Coach ${c.split(" ")[0]}` : "No coach");
    if (kind === "online") {
      title = "Online clients";
      summary = `${list.length} clients · ${list.filter((x) => x.status === "active").length} active`;
      rows = list.map((x) => ({ memberId: x.memberId, name: x.name, line: `${x.goal ?? "No goal set"} · ${coachOf(x.coach)}`, badge: hasPlan(x.memberId) ? { label: "Plan ready", cls: "b-paid" } : { label: "Needs plan", cls: "b-pend" }, amount: null }));
    } else if (kind === "online_plan") {
      const sorted = [...list].sort((a, b) => Number(hasPlan(a.memberId)) - Number(hasPlan(b.memberId)));
      const n = list.filter((x) => hasPlan(x.memberId)).length;
      title = `Workout plans · week of ${fmtDay(week)}`;
      summary = `${n} have a plan · ${list.length - n} still need one`;
      rows = sorted.map((x) => ({ memberId: x.memberId, name: x.name, line: coachOf(x.coach), badge: hasPlan(x.memberId) ? { label: "Plan ready", cls: "b-paid" } : { label: "Needs plan", cls: "b-pend" }, amount: null }));
    } else if (kind === "online_checkins") {
      const recent = list.filter((x) => { const l = lastOf(x.memberId); return l && diffDays(l.weekStart, today) <= 14; });
      title = "Check-ins · last 2 weeks";
      summary = `${recent.length} of ${list.length} clients sent a weight check-in`;
      rows = recent.map((x) => { const l = lastOf(x.memberId)!; return { memberId: x.memberId, name: x.name, line: `${l.weight.toFixed(1)} lb · ${fmtDay(dayOf(l.at))} · ${coachOf(x.coach)}`, badge: l.reviewed ? { label: "Reviewed", cls: "b-paid" } : { label: "Awaiting review", cls: "b-pend" }, amount: null }; });
    } else {
      const over = list.filter((x) => open.some((p) => p.memberId === x.memberId && p.status === "overdue"));
      title = "Online clients · fees overdue";
      summary = `${over.length} client${over.length === 1 ? "" : "s"} · ${fmtMoney(open.filter((p) => p.status === "overdue").reduce((n, p) => n + p.amount, 0))} outstanding`;
      rows = over.map((x) => { const p = open.find((q) => q.memberId === x.memberId && q.status === "overdue")!; return { memberId: x.memberId, name: x.name, line: `Due ${fmtDay(p.due)} · ${coachOf(x.coach)}`, badge: { label: `Overdue · ${diffDays(p.due, today)}d`, cls: "b-over" }, amount: fmtMoney(p.amount) }; });
    }
    fullHref = kind === "online_overdue" ? "/owner/fees?tab=overdue&type=online" : "/owner/online";
  } else if (kind === "today" || kind === "attendance") {
    const now = await getNow(db);
    const range = kind === "today" ? [at(today), at(addDays(today, 1))] : [at(addDays(today, -28)), now];
    const list = await db.select({ id: ptSessions.id, at: ptSessions.scheduledAt, status: ptSessions.status, focus: ptSessions.focus, memberId: members.id, name: users.name, trainerId: ptSchedules.trainerId })
      .from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId)).innerJoin(members, eq(members.id, ptSchedules.memberId)).innerJoin(users, eq(users.id, members.userId))
      .where(and(gte(ptSessions.scheduledAt, range[0]), lt(ptSessions.scheduledAt, range[1]))).orderBy(kind === "today" ? ptSessions.scheduledAt : desc(ptSessions.scheduledAt));
    const shown = kind === "attendance" ? list.filter((x) => x.status === "done" || x.status === "missed") : list;
    const tIds = [...new Set(shown.map((x) => x.trainerId))];
    const tNames = tIds.length ? await db.select({ id: trainers.id, name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(inArray(trainers.id, tIds)) : [];
    const tBy = new Map(tNames.map((x) => [x.id, x.name.split(" ")[0]]));
    const doneN = shown.filter((x) => x.status === "done").length, missN = shown.filter((x) => x.status === "missed").length;
    title = kind === "today" ? "Today's PT sessions" : "Attendance · last 4 weeks";
    summary = kind === "today"
      ? `${shown.length} sessions · ${doneN} done · ${shown.filter((x) => x.status === "scheduled").length} still to come`
      : `${doneN} done · ${missN} missed${doneN + missN ? ` · ${Math.round((doneN / (doneN + missN)) * 100)}% attended` : ""}`;
    fullHref = `/owner/sessions${kind === "today" ? `?day=${today}` : ""}`;
    rows = shown.map((x) => ({
      memberId: x.memberId, name: x.name, line: `${kind === "today" ? "" : `${fmtDayWeek(dayOf(x.at))}, `}${fmtTime(timeOf(x.at))} · with ${tBy.get(x.trainerId) ?? "trainer"}${x.focus ? ` · ${x.focus}` : ""}`,
      badge: x.status === "done" ? { label: "Done", cls: "b-paid" } : x.status === "missed" ? { label: "Missed", cls: "b-over" } : x.status === "cancelled" ? { label: "Cancelled", cls: "b-muted" } : { label: "Upcoming", cls: "b-muted" },
      amount: null,
    }));
  } else if (kind === "schedules") {
    const list = await db.select({ days: ptSchedules.days, time: ptSchedules.startTime, focus: ptSchedules.focus, memberId: members.id, name: users.name, trainerId: ptSchedules.trainerId })
      .from(ptSchedules).innerJoin(members, eq(members.id, ptSchedules.memberId)).innerJoin(users, eq(users.id, members.userId))
      .where(eq(ptSchedules.active, true)).orderBy(ptSchedules.startTime);
    const tIds = [...new Set(list.map((x) => x.trainerId))];
    const tNames = tIds.length ? await db.select({ id: trainers.id, name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(inArray(trainers.id, tIds)) : [];
    const tBy = new Map(tNames.map((x) => [x.id, x.name.split(" ")[0]]));
    title = "Active PT schedules";
    summary = `${list.length} members on a weekly personal training plan`;
    fullHref = "/owner/sessions";
    rows = list.map((x) => ({
      memberId: x.memberId, name: x.name,
      line: `${[...x.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_NAMES[d]).join("/")} · ${fmtTime(x.time)} · with ${tBy.get(x.trainerId) ?? "trainer"}${x.focus ? ` · ${x.focus}` : ""}`,
      badge: { label: "Active", cls: "b-paid" }, amount: null,
    }));
  } else if (kind === "sessions") {
    const list = await db.select({ id: ptSessions.id, at: ptSessions.scheduledAt, status: ptSessions.status, focus: ptSessions.focus, memberId: members.id, name: users.name, trainerId: ptSchedules.trainerId })
      .from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId)).innerJoin(members, eq(members.id, ptSchedules.memberId)).innerJoin(users, eq(users.id, members.userId))
      .where(and(gte(ptSessions.scheduledAt, at(today)), lt(ptSessions.scheduledAt, at(addDays(today, 7))))).orderBy(ptSessions.scheduledAt);
    const tIds = [...new Set(list.map((x) => x.trainerId))];
    const tNames = tIds.length ? await db.select({ id: trainers.id, name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(inArray(trainers.id, tIds)) : [];
    const tBy = new Map(tNames.map((t) => [t.id, t.name.split(" ")[0]]));
    title = "PT sessions · next 7 days";
    summary = `${list.length} sessions from ${fmtDay(today)} to ${fmtDay(addDays(today, 6))}`;
    fullHref = "/owner/sessions";
    rows = list.map((x) => ({
      memberId: x.memberId, name: x.name, line: `${fmtDayWeek(dayOf(x.at))}, ${fmtTime(timeOf(x.at))} · with ${tBy.get(x.trainerId) ?? "trainer"}${x.focus ? ` · ${x.focus}` : ""}`,
      badge: x.status === "done" ? { label: "Done", cls: "b-paid" } : x.status === "missed" ? { label: "Missed", cls: "b-over" } : x.status === "cancelled" ? { label: "Cancelled", cls: "b-muted" } : { label: "Upcoming", cls: "b-muted" },
      amount: null,
    }));
  } else {
    const list = await db.select({ memberId: members.id, name: users.name, amount: payments.amount, due: payments.dueDate, status: payments.status, pkg: packages.name })
      .from(payments).innerJoin(members, eq(members.id, payments.memberId)).innerJoin(users, eq(users.id, members.userId))
      .innerJoin(packages, eq(packages.id, members.packageId))
      .where(and(inArray(payments.status, ["pending", "overdue"]), lt(payments.dueDate, addDays(monthEnd, 1)))).orderBy(payments.dueDate);
    const sum = list.reduce((s, r) => s + r.amount, 0);
    title = `Pending · ${mName}`;
    summary = `${list.length} unpaid fee${list.length === 1 ? "" : "s"} due by ${fmtDay(monthEnd)} · ${fmtMoney(sum)}`;
    fullHref = "/owner/fees?tab=unpaid";
    rows = list.map((r) => {
      const d = diffDays(today, r.due);
      return {
        memberId: r.memberId, name: r.name, line: `${r.pkg} · due ${fmtDay(r.due)}`,
        badge: r.status === "overdue" || d < 0 ? { label: `Overdue · ${-d}d`, cls: "b-over" } : d === 0 ? { label: "Due today", cls: "b-pend" } : { label: `Due in ${d}d`, cls: "b-pend" },
        amount: fmtMoney(r.amount),
      };
    });
  }

  const filtered = ql ? rows.filter((r) => r.name.toLowerCase().includes(ql)) : rows;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const p = Math.min(pages, Math.max(1, page));
  return { kind, title, summary, fullHref, total: filtered.length, page: p, pages, pageSize, rows: filtered.slice((p - 1) * pageSize, p * pageSize) };
}

/* ---------- Message pop-up ---------- */

export type MessageQuick = {
  id: number; body: string; type: string; channel: string; status: string; direction: "in" | "out"; error: string | null;
  scheduled: string; sent: string | null;
  recipient: { userId: number; name: string; role: string; phone: string | null; memberId: number | null };
  link: { href: string; label: string; kind: string } | null; invoice: { id: number; no: string } | null;
};

export async function messageQuick(id: number): Promise<MessageQuick | null> {
  await requireRole("owner");
  const db = await getDb();
  const n = await db.query.notifications.findFirst({ where: eq(notifications.id, id) });
  if (!n) return null;
  const u = (await db.query.users.findFirst({ where: eq(users.id, n.recipientUserId) }))!;
  const m = await db.query.members.findFirst({ where: eq(members.userId, u.id) });
  const meta = (n.meta ?? {}) as Record<string, unknown>;
  const inv = meta.invoiceId ? await db.query.invoices.findFirst({ where: eq(invoices.id, Number(meta.invoiceId)) }) : undefined;
  const when = (d: Date) => `${fmtDayWeek(dayOf(d))}, ${fmtTime(timeOf(d))}`;
  return {
    id: n.id, body: n.body, type: n.type, channel: n.channel, status: n.status, direction: n.direction, error: n.error,
    scheduled: when(n.scheduledFor), sent: n.sentAt ? when(n.sentAt) : null,
    recipient: { userId: u.id, name: u.name, role: u.role, phone: u.phone, memberId: m?.id ?? null },
    link: (meta.link as MessageQuick["link"]) ?? null,
    invoice: inv ? { id: inv.id, no: inv.invoiceNo } : null,
  };
}

/** Send the same text again now (new message, same channel rules). */
export async function resendMessage(id: number): Promise<{ ok: boolean; message: string }> {
  await requireRole("owner");
  const db = await getDb();
  const n = await db.query.notifications.findFirst({ where: eq(notifications.id, id) });
  if (!n || n.direction === "in") return { ok: false, message: "Only sent messages can be resent." };
  const { getNow } = await import("@/lib/clock");
  const { sendNow } = await import("@/lib/notify");
  const { revalidatePath } = await import("next/cache");
  await sendNow(db, { recipientUserId: n.recipientUserId, type: n.type, body: n.body, scheduledFor: await getNow(db), meta: (n.meta ?? undefined) as Record<string, unknown> | undefined });
  revalidatePath("/", "layout");
  return { ok: true, message: "Message sent again on WhatsApp" };
}
