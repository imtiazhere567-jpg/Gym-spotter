import type { Metadata } from "next";
import { and, asc, desc, eq, gte, inArray, lt, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { members, progressEntries, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { DAY_NAMES, addDays, at, dayOf, fmtDay, fmtDayWeek, fmtTime, mondayOf, timeOf } from "@/lib/dates";
import { requireRole } from "@/lib/session";
import { fmtPhone } from "../../invoice/Receipt";
import AddTrainerDrawer from "./AddTrainerDrawer";
import TrainerCard, { type TrainerDetail } from "./TrainerCard";
import s from "./trainers.module.css";

export const metadata: Metadata = { title: "Trainers" };
export const dynamic = "force-dynamic";

const dayList = (d: number[]) => [...d].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => DAY_NAMES[x]).join("/");

export default async function TrainersPage() {
  await requireRole("owner");
  const db = await getDb();
  const now = await getNow(db);
  const today = dayOf(now);
  const weekStart = mondayOf(today);

  const list = await db
    .select({ id: trainers.id, specialty: trainers.specialty, bio: trainers.bio, name: users.name, email: users.email, phone: users.phone })
    .from(trainers).innerJoin(users, eq(users.id, trainers.userId)).orderBy(asc(trainers.id));

  const [scheds, online, weekSessions, past] = await Promise.all([
    db.select({ trainerId: ptSchedules.trainerId, memberId: members.id, name: users.name, days: ptSchedules.days, time: ptSchedules.startTime, focus: ptSchedules.focus })
      .from(ptSchedules).innerJoin(members, eq(members.id, ptSchedules.memberId)).innerJoin(users, eq(users.id, members.userId))
      .where(eq(ptSchedules.active, true)).orderBy(asc(ptSchedules.startTime)),
    db.select({ trainerId: members.trainerId, memberId: members.id, name: users.name, goal: members.goal })
      .from(members).innerJoin(users, eq(users.id, members.userId))
      .where(and(eq(members.type, "online"), ne(members.status, "expired"))).orderBy(asc(users.name)),
    db.select({ trainerId: ptSchedules.trainerId, id: ptSessions.id, at: ptSessions.scheduledAt, status: ptSessions.status, focus: ptSessions.focus, memberId: members.id, member: users.name })
      .from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId)).innerJoin(members, eq(members.id, ptSchedules.memberId)).innerJoin(users, eq(users.id, members.userId))
      .where(and(gte(ptSessions.scheduledAt, at(weekStart)), lt(ptSessions.scheduledAt, at(addDays(weekStart, 7))), ne(ptSessions.status, "cancelled")))
      .orderBy(asc(ptSessions.scheduledAt)),
    db.select({ trainerId: ptSchedules.trainerId, status: ptSessions.status })
      .from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
      .where(and(gte(ptSessions.scheduledAt, at(addDays(today, -28))), lt(ptSessions.scheduledAt, now))),
  ]);

  // Latest check-in for each online client
  const onlineIds = online.map((o) => o.memberId);
  const checkins = onlineIds.length
    ? await db.select({ memberId: progressEntries.memberId, weight: progressEntries.weightKg, at: progressEntries.createdAt, reviewed: progressEntries.reviewedAt })
        .from(progressEntries).where(inArray(progressEntries.memberId, onlineIds)).orderBy(desc(progressEntries.createdAt))
    : [];
  const lastCheckin = new Map<number, (typeof checkins)[number]>();
  for (const c of checkins) if (!lastCheckin.has(c.memberId)) lastCheckin.set(c.memberId, c);

  const details: TrainerDetail[] = list.map((t) => {
    const mine = weekSessions.filter((x) => x.trainerId === t.id);
    const todays = mine.filter((x) => dayOf(x.at) === today);
    const next = mine.find((x) => x.status === "scheduled" && x.at > now);
    const p = past.filter((x) => x.trainerId === t.id);
    const done = p.filter((x) => x.status === "done").length, missed = p.filter((x) => x.status === "missed").length;
    return {
      id: t.id, name: t.name, specialty: t.specialty, bio: t.bio, email: t.email, phone: fmtPhone(t.phone),
      stats: { pt: new Set(scheds.filter((x) => x.trainerId === t.id).map((x) => x.memberId)).size, online: online.filter((o) => o.trainerId === t.id).length, today: todays.length, week: mine.length, attendance: done + missed ? Math.round((done / (done + missed)) * 100) : null },
      next: next ? { when: dayOf(next.at) === today ? `Today, ${fmtTime(timeOf(next.at))}` : `${fmtDayWeek(dayOf(next.at))}, ${fmtTime(timeOf(next.at))}`, member: next.member } : null,
      ptClients: scheds.filter((x) => x.trainerId === t.id).map((x) => {
        const nx = mine.find((w) => w.memberId === x.memberId && w.status === "scheduled" && w.at > now);
        return { memberId: x.memberId, name: x.name, line: `${dayList(x.days)} · ${fmtTime(x.time)}${x.focus ? ` · ${x.focus}` : ""}`, extra: nx ? `Next ${fmtDayWeek(dayOf(nx.at))}` : "" };
      }),
      onlineClients: online.filter((o) => o.trainerId === t.id).map((o) => {
        const c = lastCheckin.get(o.memberId);
        return { memberId: o.memberId, name: o.name, line: o.goal ?? "Online coaching", extra: c ? `${c.weight.toFixed(1)} lb · ${fmtDay(dayOf(c.at))}${c.reviewed ? "" : " · to review"}` : "No check-in yet", flag: !!c && !c.reviewed };
      }),
      week: Array.from({ length: 7 }, (_, i) => {
        const d = addDays(weekStart, i);
        return {
          day: d, label: fmtDayWeek(d), isToday: d === today,
          sessions: mine.filter((x) => dayOf(x.at) === d).map((x) => ({ id: x.id, memberId: x.memberId, member: x.member, time: fmtTime(timeOf(x.at)), focus: x.focus, status: x.status })),
        };
      }),
    };
  });

  const totals = { pt: details.reduce((n, d) => n + d.stats.pt, 0), online: details.reduce((n, d) => n + d.stats.online, 0), today: details.reduce((n, d) => n + d.stats.today, 0) };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Trainers</h1>
          <p>{list.length} coach{list.length === 1 ? "" : "es"} · {totals.pt} PT clients · {totals.online} online clients · {totals.today} sessions today. Click a coach for their clients and week.</p>
        </div>
        <span className="sp" />
        <AddTrainerDrawer />
      </div>

      {details.length === 0 ? (
        <div className="panel"><p className="empty">No trainers yet. Use “Add trainer” to add your first coach.</p></div>
      ) : (
        <section className={s.cards}>
          {details.map((t) => <TrainerCard key={t.id} t={t} />)}
        </section>
      )}
    </>
  );
}
