import Link from "next/link";
import { inArray } from "drizzle-orm";
import { ListChecks, Moon } from "lucide-react";
import { videos } from "@/db/schema";
import { initials } from "@/components/Logo";
import { DAY_NAMES, addDays, fmtDay, mondayOf } from "@/lib/dates";
import { loadMe } from "@/app/member/_shared/data";
import { isRestDay, isoDay, weekPlan } from "@/app/member/_shared/workout";
import { Empty } from "@/app/member/_shared/ui";
import ExerciseList from "./ExerciseList";
import s from "@/app/member/_shared/app.module.css";

export const metadata = { title: "Plan" };

export default async function ClientPlan({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const sp = await searchParams;
  const { db, member, trainer, today, first } = await loadMe("client");
  const monday = mondayOf(today);
  const todayN = isoDay(today);
  const reqDay = Number(sp.day);
  const day = Number.isInteger(reqDay) && reqDay >= 1 && reqDay <= 7 ? reqDay : todayN;
  const date = addDays(monday, day - 1);
  const wp = await weekPlan(db, member.id, monday);
  const coach = trainer?.first ?? "Your coach";

  const header = (
    <header className={s.head}>
      <div><h1>Workout plan</h1><p>Week of {fmtDay(monday)}{member.goal ? ` · ${member.goal.toLowerCase()}` : ""}</p></div>
    </header>
  );

  if (!wp) {
    return (
      <>
        {header}
        <main className="m-body">
          <section className="m-card">
            <Empty icon={<ListChecks size={22} />} title="No plan for this week yet">{coach} will post your workouts here. We&apos;ll let you know on WhatsApp.</Empty>
          </section>
        </main>
      </>
    );
  }

  const byDay = (d: number) => wp.items.filter((i) => i.dayOfWeek === d);
  const items = byDay(day);
  const rest = isRestDay(items);
  const vidIds = items.map((i) => i.videoId).filter((v): v is number => v != null);
  const vids = vidIds.length ? await db.select({ id: videos.id, url: videos.url, title: videos.title }).from(videos).where(inArray(videos.id, vidIds)) : [];
  const title = items[0]?.dayTitle ?? (rest ? "Rest day" : "Workout");
  const n = items.filter((i) => i.done).length;
  const when = day === todayN ? "Today" : day < todayN ? "Earlier this week" : `${DAY_NAMES[(day % 7)]} ${fmtDay(date)}`;

  return (
    <>
      {header}
      <main className="m-body">
        <nav className={s.days} aria-label="Day of the week">
          {Array.from({ length: 7 }, (_, i) => {
            const d = i + 1;
            const di = byDay(d);
            const r = isRestDay(di);
            const complete = !r && di.length > 0 && di.every((x) => x.done);
            const dt = addDays(monday, i);
            return (
              <Link key={d} href={`/client/plan?day=${d}`} aria-current={d === day ? "page" : undefined}
                className={d === todayN ? s.dToday : ""} scroll={false}
                aria-label={`${DAY_NAMES[d % 7]} ${fmtDay(dt)}, ${di[0]?.dayTitle ?? (r ? "rest" : "workout")}${complete ? ", done" : ""}${d === todayN ? ", today" : ""}`}>
                <small>{DAY_NAMES[d % 7]}</small>
                <b>{Number(dt.slice(8))}</b>
                <span className={`${s.mk} ${r ? s.mkRest : complete ? s.mkDone : ""}`} />
              </Link>
            );
          })}
        </nav>

        <div className={s.dayh}>
          <div>
            <h2>{title}</h2>
            <p>{rest ? `${DAY_NAMES[day % 7]} ${fmtDay(date)}` : `${when} · ${items.length} exercise${items.length === 1 ? "" : "s"}`}</p>
          </div>
          <span className={s.sp} />
          {rest ? <span className="badge b-muted">Rest</span> : n === items.length ? <span className="badge b-paid">Done</span> : day === todayN ? <span className="badge b-info">Today</span> : null}
        </div>

        {rest ? (
          <section className="m-card" style={{ alignItems: "center", textAlign: "center", padding: "28px 16px" }}>
            <span className={s.av} style={{ width: 56, height: 56, borderRadius: 16, color: "var(--volt-400)" }} aria-hidden="true"><Moon size={26} /></span>
            <h2>Recovery day</h2>
            <p className={s.small}>{items[0]?.exercise ?? "Let your muscles recover."} Sleep well and keep your water up.</p>
          </section>
        ) : (
          <ExerciseList
            key={`${wp.plan.id}-${day}`}
            dayTitle={title}
            firstName={first}
            coach={coach}
            items={items.map((i) => {
              const v = vids.find((x) => x.id === i.videoId);
              return {
                id: i.id, exercise: i.exercise, done: i.done,
                detail: i.sets != null && i.reps ? `${i.sets} × ${i.reps}` : i.reps ?? (i.sets != null ? `${i.sets} sets` : ""),
                videoUrl: v?.url ?? null, videoTitle: v?.title ?? null,
              };
            })}
          />
        )}

        {trainer && !rest && (
          <div className={s.from} style={{ alignItems: "flex-start" }}>
            <span className={`${s.av} ${s.avSm}`} aria-hidden="true">{initials(trainer.name)}</span>
            <p className={s.small}>Rest 60–90 seconds between sets. If a set feels too easy, slow the lowering part down to 3 seconds. Questions? Message {trainer.first} on WhatsApp.</p>
          </div>
        )}
      </main>
    </>
  );
}
