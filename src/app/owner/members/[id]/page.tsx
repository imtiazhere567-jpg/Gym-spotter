import { payRef } from "../../../invoice/Receipt";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { CalendarClock, Check, ChevronRight, Hourglass, Inbox, Mail, MapPin, Phone, Salad, Scale, AlertTriangle } from "lucide-react";
import { getDb } from "@/db";
import { dietMeals, dietPlans, invoices, payments, progressEntries, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { getNow, getToday } from "@/lib/clock";
import { DAY_NAMES, addDays, dayOf, diffDays, fmtDay, fmtDayLong, fmtDayWeek, fmtMoney, fmtTime, monthName, timeOf, weekday } from "@/lib/dates";
import { refreshFeeStatuses } from "@/lib/fees";
import { requireRole } from "@/lib/session";
import { initials } from "@/components/Logo";
import { MarkPaidButton, RemindButton } from "../../_lib/FeeButtons";
import { MESSAGE_TYPE_TITLE, feeState, getMember, listTrainers, messageCategory, messageTypeBadge, packagesWithCounts, recentMessages } from "../../_lib/queries";
import { ChannelIcon, ChannelLabel, FeeBadge, StatusBadge, TypeBadge, fmtPhone } from "../../_lib/ui";
import s from "../../_lib/owner.module.css";
import EditMemberDrawer from "./EditMemberDrawer";

export const dynamic = "force-dynamic";

const METHOD: Record<string, string> = { cash: "Cash · front desk", card: "Card · front desk", online: "Online checkout", bank: "Bank transfer" };
const WEEK: number[] = [1, 2, 3, 4, 5, 6, 0];

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  const m = await getMember(db, Number(id) || 0);
  return { title: m ? m.name : "Member" };
}

function periodLabel(start: string, end: string, months: number) {
  if (months <= 1) return `${monthName(Number(start.slice(5, 7)))} ${start.slice(0, 4)}`;
  return `${fmtDay(start)} – ${fmtDayLong(end)}`;
}

