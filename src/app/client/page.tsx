import Link from "next/link";
import { CalendarCheck2, Camera, Check, Clapperboard, CreditCard, Dumbbell, ListChecks, Moon, Play, Scale, User, Wallet } from "lucide-react";
import { initials } from "@/components/Logo";
import { DAY_NAMES, diffDays, fmtDay, fmtDayWeek, fmtMoney, mondayOf, weekday } from "@/lib/dates";
import { feeState, greeting, loadMe } from "@/app/member/_shared/data";
import { isRestDay, isoDay, latestProgress, weekPlan } from "@/app/member/_shared/workout";
import { assignedVideos } from "@/app/member/_shared/videos";
import { Empty, LogoutButton, VideoCard } from "@/app/member/_shared/ui";
import s from "@/app/member/_shared/app.module.css";

export const metadata = { title: "Home" };

export default async function ClientHome() {
  const me = await loadMe("client");
  const { db, member, pkg, trainer, now, today, first, name } = me;
  const fee = await feeState(db, member.id, pkg?.months ?? 1, today);
  const monday = mondayOf(today);
  const wp = await weekPlan(db, member.id, monday);
  const todayItems = wp ? wp.items.filter((i) => i.dayOfWeek === isoDay(today)) : [];
  const rest = isRestDay(todayItems);
  const done = todayItems.filter((i) => i.done).length;
  const pct = todayItems.length ? Math.round((done / todayItems.length) * 100) : 0;
  const assigned = await assignedVideos(db, member.id);
  const latest = await latestProgress(db, member.id);
  const checkedIn = latest?.weekStart === monday;
  const weeks = Math.max(1, Math.floor(diffDays(member.joiningDate, today) / 7));
  const coach = trainer?.first ?? "your coach";

  return (
    <>
      <header className={s.head}>
        <span className={s.av} aria-hidden="true">{initials(name)}</span>
        <div>
          <h1>{greeting(now)}, {first}</h1>
          <p>{fmtDayWeek(today)}{trainer ? ` · ${weeks} weeks with ${trainer.first}` : " · Spotter Online"}</p>
        </div>
        <span className={s.sp} />
        <LogoutButton />
      </header>

      <main className="m-body">
        {fee && fee.payable ? (
          <section className={`m-card ${s.alert} ${fee.kind === "overdue" ? s.alertOver : ""}`} aria-labelledby="feeAmt">
            <span className={s.ic}><Wallet size={18} /></span>
            <div>
              <span className={`badge ${fee.badgeClass}`}>{fee.kind === "today" ? "Fee due today" : fee.kind === "overdue" ? `Fee overdue · ${-fee.daysLeft} day${fee.daysLeft === -1 ? "" : "s"}` : `Fee due in ${fee.daysLeft} day${fee.daysLeft === 1 ? "" : "s"}`}</span>
              <strong id="feeAmt">{fmtMoney(fee.amount)}</strong>
              <p>
                {pkg?.name ?? "Your plan"} · due {fmtDayWeek(fee.dueDate)}.{" "}
                {fee.kind === "overdue" ? "Please clear it so your coaching carries on." : "Pay in a minute and your plan carries on."}
              </p>
            </div>
            <div className={s.row}>
              <Link className="btn btn-p" href="/client/fees?pay=1"><CreditCard size={18} />Pay now</Link>
              <Link className="btn btn-s" href="/client/fees">Invoices</Link>
            </div>
          </section>
        ) : (
          <Link href="/client/fees" className="m-card" style={{ flexDirection: "row", alignItems: "center", gap: 12, textDecoration: "none" }}>
            <span className={s.av} style={{ color: "#4ADE80" }} aria-hidden="true"><Check size={18} /></span>
            <div style={{ flex: 1 }}>
              <b className={s.white}>{fee ? `Paid until ${fmtDay(fee.dueDate)}` : "Fees are all clear"}</b>
              <div className={s.small}>{pkg?.name ?? "Online plan"} · {fmtMoney(member.feeAmount)} · see invoices</div>
            </div>
          </Link>
        )}

        {!wp ? (
          <section className="m-card">
            <Empty icon={<ListChecks size={22} />} title="This week's plan is on its way">{trainer ? `${trainer.first} is putting your workouts together.` : "Your coach is putting your workouts together."}</Empty>
          </section>
        ) : rest ? (
          <section className={`m-card ${s.wk}`} aria-labelledby="wkTitle">
            <span className={s.kicker}>Today · {DAY_NAMES[weekday(today)]}</span>
            <h2 id="wkTitle">{todayItems[0]?.dayTitle ?? "Rest day"}</h2>
            <div className={s.wkFacts}><span><Moon size={15} />{todayItems[0]?.exercise ?? "Recovery day"}</span></div>
            <Link className="btn btn-s btn-block" href="/client/plan">See this week&apos;s plan</Link>
          </section>
        ) : (
          <section className={`m-card ${s.wk}`} aria-labelledby="wkTitle">
            <svg className={s.deco} width="120" height="120" viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="70" cy="50" r="48" fill="none" stroke="#30363D" strokeWidth="14" />
              <path d="M70 2a48 48 0 0 1 48 48" fill="none" stroke="#C5F82A" strokeWidth="14" strokeLinecap="round" opacity=".25" />
            </svg>
            <span className={s.kicker}>Today · {DAY_NAMES[weekday(today)]}</span>
            <h2 id="wkTitle">{todayItems[0]?.dayTitle ?? "Workout"}</h2>
            <div className={s.wkFacts}>
              <span><Dumbbell size={15} />{todayItems.length} exercise{todayItems.length === 1 ? "" : "s"}</span>
              {trainer && <span><User size={15} />Set by {trainer.first}</span>}
            </div>
            <div className={s.barL}><span>Progress</span><b className="num">{done} of {todayItems.length} done</b></div>
            <div className="bar" role="progressbar" aria-label="Exercises done today" aria-valuemin={0} aria-valuemax={todayItems.length} aria-valuenow={done}><i style={{ width: `${pct}%` }} /></div>
            <Link className="btn btn-p btn-block" href="/client/plan" style={{ marginTop: 6 }}>
              {done === todayItems.length ? <><Check size={18} />Workout complete</> : <><Play size={18} />{done === 0 ? "Start workout" : "Continue workout"}</>}
            </Link>
          </section>
        )}

        <section aria-labelledby="hvTitle" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className={s.cardH}>
            <h2 id="hvTitle">Assigned videos</h2>
            {assigned.length > 0 && <span className={s.small}>from {assigned[0].coach.split(" ")[0]}</span>}
            <span className={s.sp} />
            <Link className="link" href="/client/videos">See all</Link>
          </div>
          {assigned.length === 0 ? (
            <div className="m-card"><Empty icon={<Clapperboard size={22} />} title="No videos assigned yet">Browse the library while {coach} picks some for you.</Empty></div>
          ) : (
            <div className={s.hrow}>
              {assigned.map((v) => <VideoCard key={v.id} v={v} by={v.coach.split(" ")[0]} />)}
            </div>
          )}
        </section>

        {checkedIn ? (
          <section className={`m-card ${s.checkin}`} aria-labelledby="ciTitle">
            <span className={s.ic} style={{ color: "#4ADE80", background: "rgb(21 128 61 / .2)" }}><CalendarCheck2 size={18} /></span>
            <div><b id="ciTitle" className={s.white}>Check-in sent for this week</b><p>{latest!.weightKg.toFixed(1)} lb. {latest!.trainerFeedback ? `${coach} replied.` : `${trainer ? trainer.first : "Your coach"} will review it soon.`}</p></div>
            <Link className="btn btn-s" href="/client/progress">See progress</Link>
          </section>
        ) : (
          <section className={`m-card ${s.checkin}`} aria-labelledby="ciTitle">
            <span className={s.ic}><Scale size={18} /></span>
            <div><b id="ciTitle" className={s.white}>Weekly check-in due</b><p>Log your weight and a progress photo so {coach} can review your week.</p></div>
            <Link className="btn btn-s" href="/client/progress#checkin"><Camera size={18} />Add check-in</Link>
          </section>
        )}
      </main>
    </>
  );
}
