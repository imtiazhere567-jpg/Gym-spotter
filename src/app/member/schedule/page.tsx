import Link from "next/link";
import { CalendarDays, CalendarX2, History } from "lucide-react";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { ptSchedules, ptSessions } from "@/db/schema";
import { initials } from "@/components/Logo";
import { DAY_NAMES, addDays, at, dayOf, fmtDay, fmtTime, mondayOf, timeOf, weekday } from "@/lib/dates";
import { loadMe, monthOfDay } from "../_shared/data";
import { activeSchedule, pastSessions, sessionsBetween, upcomingSessions } from "../_shared/pt";
import { Empty } from "../_shared/ui";
import s from "../_shared/app.module.css";

export const metadata = { title: "Schedule" };

const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default async function MemberSchedule() {
  const me = await loadMe("member");
  const { db, member, trainer, now, today } = me;

  if (!member.hasPt) {
    return (
      <>
        <header className={s.head}><div><h1>Schedule</h1><p>Personal training</p></div></header>
        <main className="m-body">
          <section className="m-card">
            <Empty icon={<CalendarDays size={22} />} title="No personal training yet">
              Want a coach in your corner? Ask at the front desk about PT. Your sessions, reminders and trainer notes will show up here.
            </Empty>
          </section>
          <Link className="btn btn-s btn-block" href="/member">Back to Home</Link>
        </main>
      </>
    );
  }

  const sched = await activeSchedule(db, member.id);
  const monday = mondayOf(today);
  const week = await sessionsBetween(db, member.id, at(monday), at(addDays(monday, 7)));
  const upcoming = await upcomingSessions(db, member.id, now, 6);
  const past = await pastSessions(db, member.id, now, 8);

  const monthStart = today.slice(0, 8) + "01";
  const [y, m] = today.split("-").map(Number);
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const counts = await db
    .select({ status: ptSessions.status, n: sql<number>`count(*)::int` })
    .from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(eq(ptSchedules.memberId, member.id), gte(ptSessions.scheduledAt, at(monthStart)), lt(ptSessions.scheduledAt, at(nextMonth))))
    .groupBy(ptSessions.status);
  const c = (st: string) => counts.find((r) => r.status === st)?.n ?? 0;

  const days = sched?.days ?? [];
  const sub = days.length
    ? `PT · ${ORDER.filter((d) => days.includes(d)).map((d) => DAY_NAMES[d]).join(", ")} at ${fmtTime(sched!.startTime)}`
    : "Personal training";

  const focusOf = (r: { focus: string | null; scheduleFocus: string | null }) => r.focus ?? r.scheduleFocus ?? "PT session";

  return (
    <>
      <header className={s.head}><div><h1>Schedule</h1><p>{sub}</p></div></header>
      <main className="m-body">
        <section className="m-card" aria-labelledby="wkTitle">
          <div className={s.cardH}>
            <h2 id="wkTitle">This week</h2><span className={s.sp} />
            <span className={s.small}>{fmtDay(monday)} – {fmtDay(addDays(monday, 6))}</span>
          </div>
          <ol className={s.week} aria-label={`Week of ${fmtDay(monday)}`}>
            {Array.from({ length: 7 }, (_, i) => {
              const d = addDays(monday, i);
              const sess = week.find((w) => dayOf(w.scheduledAt) === d);
              const isToday = d === today;
              const cls = [s.day, sess ? s.pt : "", sess?.status === "done" ? s.done : "", sess?.status === "missed" ? s.missed : "", isToday ? s.today : ""].join(" ");
              const label = `${DAY_NAMES[weekday(d)]} ${fmtDay(d)}${isToday ? ", today" : ""}${sess ? `, session ${sess.status === "scheduled" ? `at ${fmtTime(timeOf(sess.scheduledAt))}` : sess.status}` : ""}`;
              return (
                <li key={d} className={cls} aria-label={label}>
                  <small>{DAY_NAMES[weekday(d)]}</small><b>{Number(d.slice(8))}</b><i />
                </li>
              );
            })}
          </ol>
          <div className={s.legend}>
            <span><i style={{ background: "var(--volt-400)" }} />PT day</span>
            <span><i style={{ background: "#4ADE80" }} />Done</span>
            <span><i style={{ background: "#F87171" }} />Missed</span>
            <span><i style={{ background: "var(--volt-400)", borderRadius: 3, width: 10, height: 10 }} />Today</span>
          </div>
        </section>

        {trainer && (
          <section className={`m-card ${s.coach}`} aria-label="Your trainer">
            <span className={`${s.av} ${s.avVolt}`} aria-hidden="true">{initials(trainer.name)}</span>
            <div className={s.what}>
              <b>{trainer.name}</b>
              <span className={s.small}>Your trainer · {trainer.specialty}</span>
            </div>
          </section>
        )}

        <section className="m-card" aria-labelledby="upTitle">
          <div className={s.cardH}><h2 id="upTitle">Upcoming</h2></div>
          {upcoming.length === 0 ? (
            <Empty icon={<CalendarX2 size={22} />} title="Nothing booked yet">New sessions will show here as soon as they&apos;re scheduled.</Empty>
          ) : (
            <ul className={s.list}>
              {upcoming.map((r) => {
                const d = dayOf(r.scheduledAt);
                const isToday = d === today;
                return (
                  <li key={r.id} className={isToday ? s.isToday : ""}>
                    <div className={s.date}><small>{DAY_NAMES[weekday(d)]}</small><b>{Number(d.slice(8))}</b></div>
                    <div className={s.what}>
                      <b>{focusOf(r)}</b>
                      <span><time className="num">{fmtTime(timeOf(r.scheduledAt))}</time> · {fmtDay(d)}{trainer ? ` · with ${trainer.first}` : ""}</span>
                    </div>
                    <div className={s.right}>
                      <span className={`badge ${isToday ? "b-pend" : "b-muted"}`}>{isToday ? "Today" : d === addDays(today, 1) ? "Tomorrow" : "Upcoming"}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="m-card" aria-labelledby="pastTitle">
          <div className={s.cardH}><h2 id="pastTitle">Past sessions</h2></div>
          {past.length === 0 ? (
            <Empty icon={<History size={22} />} title="No sessions yet">Your finished sessions will be listed here.</Empty>
          ) : (
            <ul className={s.list}>
              {past.map((r) => {
                const d = dayOf(r.scheduledAt);
                const badge = r.status === "done" ? ["b-paid", "Done"] : r.status === "missed" ? ["b-over", "Missed"] : ["b-muted", "Cancelled"];
                return (
                  <li key={r.id}>
                    <div className={s.date}><small>{DAY_NAMES[weekday(d)]}</small><b>{Number(d.slice(8))}</b></div>
                    <div className={s.what}>
                      <b>{focusOf(r)}</b>
                      <span>{r.notes ?? `${fmtDay(d)} · ${fmtTime(timeOf(r.scheduledAt))}`}</span>
                    </div>
                    <div className={s.right}><span className={`badge ${badge[0]}`}>{badge[1]}</span></div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="m-card" aria-labelledby="monTitle">
          <div className={s.cardH}><h2 id="monTitle">{monthOfDay(today)} so far</h2></div>
          <div className={s.summaryRow}>
            <div className={s.stat}><small>Done</small><strong className={s.v}>{c("done")}</strong></div>
            <div className={s.stat}><small>Missed</small><strong>{c("missed")}</strong></div>
            <div className={s.stat}><small>Still to come</small><strong>{c("scheduled")}</strong></div>
          </div>
        </section>
      </main>
    </>
  );
}