export default async function MemberDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("owner");
  const { id } = await params;
  const memberId = Number(id);
  if (!Number.isInteger(memberId) || memberId <= 0) notFound();
  const db = await getDb();
  const now = await getNow(db);
  const today = await getToday(db);
  await refreshFeeStatuses(db, today);
  const m = await getMember(db, memberId);
  if (!m) notFound();
  const first = m.name.split(" ")[0];

  const [pays, schedule, plan, progress, messages, pkgs, trainerList] = await Promise.all([
    db
      .select({ p: payments, invoiceId: invoices.id, invoiceNo: invoices.invoiceNo })
      .from(payments)
      .leftJoin(invoices, eq(invoices.paymentId, payments.id))
      .where(eq(payments.memberId, m.id))
      .orderBy(desc(payments.dueDate), desc(payments.id)),
    db
      .select({ sch: ptSchedules, trainerName: users.name, specialty: trainers.specialty })
      .from(ptSchedules)
      .innerJoin(trainers, eq(trainers.id, ptSchedules.trainerId))
      .innerJoin(users, eq(users.id, trainers.userId))
      .where(and(eq(ptSchedules.memberId, m.id), eq(ptSchedules.active, true)))
      .limit(1)
      .then((r) => r[0] ?? null),
    db
      .select({ plan: dietPlans, trainerName: users.name })
      .from(dietPlans)
      .innerJoin(trainers, eq(trainers.id, dietPlans.trainerId))
      .innerJoin(users, eq(users.id, trainers.userId))
      .where(and(eq(dietPlans.memberId, m.id), eq(dietPlans.active, true)))
      .orderBy(desc(dietPlans.id))
      .limit(1)
      .then((r) => r[0] ?? null),
    db.select().from(progressEntries).where(eq(progressEntries.memberId, m.id)).orderBy(desc(progressEntries.weekStart)).limit(6),
    recentMessages(db, { userId: m.userId, limit: 15 }),
    packagesWithCounts(db),
    listTrainers(db),
  ]);

  const meals = plan ? await db.select().from(dietMeals).where(eq(dietMeals.dietPlanId, plan.plan.id)).orderBy(dietMeals.timeOfDay) : [];
  const sessions = schedule
    ? await db.select().from(ptSessions).where(and(eq(ptSessions.scheduleId, schedule.sch.id), inArray(ptSessions.status, ["scheduled", "done", "missed"]))).orderBy(ptSessions.scheduledAt)
    : [];
  const durMs = (schedule?.sch.durationMin ?? 60) * 60_000;
  const past = sessions.filter((x) => x.scheduledAt.getTime() + durMs <= now.getTime() && x.status !== "scheduled");
  const done = past.filter((x) => x.status === "done").length;
  const pct = past.length ? Math.round((done / past.length) * 100) : 0;
  const recent = past.slice(-6).reverse();
  const upcoming = sessions.find((x) => x.status === "scheduled" && x.scheduledAt.getTime() + durMs > now.getTime());

  // Fees
  const paid = pays.filter((r) => r.p.status === "paid");
  const totalPaid = paid.reduce((a, r) => a + r.p.amount, 0);
  const lateCount = paid.filter((r) => r.p.paidAt && dayOf(r.p.paidAt) > r.p.dueDate).length;
  const open = m.open;
  const state = feeState(open, today);
  const sinceMonths = Math.max(0, Math.floor(diffDays(m.joiningDate, today) / 30.44));
  const dueNote = !open ? "No open fee"
    : state.kind === "overdue" ? `${state.days} day${state.days === 1 ? "" : "s"} late · reminders every 3 days`
    : state.kind === "today" ? "Due today · reminder sent at 9:00"
    : addDays(open.dueDate, -3) > today ? `3-day reminder goes out ${fmtDay(addDays(open.dueDate, -3))}`
    : "3-day reminder already sent";

  // Progress (oldest → newest for the mini chart)
  const weights = [...progress].reverse();
  const wMax = Math.max(...weights.map((w) => w.weightKg), 1);
  const wMin = Math.min(...weights.map((w) => w.weightKg), wMax);
  const wDelta = weights.length > 1 ? weights[weights.length - 1].weightKg - weights[0].weightKg : 0;

  const sentCount = messages.filter((x) => x.status !== "queued").length;
  const queuedCount = messages.length - sentCount;

  return (
    <>
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <Link href="/owner/members">Members</Link><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">{m.name}</span>
      </nav>

      {/* Profile header */}
      <section className={`panel ${s.profile}`} aria-label="Member profile">
        <div className={s.big} aria-hidden="true">{initials(m.name)}</div>
        <div style={{ minWidth: 0 }}>
          <h1>
            {m.name}
            <FeeBadge state={state} frozen={m.status === "frozen"} />
            <TypeBadge type={m.type} />
            {m.hasPt && <span className="badge b-volt">PT</span>}
          </h1>
          <div className={s.contact}>
            <span><Phone size={15} /><span className="num">{fmtPhone(m.phone)}</span> · WhatsApp</span>
            <span><Mail size={15} />{m.email}</span>
            <span><MapPin size={15} />{m.type === "online" ? "Online coaching" : "Spotter Fitness"}</span>
          </div>
        </div>
        <div className={s.pActions}>
          {open && <MarkPaidButton paymentId={open.id} name={m.name} size="md" />}
          {open && <RemindButton paymentId={open.id} name={m.name} size="md" label="Send reminder" variant="btn-ink" />}
          <EditMemberDrawer
            memberId={m.id}
            type={m.type}
            packageId={m.packageId}
            feeAmount={m.feeAmount}
            phone={m.phone ?? ""}
            status={m.status}
            trainerId={m.trainerId}
            hasPt={m.hasPt}
            packages={pkgs.map((p) => ({ id: p.id, name: p.name, price: p.price, isOnline: p.isOnline }))}
            trainers={trainerList}
          />
        </div>
        <div className={s.facts}>
          <div><small>Package</small><strong>{m.packageName}</strong><span className={`${s.note} num`}>{fmtMoney(m.feeAmount)} / {m.packageMonths === 1 ? "month" : `${m.packageMonths} months`}</span></div>
          <div><small>Next due</small><strong className="num">{open ? fmtDayLong(open.dueDate) : "—"}</strong><span className={s.note}>{dueNote}</span></div>
          <div><small>Member since</small><strong className="num">{fmtDayLong(m.joiningDate)}</strong><span className={s.note}>{sinceMonths} month{sinceMonths === 1 ? "" : "s"} · {lateCount ? `paid late ${lateCount} time${lateCount === 1 ? "" : "s"}` : "never paid late"}</span></div>
          <div><small>Total paid</small><strong className="num">{fmtMoney(totalPaid)}</strong><span className={s.note}>{paid.length} payment{paid.length === 1 ? "" : "s"}</span></div>
        </div>
      </section>

      <section className="grid12">
        {/* Fee timeline */}
        <div className="panel c7">
          <div className="panel-h">
            <h2>Fee timeline</h2>
            {pays.length > 0 && <span className="meta">{fmtDay(pays[pays.length - 1].p.dueDate)} {pays[pays.length - 1].p.dueDate.slice(0, 4)} – now</span>}
            <span className="sp" /><Link className="link" href="/owner/fees">All invoices</Link>
          </div>
          <div className="panel-b">
            {pays.length === 0 ? (
              <div className={s.empty}><Hourglass size={22} /><b>No fees yet</b>The first fee appears here once it&apos;s billed.</div>
            ) : (
              <ol className={s.tl}>
                {pays.map(({ p, invoiceId, invoiceNo }) => {
                  if (p.status !== "paid") {
                    const st = feeState(p, today);
                    return (
                      <li key={p.id} className={st.kind === "overdue" ? s.late : s.next}>
                        <span className={s.dot}>{st.kind === "overdue" ? <AlertTriangle size={13} strokeWidth={2.5} /> : <Hourglass size={13} strokeWidth={2.5} />}</span>
                        <div>
                          <b>{st.kind === "overdue" ? "Overdue" : st.kind === "today" ? "Due today" : "Next due"} · {fmtDayLong(p.dueDate)}</b>
                          <span className={s.meta}>{periodLabel(p.periodStart, p.periodEnd, m.packageMonths)} · reminders 3 days before, on the due day, then every 3 days if late</span>
                        </div>
                        <div className={s.amt}>{fmtMoney(p.amount)}<small>{st.kind === "paid" ? <span className="badge b-pend">Upcoming</span> : <FeeBadge state={st} />}</small></div>
                      </li>
                    );
                  }
                  const paidDay = p.paidAt ? dayOf(p.paidAt) : null;
                  const lateBy = paidDay ? diffDays(p.dueDate, paidDay) : 0;
                  return (
                    <li key={p.id}>
                      <span className={s.dot}><Check size={13} strokeWidth={2.5} /></span>
                      <div>
                        <b>{periodLabel(p.periodStart, p.periodEnd, m.packageMonths)}</b>
                        <span className={s.meta}>
                          Paid {paidDay ? fmtDay(paidDay) : "—"} · {METHOD[p.method ?? ""] ?? "Paid"}{payRef(p.method, p.providerRef) ? ` · ${payRef(p.method, p.providerRef)}` : ""}
                          {p.dueDate === m.joiningDate ? " · joining day" : ""}
                          {lateBy > 0 ? ` · ${lateBy} day${lateBy === 1 ? "" : "s"} after due` : ""}
                        </span>
                        {invoiceId && <Link className={s.inv} href={`/invoice/${invoiceId}`}>{invoiceNo}</Link>}
                      </div>
                      <div className={s.amt}>{fmtMoney(p.amount)}<small>Paid</small></div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>

        <div className={`${s.stack} c5`}>
          {/* PT */}
          <div className="panel">
            <div className="panel-h">
              <h2>PT schedule</h2>
              {schedule && <span className="meta">{schedule.sch.durationMin} min sessions</span>}
              <span className="sp" />
              {schedule ? <span className="badge b-paid">Active</span> : <span className="badge b-muted">No PT</span>}
            </div>
            <div className="panel-b">
              {!schedule ? (
                <div className={s.empty}>
                  <CalendarClock size={22} />
                  <b>{first} isn&apos;t on personal training</b>
                  {m.trainerName ? `Coached by ${m.trainerName}.` : "Add PT from the front desk when they sign up for it."}
                </div>
              ) : (
                <>
                  <div className={s.coach}>
                    <div className={`av ${s.coachAv}`}>{initials(schedule.trainerName)}</div>
                    <div><b>{schedule.trainerName.split(" ")[0]}</b><span>{schedule.specialty}{schedule.sch.focus ? ` · ${schedule.sch.focus} focus` : ""}</span></div>
                  </div>
                  <div className={s.week} aria-label={`Training days: ${schedule.sch.days.map((d) => DAY_NAMES[d]).join(", ")}`}>
                    {WEEK.map((d) => (
                      <span key={d} className={[schedule.sch.days.includes(d) ? s.on : "", weekday(today) === d ? s.today : ""].join(" ")}>{DAY_NAMES[d]}</span>
                    ))}
                  </div>
                  {upcoming ? (
                    <div className={s.nextbox}>
                      <CalendarClock size={18} />
                      <div>
                        <b>{dayOf(upcoming.scheduledAt) === today ? "Today" : fmtDayWeek(dayOf(upcoming.scheduledAt))}, {fmtTime(timeOf(upcoming.scheduledAt))}</b> · {schedule.sch.durationMin} min{upcoming.focus ? ` · ${upcoming.focus}` : ""}
                        <br /><span className="muted" style={{ fontSize: 12 }}>Reminder goes to {first} at {fmtTime(timeOf(new Date(upcoming.scheduledAt.getTime() - 3_600_000)))}</span>
                      </div>
                    </div>
                  ) : (
                    <div className={s.nextbox}><CalendarClock size={18} /><div>No upcoming sessions booked yet. At {fmtTime(schedule.sch.startTime)} on training days.</div></div>
                  )}
                  <div className={s.att}>
                    <div className={s.row}><strong>{done}/{past.length}</strong><span>sessions attended</span>{past.length > 0 && <span className={s.pct}>{pct}%</span>}</div>
                    <div className={s.bar} role="img" aria-label={`${done} of ${past.length} sessions attended`}><i style={{ width: `${pct}%` }} /></div>
                    {recent.length > 0 ? (
                      <div className={s.recent} aria-label={`Last ${recent.length} sessions`}>
                        {recent.map((x) => (
                          <span key={x.id} className={x.status === "done" ? s.ok : s.miss}>{fmtDayWeek(dayOf(x.scheduledAt))}{x.status === "missed" ? " · missed" : ""}</span>
                        ))}
                      </div>
                    ) : <p className={s.small}>No past sessions yet.</p>}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Diet */}
          <div className="panel">
            <div className="panel-h">
              <h2>Diet plan</h2>{plan && <span className="meta">by {plan.trainerName.split(" ")[0]}</span>}<span className="sp" />
              {plan && <span className="badge b-info">{plan.plan.title.split(" · ")[0]}</span>}
            </div>
            <div className="panel-b">
              {!plan ? (
                <div className={s.empty}><Salad size={22} /><b>No diet plan yet</b>{m.trainerName ? `${m.trainerName.split(" ")[0]} can add one from the trainer app.` : "A trainer can add one once assigned."}</div>
              ) : (
                <>
                  <div className={s.goal}>
                    {plan.plan.kcalTarget && <span className="badge b-muted num">{plan.plan.kcalTarget.toLocaleString("en-US")} kcal / day</span>}
                    {plan.plan.proteinTarget && <span className="badge b-muted num">{plan.plan.proteinTarget} g protein</span>}
                  </div>
                  {meals.length === 0 ? <p className={s.small}>No meals added yet.</p> : (
                    <ul className={s.meals}>
                      {meals.map((meal) => {
                        const pw = /post/i.test(meal.label);
                        return (
                          <li key={meal.id} className={pw ? s.pw : undefined}>
                            <time>{fmtTime(meal.timeOfDay)}</time>
                            <div><b>{meal.label}</b> · {meal.description}{pw && <><br /><span className="muted" style={{ fontSize: 12 }}>Follow-up sent after each PT session</span></>}</div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <p className={s.small}>Meal reminders go out on WhatsApp at each meal time.{plan.plan.notes ? ` ${plan.plan.notes}` : ""}</p>
                </>
              )}
            </div>
          </div>

          {/* Progress */}
          <div className="panel">
            <div className="panel-h">
              <h2>Progress</h2><span className="meta">Weekly check-ins</span><span className="sp" />
              {weights.length > 1 && <span className={`badge ${wDelta <= 0 ? "b-paid" : "b-info"}`}>{wDelta > 0 ? "+" : ""}{wDelta.toFixed(1)} lb</span>}
            </div>
            <div className="panel-b">
              {weights.length === 0 ? (
                <div className={s.empty}><Scale size={22} /><b>No check-ins yet</b>Weekly weight and photos show up here once {first} uploads them.</div>
              ) : (
                <>
                  <div className={s.weights} role="img" aria-label={`Weight: ${weights.map((w) => `${fmtDay(w.weekStart)} ${w.weightKg} lb`).join(", ")}`}>
                    {weights.map((w) => {
                      const h = wMax === wMin ? 60 : 24 + ((w.weightKg - wMin) / (wMax - wMin)) * 46;
                      return (
                        <div key={w.id}><b>{w.weightKg.toFixed(1)}</b><i style={{ height: h }} /><span>{fmtDay(w.weekStart)}</span></div>
                      );
                    })}
                  </div>
                  {progress[0]?.trainerFeedback && <p className={s.small}>Latest feedback: “{progress[0].trainerFeedback}”</p>}
                  {progress[0]?.clientNote && <p className={s.small}>{first}&apos;s note: “{progress[0].clientNote}”</p>}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="panel c12">
          <div className="panel-h">
            <h2>Messages sent to {first}</h2>
            <span className="meta">{sentCount} sent{queuedCount ? ` · ${queuedCount} scheduled` : ""}{messages.length === 15 ? " · latest 15" : ""}</span>
            <span className="sp" /><Link className="link" href="/owner/simulator">Open in simulator</Link>
          </div>
          <div className="panel-b">
            {messages.length === 0 ? (
              <div className={s.empty}><Inbox size={22} /><b>No messages yet</b>Reminders and receipts sent to {first} will show up here.</div>
            ) : (
              messages.map((x) => {
                const when = x.sentAt ?? x.scheduledFor;
                const meta = (x.meta ?? {}) as { invoiceNo?: string; fallback?: string };
                return (
                  <div key={x.id} className={s.msgFull}>
                    <ChannelIcon channel={x.channel} queued={x.status === "queued"} className={(c) => `${s.ch} ${c === "wa" ? "" : s[`ch-${c}`]}`} />
                    <div style={{ minWidth: 0 }}>
                      <div className={s.row}>
                        <b>{MESSAGE_TYPE_TITLE[x.type] ?? x.type}{meta.invoiceNo ? ` ${meta.invoiceNo}` : ""}</b>
                        <span className={`badge ${messageTypeBadge(x.type)}`}>{messageCategory(x.type)}</span>
                        <StatusBadge status={x.status} />
                      </div>
                      <p>{x.body}</p>
                      {x.error && <p className={s.msgErr}>{x.error}</p>}
                      {meta.fallback && <p className={s.small} style={{ marginTop: 2 }}>{meta.fallback}</p>}
                    </div>
                    <time>{fmtDay(dayOf(when))} · {timeOf(when)}<small><ChannelLabel channel={x.channel} /></small></time>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </>
  );
}
