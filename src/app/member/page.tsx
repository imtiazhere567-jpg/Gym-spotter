import Link from "next/link";
import { AlertTriangle, CalendarDays, Check, Flame, MapPin, Salad } from "lucide-react";
import { initials } from "@/components/Logo";
import { addDays, at, dayOf, fmtDay, fmtDayWeek, fmtMoney, fmtTime, mondayOf, timeOf } from "@/lib/dates";
import { feeState, greeting, loadMe } from "./_shared/data";
import { activeDiet, sessionsBetween, upcomingSessions } from "./_shared/pt";
import { DietStrip } from "./_shared/Diet";
import { Empty, FeeRing, LogoutButton } from "./_shared/ui";
import Checkout from "./_shared/Checkout";
import s from "./_shared/app.module.css";

export const metadata = { title: "Home" };

export default async function MemberHome() {
  const me = await loadMe("member");
  const { db, member, pkg, trainer, now, today, first, name } = me;
  const fee = await feeState(db, member.id, pkg?.months ?? 1, today);
  const next = member.hasPt ? (await upcomingSessions(db, member.id, now, 1))[0] : undefined;
  const diet = await activeDiet(db, member.id);
  const monday = mondayOf(today);
  const week = member.hasPt ? await sessionsBetween(db, member.id, at(monday), at(addDays(monday, 7))) : [];
  const weekDone = week.filter((w) => w.status === "done").length;
  const weekLeft = week.filter((w) => w.status === "scheduled").length;

  const nextDay = next ? dayOf(next.scheduledAt) : null;
  const when = nextDay === today ? "Today" : nextDay === addDays(today, 1) ? "Tomorrow" : nextDay ? fmtDayWeek(nextDay) : "";
  const remind = fee ? addDays(fee.dueDate, -3) : null;

  return (
    <>
      <header className={s.head}>
        <span className={s.av} aria-hidden="true">{initials(name)}</span>
        <div>
          <h1>{greeting(now)}, {first}</h1>
          <p>{fmtDayWeek(today)} · Spotter Fitness</p>
        </div>
        <span className={s.sp} />
        <LogoutButton />
      </header>

      <main className="m-body">
        {member.hasPt && (
          next ? (
            <section className={s.volt} aria-labelledby="ptTitle">
              <div className="m-row">
                <span className={s.lbl}>Next PT session</span>
                <span className={`badge ${s.voltBadge}`}>{when}</span>
              </div>
              <div>
                <h2 id="ptTitle">{fmtTime(timeOf(next.scheduledAt))}{(next.focus ?? next.scheduleFocus) ? ` · ${next.focus ?? next.scheduleFocus}` : ""}</h2>
                <div className={s.meta}><MapPin size={16} />Spotter Fitness, Brooklyn · {next.durationMin} min</div>
              </div>
              {trainer && (
                <div className={s.trainer}>
                  <span className={s.av} aria-hidden="true">{initials(trainer.name)}</span>
                  <div><b>{trainer.first}</b><small>{trainer.specialty}</small></div>
                  <span className={s.sp} />
                  <Link className="btn btn-ink btn-sm" href="/member/schedule"><CalendarDays size={15} />Schedule</Link>
                </div>
              )}
            </section>
          ) : (
            <section className="m-card">
              <Empty icon={<CalendarDays size={22} />} title="No PT sessions coming up">Your trainer will add your next sessions soon.</Empty>
            </section>
          )
        )}

        <section className="m-card" aria-labelledby="feeTitle">
          <div className={s.cardH}>
            <h2 id="feeTitle">Fee status</h2><span className={s.sp} />
            {fee && (
              <span className={`badge ${fee.badgeClass}`}>
                {fee.kind === "paid" ? <Check size={13} /> : fee.kind === "overdue" ? <AlertTriangle size={13} /> : null}
                {fee.badge}
              </span>
            )}
          </div>
          {fee ? (
            <>
              <div className={s.fee}>
                <FeeRing daysLeft={fee.daysLeft} cycleDays={fee.cycleDays} />
                <div>
                  <div className={s.amt}>{fmtMoney(fee.amount)} <span>{pkg?.name}</span></div>
                  <dl className={s.dl}>
                    <dt>Next due</dt><dd>{fmtDay(fee.dueDate)}</dd>
                    {fee.kind === "overdue" ? (
                      <><dt>Status</dt><dd style={{ color: "#F87171" }}>{-fee.daysLeft} day{fee.daysLeft === -1 ? "" : "s"} late</dd></>
                    ) : remind && remind > today ? (
                      <><dt>Reminder</dt><dd>{fmtDay(remind)} on WhatsApp</dd></>
                    ) : null}
                  </dl>
                </div>
              </div>
              {fee.payable && (
                <Checkout role="member" amount={fee.amount} amountLabel={fmtMoney(fee.amount)}
                  forLabel={`${pkg?.name ?? "Fee"} · due ${fmtDay(fee.dueDate)}`} />
              )}
            </>
          ) : (
            <p className={s.small}>Nothing to pay right now.</p>
          )}
          <Link className="link" href="/member/fees">See fees and receipts →</Link>
        </section>

        {diet && diet.meals.length > 0 ? (
          <section aria-label="Today's diet" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <DietStrip memberId={member.id} day={today} meals={diet.meals} />
            <Link className="link" href="/member/diet">Open diet plan →</Link>
          </section>
        ) : (
          <section className="m-card">
            <Empty icon={<Salad size={22} />} title="No diet plan yet">{trainer ? `${trainer.first} will share your meal plan here.` : "Your trainer will share your meal plan here."}</Empty>
          </section>
        )}

        {member.hasPt && week.length > 0 && (
          <section className="m-card" style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <span className={s.av} style={{ color: "var(--volt-400)" }} aria-hidden="true"><Flame size={18} /></span>
            <div style={{ flex: 1 }}>
              <b className={s.white}>{weekDone} of {week.length} sessions this week</b>
              <div className={s.small}>
                {weekDone === week.length ? "Week complete. Brilliant work!" : weekLeft === 0 ? "No more sessions this week." : `${weekLeft} to go. Keep it up.`}
              </div>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
