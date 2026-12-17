import MobileChoice from "@/components/MobileChoice";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, isNotNull, or } from "drizzle-orm";
import { ChevronLeft, ClipboardList, LineChart, NotebookPen, PlayCircle } from "lucide-react";
import { getDb } from "@/db";
import { dietMeals, dietPlans, progressEntries, ptSchedules, ptSessions, videos, workoutItems, workoutPlans } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { DAY_NAMES, dayOf, fmtDay, fmtDayLong, fmtDayWeek, fmtMoney, mondayOf, timeOf, weekday } from "@/lib/dates";
import { initials } from "@/components/Logo";
import { fmtWhen, getTrainerCtx, listClients, scheduleLabel } from "../../_lib/data";
import Sparkline from "../../_lib/Sparkline";
import { SubmitButton, ToastForm } from "../../_lib/ToastForm";
import DietEditor, { type DietData } from "./DietEditor";
import { addNoteAction } from "./actions";
import s from "../../_lib/trainer.module.css";

export const metadata = { title: "Client" };

const TABS = [
  { key: "diet", label: "Diet" },
  { key: "workout", label: "Workout" },
  { key: "progress", label: "Progress" },
  { key: "notes", label: "Notes" },
] as const;
type TabKey = (typeof TABS)[number]["key"];
const DOW = ["", "MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

export default async function ClientDetail({ params, searchParams }: {
  params: Promise<{ memberId: string }>; searchParams: Promise<{ tab?: string }>;
}) {
  const { memberId: raw } = await params;
  const { tab: rawTab } = await searchParams;
  const tab: TabKey = (TABS.find((t) => t.key === rawTab)?.key ?? "diet");
  const memberId = Number(raw);
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const now = await getNow(db);
  const today = dayOf(now);
  const c = (await listClients(db, trainer.id, today, now)).find((x) => x.member.id === memberId);
  if (!c) notFound();
  const online = c.member.type === "online";
  const first = c.name.split(" ")[0];

  return (
    <>
      <header className="m-top" style={{ flexDirection: "column", alignItems: "stretch" }}>
        <div className={s.backRow}><Link href="/trainer/clients"><ChevronLeft size={16} />Clients</Link></div>
        <div className={s.profile}>
          <div className={s.avLg} aria-hidden="true">{initials(c.name)}</div>
          <div>
            <h1>{c.name}</h1>
            <div className={s.tags}>
              <span className="badge b-muted">{c.pkgName} · {fmtMoney(c.member.feeAmount)}</span>
              <span className={`badge ${c.fee.cls}`}>{c.fee.label}</span>
              {c.member.goal && <span className="badge b-info">{c.member.goal}</span>}
            </div>
          </div>
        </div>
      </header>

      <main className="m-body">
        <div className={s.facts}>
          <div className={s.fact}>
            <span>{online ? "Coaching" : "PT schedule"}</span>
            <b>{c.schedule ? scheduleLabel(c.schedule.days, c.schedule.startTime) : online ? "Online · weekly check-ins" : "No PT schedule"}</b>
          </div>
          <div className={s.fact}><span>Next fee due</span><b className="num">{fmtDayLong(c.member.nextDueDate)}</b></div>
          <div className={s.fact}><span>{online ? "Last check-in" : "Next session"}</span>
            <b>{online ? (c.lastCheckin ? fmtDay(dayOf(c.lastCheckin.createdAt)) : "None yet") : c.nextSession ? fmtWhen(c.nextSession, today) : "None booked"}</b>
          </div>
          <div className={s.fact}><span>Member since</span><b className="num">{fmtDayLong(c.member.joiningDate)}</b></div>
        </div>

        <MobileChoice label="Client section" value={tab} options={TABS.map((t) => ({ value: t.key, label: t.label, href: `/trainer/clients/${memberId}?tab=${t.key}` }))} />
        <nav className={`${s.seg} hide-m`} aria-label="Client sections">
          {TABS.map((t) => (
            <Link key={t.key} href={`/trainer/clients/${memberId}?tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined} scroll={false}>{t.label}</Link>
          ))}
        </nav>

        {tab === "diet" && <DietTab memberId={memberId} />}
        {tab === "workout" && <WorkoutTab memberId={memberId} today={today} first={first} />}
        {tab === "progress" && <ProgressTab memberId={memberId} first={first} />}
        {tab === "notes" && <NotesTab memberId={memberId} first={first} now={now} />}
      </main>
    </>
  );
}

async function DietTab({ memberId }: { memberId: number }) {
  const db = await getDb();
  const plan = await db.query.dietPlans.findFirst({
    where: and(eq(dietPlans.memberId, memberId), eq(dietPlans.active, true)),
    orderBy: desc(dietPlans.id),
  });
  const meals = plan ? await db.select().from(dietMeals).where(eq(dietMeals.dietPlanId, plan.id)).orderBy(asc(dietMeals.timeOfDay)) : [];
  const n = (v: number | null) => (v == null ? "" : String(v));
  const initial: DietData = {
    title: plan?.title ?? "",
    kcalTarget: n(plan?.kcalTarget ?? null),
    proteinTarget: n(plan?.proteinTarget ?? null),
    notes: plan?.notes ?? "",
    postWorkoutNote: plan?.postWorkoutNote ?? "",
    meals: plan
      ? meals.map((m) => ({ label: m.label, timeOfDay: m.timeOfDay, description: m.description, kcal: n(m.kcal), protein: n(m.protein) }))
      : [
        { label: "Breakfast", timeOfDay: "08:00", description: "", kcal: "", protein: "" },
        { label: "Lunch", timeOfDay: "13:30", description: "", kcal: "", protein: "" },
        { label: "Dinner", timeOfDay: "21:00", description: "", kcal: "", protein: "" },
      ],
  };
  return <DietEditor key={plan?.id ?? "new"} memberId={memberId} initial={initial} isNew={!plan} />;
}

async function WorkoutTab({ memberId, today, first }: { memberId: number; today: string; first: string }) {
  const db = await getDb();
  const week = mondayOf(today);
  const plan = await db.query.workoutPlans.findFirst({ where: and(eq(workoutPlans.memberId, memberId), eq(workoutPlans.weekStart, week)) });
  const items = plan
    ? await db.select({ item: workoutItems, video: videos.title })
      .from(workoutItems).leftJoin(videos, eq(videos.id, workoutItems.videoId))
      .where(eq(workoutItems.workoutPlanId, plan.id)).orderBy(asc(workoutItems.dayOfWeek), asc(workoutItems.sort))
    : [];
  const todayDow = ((weekday(today) + 6) % 7) + 1;
  const days = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ d, items: items.filter((i) => i.item.dayOfWeek === d) })).filter((x) => x.items.length);

  return (
    <section className={s.stack} aria-label="This week's workout">
      <div className={s.secH}>
        <h2>Week of {fmtDay(week)}</h2><span className={s.sp} />
        <Link className="link" href={`/trainer/plans?member=${memberId}&week=${week}`}>Edit in Plans</Link>
      </div>
      {days.length === 0 ? (
        <div className="m-card"><div className={s.empty}><ClipboardList size={22} /><b>No plan for this week</b>
          <span>Build {first}&apos;s week in Plans.</span>
          <Link className="btn btn-p btn-sm" href={`/trainer/plans?member=${memberId}&week=${week}`}>Open Plans</Link></div></div>
      ) : (
        <ul className={s.wk}>
          {days.map(({ d, items: its }) => {
            const title = its[0].item.dayTitle ?? "Workout";
            const rest = /rest/i.test(title);
            const allDone = its.every((i) => i.item.done);
            return (
              <li key={d} className={`${s.day} ${d === todayDow ? s.dayToday : ""} ${rest ? s.dayRest : ""}`}>
                <div className={s.dayH}>
                  <span className={s.d}>{DOW[d]}</span><b>{title}</b><span className={s.sp} />
                  {!rest && allDone && <span className="badge b-paid">Done</span>}
                  {!rest && !allDone && d === todayDow && <span className="badge b-pend">Today</span>}
                </div>
                {!rest && (
                  <ul className={s.ex}>
                    {its.map(({ item, video }) => (
                      <li key={item.id}>
                        {item.exercise}
                        {video && <span className={s.vid}><PlayCircle size={12} />Video</span>}
                        <span className={s.sets}>{item.sets ? `${item.sets} × ${item.reps ?? ""}` : item.reps ?? ""}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

async function ProgressTab({ memberId, first }: { memberId: number; first: string }) {
  const db = await getDb();
  const entries = await db.select().from(progressEntries).where(eq(progressEntries.memberId, memberId)).orderBy(asc(progressEntries.weekStart));
  if (!entries.length) {
    return <div className="m-card"><div className={s.empty}><LineChart size={22} /><b>No check-ins yet</b><span>{first}&apos;s weekly weigh-ins will show up here.</span></div></div>;
  }
  const firstKg = entries[0].weightKg, lastKg = entries[entries.length - 1].weightKg;
  const change = lastKg - firstKg;
  return (
    <>
      <section className="m-card" aria-label="Weight trend">
        <div className={s.secH}><span className="label">Weight · {entries.length} {entries.length === 1 ? "week" : "weeks"}</span><span className={s.sp} />
          <span className={`num ${change <= 0 ? s.down : s.up}`} style={{ fontWeight: 600 }}>{change > 0 ? "+" : change < 0 ? "−" : ""}{Math.abs(change).toFixed(1)} lb</span></div>
        <Sparkline points={entries.map((e) => ({ day: e.weekStart, kg: e.weightKg }))} />
      </section>
      <section className="m-card" aria-label="Weigh-ins">
        <ul className={s.weights}>
          {[...entries].reverse().map((e, i, arr) => {
            const prev = arr[i + 1];
            const d = prev ? e.weightKg - prev.weightKg : null;
            return (
              <li key={e.id}>
                <span>Week of {fmtDay(e.weekStart)}{!e.reviewedAt && <span className="badge b-pend" style={{ marginLeft: 6 }}>To review</span>}</span>
                <span className="num"><b>{e.weightKg.toFixed(1)} lb</b>
                  {d != null && <span className={d <= 0 ? s.down : s.up} style={{ marginLeft: 8 }}>{d > 0 ? "+" : d < 0 ? "−" : "±"}{Math.abs(d).toFixed(1)}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

async function NotesTab({ memberId, first, now }: { memberId: number; first: string; now: Date }) {
  const db = await getDb();
  const sessions = await db
    .select({ id: ptSessions.id, at: ptSessions.scheduledAt, status: ptSessions.status, notes: ptSessions.notes, focus: ptSessions.focus })
    .from(ptSessions)
    .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
    .where(and(eq(ptSchedules.memberId, memberId), or(isNotNull(ptSessions.notes), eq(ptSessions.status, "done"), eq(ptSessions.status, "missed"))))
    .orderBy(desc(ptSessions.scheduledAt))
    .limit(8);
  const past = sessions.filter((x) => x.at <= now || x.notes);
  const lastDone = past.find((x) => x.status === "done");
  const reviews = await db.select().from(progressEntries)
    .where(and(eq(progressEntries.memberId, memberId), isNotNull(progressEntries.trainerFeedback)))
    .orderBy(desc(progressEntries.weekStart)).limit(5);

  return (
    <section className={s.stack} aria-label="Notes">
      {past.length === 0 && reviews.length === 0 && (
        <div className="m-card"><div className={s.empty}><NotebookPen size={22} /><b>No notes yet</b><span>Notes you add after sessions show up here.</span></div></div>
      )}
      {past.length > 0 && (
        <div className="m-card">
          <h2>Recent sessions</h2>
          {past.map((x) => (
            <div key={x.id} className={s.note}>
              {x.notes ?? <span className="m-muted">{x.status === "missed" ? "Missed session." : "No notes."}</span>}
              <small>{fmtDayWeek(dayOf(x.at))} · {timeOf(x.at)} · {x.focus ?? "PT"} · {x.status === "done" ? "Done" : x.status === "missed" ? "Missed" : x.status}</small>
            </div>
          ))}
        </div>
      )}
      {reviews.length > 0 && (
        <div className="m-card">
          <h2>Check-in feedback</h2>
          {reviews.map((r) => (
            <div key={r.id} className={s.note}>{r.trainerFeedback}<small>Week of {fmtDay(r.weekStart)}</small></div>
          ))}
        </div>
      )}
      {lastDone ? (
        <ToastForm action={addNoteAction} className="m-card" resetOnSuccess aria-label="Add a note">
          <input type="hidden" name="memberId" value={memberId} />
          <label className={s.fieldLbl} htmlFor="newNote">New note · saved to {DAY_NAMES[weekday(dayOf(lastDone.at))]} {fmtDay(dayOf(lastDone.at))} session</label>
          <textarea id="newNote" name="note" className={s.textarea} required placeholder={`What should you remember for ${first}'s next session?`} />
          <SubmitButton className="btn btn-s btn-block" pendingText="Saving…"><NotebookPen size={16} />Save note</SubmitButton>
        </ToastForm>
      ) : (
        <p className="m-muted" style={{ fontSize: 12.5, textAlign: "center" }}>You can add notes once {first} has finished a PT session.</p>
      )}
    </section>
  );
}

