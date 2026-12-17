import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { CalendarClock, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, Repeat } from "lucide-react";
import { getDb } from "@/db";
import { members, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { DAY_NAMES, addDays, at, dayOf, fmtDay, fmtDayWeek, fmtTime, mondayOf, timeOf } from "@/lib/dates";
import { requireRole } from "@/lib/session";
import { initials } from "@/components/Logo";
import { KpiCard, QuickBox, QuickRow } from "../_lib/QuickView";
import { AddScheduleForm, DeactivateButton } from "./ScheduleControls";
import styles from "./sessions.module.css";
import t from "./timeline.module.css";

export const metadata: Metadata = { title: "PT sessions" };

const STATUS: Record<string, { cls: string; label: string }> = {
  scheduled: { cls: "b-info", label: "Upcoming" },
  done: { cls: "b-paid", label: "Done" },
  missed: { cls: "b-over", label: "Missed" },
  cancelled: { cls: "b-muted", label: "Cancelled" },
};
const HOUR_PX = 64;
const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const dayList = (days: number[]) => [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_NAMES[d]).join(" · ");
const hourLabel = (h: number) => fmtTime(`${String(h % 24).padStart(2, "0")}:00`).replace(":00", "");

export default async function SessionsPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  await requireRole("owner");
  const sp = await searchParams;
  const db = await getDb();
  const now = await getNow(db);
  const today = dayOf(now);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.day ?? "") ? sp.day! : today;
  const weekStart = mondayOf(day);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const tu = alias(users, "trainer_user");

  const sessions = await db
    .select({
      id: ptSessions.id, at: ptSessions.scheduledAt, status: ptSessions.status, focus: ptSessions.focus, duration: ptSchedules.durationMin,
      memberId: members.id, member: users.name, trainerId: trainers.id, trainer: tu.name,
    })
    .from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .innerJoin(members, eq(members.id, ptSchedules.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(trainers, eq(trainers.id, ptSchedules.trainerId))
    .innerJoin(tu, eq(tu.id, trainers.userId))
    .where(and(gte(ptSessions.scheduledAt, at(weekStart)), lt(ptSessions.scheduledAt, at(addDays(weekStart, 7)))))
    .orderBy(asc(ptSessions.scheduledAt));

  const trainerRows = await db.select({ id: trainers.id, name: users.name, specialty: trainers.specialty }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).orderBy(asc(users.name));
  const daySessions = sessions.filter((s) => dayOf(s.at) === day);
  const countByDay = new Map(week.map((d) => [d, sessions.filter((s) => dayOf(s.at) === d && s.status !== "cancelled").length]));

  // Timeline range: 6 AM – 10 PM, widened if a session falls outside it.
  let startH = 6, endH = 22;
  for (const s of daySessions) {
    const st = mins(timeOf(s.at));
    startH = Math.min(startH, Math.floor(st / 60));
    endH = Math.max(endH, Math.ceil((st + s.duration) / 60));
  }
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const top = (m: number) => ((m - startH * 60) / 60) * HOUR_PX;
  const nowMin = day === today ? mins(timeOf(now)) : null;

  // KPIs
  const todays = sessions.filter((s) => dayOf(s.at) === today);
  const next7 = await db.select({ status: ptSessions.status }).from(ptSessions).where(and(gte(ptSessions.scheduledAt, at(addDays(today, 1))), lt(ptSessions.scheduledAt, at(addDays(today, 8)))));
  const past = await db.select({ status: ptSessions.status }).from(ptSessions).where(and(gte(ptSessions.scheduledAt, at(addDays(today, -28))), lt(ptSessions.scheduledAt, now)));
  const done = past.filter((p) => p.status === "done").length;
  const missed = past.filter((p) => p.status === "missed").length;
  const rate = done + missed ? Math.round((done / (done + missed)) * 100) : null;

  const schedules = await db
    .select({ id: ptSchedules.id, days: ptSchedules.days, time: ptSchedules.startTime, duration: ptSchedules.durationMin, focus: ptSchedules.focus, active: ptSchedules.active, memberId: members.id, member: users.name, trainer: tu.name })
    .from(ptSchedules)
    .innerJoin(members, eq(members.id, ptSchedules.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(trainers, eq(trainers.id, ptSchedules.trainerId))
    .innerJoin(tu, eq(tu.id, trainers.userId))
    .orderBy(asc(ptSchedules.startTime));
  schedules.sort((a, b) => Number(b.active) - Number(a.active));
  const activeCount = schedules.filter((s) => s.active).length;

  const withSchedule = new Set(schedules.filter((s) => s.active).map((s) => s.memberId));
  const offline = await db.select({ id: members.id, name: users.name, status: members.status }).from(members).innerJoin(users, eq(users.id, members.userId)).where(eq(members.type, "offline")).orderBy(asc(users.name));
  const memberOpts = offline.filter((m) => !withSchedule.has(m.id)).map((m) => ({ id: m.id, label: m.status === "active" ? m.name : `${m.name} (${m.status})` }));
  const trainerOpts = trainerRows.map((x) => ({ id: x.id, label: `${x.name} · ${x.specialty}` }));

  const dayHref = (d: string) => `/owner/sessions?day=${d}`;
  const busyMin = (id: number) => daySessions.filter((s) => s.trainerId === id && s.status !== "cancelled").reduce((n, s) => n + s.duration, 0);

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>PT sessions</h1>
          <p>Who trains with whom, and when. Click a session for details.</p>
        </div>
      </div>

      <section className="kpis" aria-label="Session totals">
        <KpiCard list="today" className="hero" label="Today's PT sessions. Show the list">
          <div className="k-top">Today<span className="ic"><CalendarClock size={17} /></span></div>
          <strong className="num">{todays.filter((s) => s.status !== "cancelled").length}</strong>
          <div className="sub">{todays.filter((s) => s.status === "done").length} done · {todays.filter((s) => s.status === "scheduled").length} still to come</div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="sessions" label="Sessions in the next 7 days. Show the list">
          <div className="k-top">Next 7 days<span className="ic"><CalendarDays size={17} /></span></div>
          <strong className="num">{next7.filter((s) => s.status !== "cancelled").length}</strong>
          <div className="sub">sessions booked</div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="schedules" label="Active PT schedules. Show the list">
          <div className="k-top">Active schedules<span className="ic"><Repeat size={17} /></span></div>
          <strong className="num">{activeCount}</strong>
          <div className="sub">PT clients on a weekly plan</div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="attendance" label="Attendance over the last 4 weeks. Show the list">
          <div className="k-top">Attendance · 4 weeks<span className="ic"><CheckCircle2 size={17} /></span></div>
          <strong className="num">{rate === null ? "—" : `${rate}%`}</strong>
          <div className="sub">{done} done · {missed} missed</div>
          <span className="k-more">View details →</span>
        </KpiCard>
      </section>

      {/* Timeline */}
      <section className={`panel ${t.panel}`} aria-labelledby="tl-title">
        <div className={t.head}>
          <div>
            <h2 id="tl-title">{day === today ? "Today" : fmtDayWeek(day)}</h2>
            <span className="meta">{fmtDay(day)} · {daySessions.filter((s) => s.status !== "cancelled").length} sessions across {trainerRows.length} trainers</span>
          </div>
          <span className="sp" />
          <div className={t.legend} aria-label="Legend">
            <span><i className={t.lgUp} />Upcoming</span><span><i className={t.lgDone} />Done</span><span><i className={t.lgMiss} />Missed</span>
          </div>
          {day !== today && <Link href={dayHref(today)} className="btn btn-s btn-sm" scroll={false}>Today</Link>}
        </div>

        <nav className={t.week} aria-label="Pick a day">
          <Link href={dayHref(addDays(weekStart, -7))} className={t.arrow} aria-label="Previous week" scroll={false}><ChevronLeft size={18} /></Link>
          {week.map((d) => {
            const n = countByDay.get(d) ?? 0;
            return (
              <Link key={d} href={dayHref(d)} scroll={false} className={`${t.day} ${d === day ? t.dayOn : ""} ${d === today ? t.dayToday : ""}`} aria-current={d === day ? "date" : undefined}>
                <span className={t.dow}>{DAY_NAMES[new Date(d + "T00:00:00Z").getUTCDay()]}</span>
                <b className="num">{Number(d.slice(8))}</b>
                <span className={t.count}>{n ? `${n} session${n === 1 ? "" : "s"}` : "Rest"}</span>
                <span className={t.dots} aria-hidden="true">{Array.from({ length: Math.min(n, 6) }, (_, i) => <i key={i} />)}</span>
              </Link>
            );
          })}
          <Link href={dayHref(addDays(weekStart, 7))} className={t.arrow} aria-label="Next week" scroll={false}><ChevronRight size={18} /></Link>
        </nav>

        <div className={t.scroll}>
          <div className={t.grid} style={{ gridTemplateColumns: `64px repeat(${trainerRows.length}, minmax(190px, 1fr))` }}>
            {/* Header row */}
            <div className={t.corner}><Clock size={15} /></div>
            {trainerRows.map((tr) => {
              const n = daySessions.filter((s) => s.trainerId === tr.id && s.status !== "cancelled").length;
              return (
                <div key={tr.id} className={t.lane}>
                  <span className={t.lav}>{initials(tr.name)}</span>
                  <div><b>{tr.name}</b><small>{tr.specialty}</small></div>
                  <span className={t.load}>{n ? `${n} · ${Math.round(busyMin(tr.id) / 6) / 10}h` : "Free"}</span>
                </div>
              );
            })}

            {/* Hours column */}
            <div className={t.hours} style={{ height: hours.length * HOUR_PX }}>
              {hours.map((h) => <span key={h} style={{ top: (h - startH) * HOUR_PX }}>{hourLabel(h)}</span>)}
            </div>

            {/* Trainer columns */}
            {trainerRows.map((tr) => {
              const list = daySessions.filter((s) => s.trainerId === tr.id);
              return (
                <div key={tr.id} className={t.col} style={{ height: hours.length * HOUR_PX, backgroundSize: `100% ${HOUR_PX}px` }}>
                  {list.length === 0 && <span className={t.free}>No sessions</span>}
                  {list.map((s) => {
                    const st = mins(timeOf(s.at));
                    const endT = timeOf(new Date(s.at.getTime() + s.duration * 60_000));
                    const h = Math.max(36, (s.duration / 60) * HOUR_PX - 4);
                    return (
                      <QuickBox key={s.id} memberId={s.memberId} sessionId={s.id}
                        className={`${t.block} ${t[s.status] ?? ""}`} style={{ top: top(st) + 2, height: h }}
                        label={`${s.member} with ${tr.name}, ${fmtTime(timeOf(s.at))} to ${fmtTime(endT)}, ${STATUS[s.status].label}`}>
                        <span className={t.bTime}>{fmtTime(timeOf(s.at))} – {fmtTime(endT)}</span>
                        <b className={t.bName}>{s.member}</b>
                        {h >= 52 && <span className={t.bMeta}>{s.focus ?? "Personal training"} · {STATUS[s.status].label}</span>}
                      </QuickBox>
                    );
                  })}
                  {nowMin !== null && nowMin >= startH * 60 && nowMin <= endH * 60 && <span className={t.now} style={{ top: top(nowMin) }} aria-hidden="true" />}
                </div>
              );
            })}
            {nowMin !== null && nowMin >= startH * 60 && nowMin <= endH * 60 && (
              <span className={t.nowTag} style={{ top: top(nowMin) + 56 }}>{fmtTime(timeOf(now))}</span>
            )}
          </div>
        </div>
      </section>

      <section className="grid12">
        <div className="panel c8">
          <div className="panel-h"><h2>PT schedules</h2><span className="meta">{activeCount} active · {schedules.length - activeCount} stopped · click a row for details</span></div>
          <div className="panel-b tablewrap">
            {schedules.length === 0 ? (
              <p className="empty">No PT schedules yet. Add the first one with the form on the right.</p>
            ) : (
              <table className="tbl">
                <thead><tr><th>Member</th><th>Trainer</th><th>Days</th><th>Time</th><th>Focus</th><th>Status</th><th className="r">Action</th></tr></thead>
                <tbody>
                  {schedules.map((s) => (
                    <QuickRow key={s.id} memberId={s.memberId} className={s.active ? undefined : styles.inactive}>
                      <td data-label="Member"><div className="person"><div className="av">{initials(s.member)}</div><b>{s.member}</b></div></td>
                      <td data-label="Trainer">{s.trainer}</td>
                      <td data-label="Days" className={styles.nowrap}>{dayList(s.days)}</td>
                      <td data-label="Time" className={`num ${styles.nowrap}`}>{fmtTime(s.time)} · {s.duration} min</td>
                      <td data-label="Focus">{s.focus ?? <span className="muted">—</span>}</td>
                      <td data-label="Status">{s.active ? <span className="badge b-paid">Active</span> : <span className="badge b-muted">Stopped</span>}</td>
                      <td data-label="Action"><div className="actions">{s.active ? <DeactivateButton scheduleId={s.id} name={s.member} /> : <span className="muted">—</span>}</div></td>
                    </QuickRow>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
        <div className="panel c4">
          <div className="panel-h"><h2>Add a PT schedule</h2></div>
          <div className="panel-b">
            <p className={styles.hint}>Sessions are booked for the next 14 days straight away. Reminders go out an hour before each one.</p>
            <AddScheduleForm members={memberOpts} trainers={trainerOpts} />
          </div>
        </div>
      </section>
    </>
  );
}
