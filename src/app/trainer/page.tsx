import Link from "next/link";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { CalendarClock, CalendarX2, Check, ClipboardCheck, Dumbbell, LogOut, MessageCircle, MonitorSmartphone, X } from "lucide-react";
import { getDb } from "@/db";
import { members, ptSchedules, ptSessions, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { addDays, at, dayOf, fmtDayWeek, timeOf } from "@/lib/dates";
import { initials } from "@/components/Logo";
import { logoutAction } from "@/app/login/actions";
import { fmtWhen, getTrainerCtx, listClients } from "./_lib/data";
import { SubmitButton, ToastForm } from "./_lib/ToastForm";
import { markSessionAction } from "./actions";
import s from "./_lib/trainer.module.css";

export const metadata = { title: "Today" };

const STATUS: Record<string, { label: string; cls: string }> = {
  done: { label: "Done", cls: "b-paid" },
  missed: { label: "Missed", cls: "b-over" },
  cancelled: { label: "Cancelled", cls: "b-muted" },
};

export default async function TrainerToday() {
  const db = await getDb();
  const { trainer, firstName, acting } = await getTrainerCtx(db);
  const now = await getNow(db);
  const today = dayOf(now);
  const hour = Number(timeOf(now).slice(0, 2));
  const greet = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";

  const sessionCols = {
    id: ptSessions.id, at: ptSessions.scheduledAt, status: ptSessions.status, focus: ptSessions.focus,
    durationMin: ptSchedules.durationMin, memberId: members.id, name: users.name,
  };
  const base = () => db.select(sessionCols).from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .innerJoin(members, eq(members.id, ptSchedules.memberId))
    .innerJoin(users, eq(users.id, members.userId));
  const todays = await base()
    .where(and(eq(ptSchedules.trainerId, trainer.id), gte(ptSessions.scheduledAt, at(today)), lt(ptSessions.scheduledAt, at(addDays(today, 1)))))
    .orderBy(asc(ptSessions.scheduledAt));
  const upcoming = await base()
    .where(and(eq(ptSchedules.trainerId, trainer.id), eq(ptSessions.status, "scheduled"), gte(ptSessions.scheduledAt, at(addDays(today, 1)))))
    .orderBy(asc(ptSessions.scheduledAt))
    .limit(5);

  const clients = await listClients(db, trainer.id, today, now);
  const ptCount = clients.filter((c) => c.member.hasPt).length;
  const onlineCount = clients.filter((c) => c.member.type === "online").length;
  const toReview = clients.reduce((n, c) => n + c.toReview, 0);
  const openToday = todays.filter((t) => t.status === "scheduled").length;

  return (
    <>
      <header className="m-top">
        <div className={s.head}>
          <div className="av" aria-hidden="true">{initials(acting.name)}</div>
          <div>
            <small>{fmtDayWeek(today)}</small>
            <h1>{greet}, {firstName}</h1>
          </div>
        </div>
        <form action={logoutAction}>
          <button type="submit" className={s.iconBtn} aria-label="Log out" title="Log out"><LogOut size={17} /></button>
        </form>
      </header>

      <main className="m-body">
        <section className={s.chips} aria-label="Today at a glance">
          <div className={s.chip}><span className={s.ic}><CalendarClock size={17} /></span><div><strong>{todays.length}</strong><span>{todays.length === 1 ? "session" : "sessions"} today</span></div></div>
          <Link href="/trainer/clients?f=pt" className={s.chip}><span className={s.ic}><Dumbbell size={17} /></span><div><strong>{ptCount}</strong><span>PT clients</span></div></Link>
          <Link href="/trainer/clients?f=online" className={s.chip}><span className={s.ic}><MonitorSmartphone size={17} /></span><div><strong>{onlineCount}</strong><span>online clients</span></div></Link>
          <Link href="/trainer/reviews" className={`${s.chip} ${toReview ? s.chipHot : ""}`}><span className={s.ic}><ClipboardCheck size={17} /></span><div><strong>{toReview}</strong><span>{toReview === 1 ? "check-in" : "check-ins"} to review</span></div></Link>
        </section>

        <section className="m-card" aria-labelledby="tlH">
          <div className={s.secH}><h2 id="tlH">Your sessions</h2><span className={s.sp} /><span className={s.meta}>{openToday ? `${openToday} to go` : todays.length ? "All wrapped up" : ""}</span></div>
          {todays.length === 0 ? (
            <div className={s.empty}><CalendarX2 size={22} /><b>No PT sessions today</b><span>A good day to plan next week and review check-ins.</span></div>
          ) : (
            <ol className={s.timeline}>
              {todays.map((t) => {
                const hhmm = timeOf(t.at);
                const past = t.at.getTime() <= now.getTime();
                const badge = STATUS[t.status] ?? (past ? { label: "To confirm", cls: "b-pend" } : { label: "Upcoming", cls: "b-info" });
                return (
                  <li key={t.id} className={t.status === "done" ? s.isDone : t.status === "missed" ? s.isMissed : undefined}>
                    <div className={s.sess}>
                      <div className={s.sessTop}>
                        <time dateTime={t.at.toISOString()}>{hhmm}</time>
                        <span className={s.meta}>{t.durationMin} min</span>
                        <span className={s.sp} />
                        <span className={`badge ${badge.cls}`}>{badge.label}</span>
                      </div>
                      <div className={s.who}>
                        <div className="av" aria-hidden="true">{initials(t.name)}</div>
                        <Link href={`/trainer/clients/${t.memberId}`}><b>{t.name}</b><span>{t.focus ?? "Personal training"}</span></Link>
                      </div>
                      {t.status === "scheduled" ? (
                        <ToastForm action={markSessionAction} className={s.sessAct} aria-label={`Update ${t.name}'s session`}>
                          <input type="hidden" name="sessionId" value={t.id} />
                          <SubmitButton className="btn btn-p btn-sm" name="status" value="done"><Check size={15} />Mark done</SubmitButton>
                          <SubmitButton className={`btn btn-sm ${s.btnMiss}`} name="status" value="missed"><X size={15} />Missed</SubmitButton>
                        </ToastForm>
                      ) : t.status === "done" ? (
                        <div className={s.sessNote}><MessageCircle size={14} />Diet follow-up sent on WhatsApp</div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="m-card" aria-labelledby="upH">
          <div className={s.secH}><h2 id="upH">Coming up</h2></div>
          {upcoming.length === 0 ? (
            <div className={s.empty}><CalendarClock size={22} /><b>Nothing booked yet</b><span>New PT sessions will show up here.</span></div>
          ) : (
            <ul className={s.list}>
              {upcoming.map((u) => (
                <li key={u.id}>
                  <Link className={s.rowLink} href={`/trainer/clients/${u.memberId}`}>
                    <div className="av" aria-hidden="true">{initials(u.name)}</div>
                    <div><b>{u.name}</b><span className={s.sub}>{fmtWhen(u.at, today)}</span></div>
                  </Link>
                  <span className="badge b-muted">{u.focus ?? "PT"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
