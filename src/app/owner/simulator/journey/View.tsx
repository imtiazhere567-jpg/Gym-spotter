import MobileChoice from "@/components/MobileChoice";
import Link from "next/link";
import { and, asc, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { ArrowLeft, BellRing, CalendarCheck, CircleAlert, CircleCheck, Dumbbell, FileText, HeartHandshake, Salad, Smartphone, Timer, UserPlus, Utensils } from "lucide-react";
import { getDb } from "@/db";
import { dietMeals, dietPlans, invoices, members, notifications, packages, payments, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { DAY_NAMES, addDays, at, dayOf, fmtClock, fmtDay, fmtDayLong, fmtDayWeek, fmtMoney, fmtTime, timeOf } from "@/lib/dates";
import { refreshFeeStatuses } from "@/lib/fees";
import { requireRole } from "@/lib/session";
import { registerJourney } from "./actions";
import JourneyPhone, { type PhoneLink, type PhoneMsg } from "./JourneyPhone";
import StepButton from "./StepButton";
import Select from "@/components/Select";
import TimePicker from "@/components/TimePicker";
import s from "./journey.module.css";

/** The mobile simulator: used at /phone (standalone) and /owner/simulator/journey. `base` is the page path for links. */
export async function SimulatorView({ m, type, base, standalone = false }: { m?: string; type?: string; base: string; standalone?: boolean }) {
  await requireRole("owner");
  const db = await getDb();
  const now = await getNow(db);
  const today = dayOf(now);
  await refreshFeeStatuses(db, today);
  const member = Number(m) ? await db.query.members.findFirst({ where: eq(members.id, Number(m)) }) : undefined;

  return (
    <>
      <div className="pagehead">
        <div>
          {!standalone && <Link href="/owner/simulator" className="link" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><ArrowLeft size={14} />Simulator</Link>}
          <h1>Mobile simulator</h1>
          <p>Register a member and watch their phone: WhatsApp messages, invoice links and, for personal-training members, the Spotter app.</p>
        </div>
      </div>
      {member ? <Journey memberId={member.id} now={now} today={today} base={base} /> : <StartPanel withPt={type === "pt"} base={base} />}
    </>
  );
}

async function StartPanel({ withPt, base }: { withPt: boolean; base: string }) {
  const db = await getDb();
  const pkgs = await db.select().from(packages).where(eq(packages.isOnline, false)).orderBy(asc(packages.months));
  const tr = await db.select({ id: trainers.id, name: users.name, specialty: trainers.specialty }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).orderBy(asc(trainers.id));
  return (
    <section className={s.start}>
      <div className="panel">
        <div className="panel-h">
          <h2>Step 1 · Register a member</h2><span className="sp" />
          <MobileChoice label="Member type" value={withPt ? "pt" : "simple"} options={[{ value: "simple", label: "Simple member", href: `${base}?type=simple` }, { value: "pt", label: "With personal trainer", href: `${base}?type=pt` }]} />
          <div className="tabs hide-m" role="tablist" aria-label="Member type">
            <Link href={`${base}?type=simple`} className={!withPt ? "on" : ""} role="tab" aria-selected={!withPt}>Simple member</Link>
            <Link href={`${base}?type=pt`} className={withPt ? "on" : ""} role="tab" aria-selected={withPt}>With personal trainer</Link>
          </div>
        </div>
        <form action={registerJourney} className={`panel-b ${s.form}`}>
          <input type="hidden" name="type" value={withPt ? "pt" : "simple"} />
          <input type="hidden" name="base" value={base} />
          <div className="form-grid">
            <label className="field" htmlFor="j-name"><span>Name</span>
              <input className="input" id="j-name" name="name" placeholder={withPt ? "Chris Morgan" : "Jordan Blake"} autoComplete="off" />
            </label>
            <label className="field" htmlFor="j-phone"><span>WhatsApp number</span>
              <div className={s.phoneIn}><span>+1</span><input className="input" id="j-phone" name="phone" inputMode="numeric" placeholder="718 555 0199 (optional)" /></div>
            </label>
            <div className="field"><span>Plan</span>
              <Select id="j-pkg" name="packageId" label="Plan" defaultValue={String(pkgs[0]?.id ?? "")}
                options={pkgs.map((p) => ({ value: String(p.id), label: p.name, hint: fmtMoney(p.price) }))} />
            </div>
            <div className="field"><span>Fee due in (demo)</span>
              <Select id="j-due" name="dueIn" label="Fee due in" defaultValue="5"
                options={[4, 5, 7, 10, 14].map((d) => ({ value: String(d), label: `${d} days` }))} />
            </div>
          </div>
          {withPt && (
            <fieldset className={s.ptBox}>
              <legend><Dumbbell size={15} /> Personal training</legend>
              <div className="form-grid">
                <div className="field"><span>Personal trainer</span>
                  <Select id="j-trainer" name="trainerId" label="Personal trainer" defaultValue={String(tr[0]?.id ?? "")}
                    options={tr.map((t) => ({ value: String(t.id), label: t.name, hint: t.specialty }))} />
                </div>
                <label className="field" htmlFor="j-time"><span>Session time</span>
                  <TimePicker id="j-time" name="time" label="Session time" />
                </label>
              </div>
              <div className={s.days} role="group" aria-label="Training days">
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <label key={d} className={s.day}><input type="checkbox" name="days" value={d} defaultChecked={[1, 3, 5].includes(d)} />{DAY_NAMES[d]}</label>
                ))}
              </div>
            </fieldset>
          )}
          <button type="submit" className="btn btn-p">{withPt ? "Register with personal trainer" : "Register member"}</button>
        </form>
      </div>
      <div className="panel">
        <div className="panel-h"><h2>What the member&apos;s phone will get</h2></div>
        <ol className={`panel-b ${s.preview}`}>
          <li><UserPlus size={16} /><span><b>Registered</b> {withPt ? "Welcome message naming their personal trainer, sessions and a link to the Spotter app." : "Welcome message. Their membership starts today."}</span></li>
          {withPt && <li><Salad size={16} /><span><b>Diet plan</b> The trainer&apos;s plan on WhatsApp, plus a link to the checklist in the app.</span></li>}
          {withPt && <li><Timer size={16} /><span><b>Follow-ups</b> Session reminder, post-workout diet and meal reminders on WhatsApp and as app notifications.</span></li>}
          <li><BellRing size={16} /><span><b>3 days before</b> &ldquo;Your membership period ends in 3 days.&rdquo;</span></li>
          <li><FileText size={16} /><span><b>Due date</b> An invoice link on WhatsApp. They open it and pay.</span></li>
          <li><HeartHandshake size={16} /><span><b>Paid</b> The system updates and a thank-you message arrives with the receipt.</span></li>
          <li><CircleAlert size={16} /><span><b>Not paid</b> 3 days later: a reminder with the invoice link again.</span></li>
        </ol>
      </div>
    </section>
  );
}

async function Journey({ memberId, now, today, base }: { memberId: number; now: Date; today: string; base: string }) {
  const db = await getDb();
  const member = (await db.query.members.findFirst({ where: eq(members.id, memberId) }))!;
  const user = (await db.query.users.findFirst({ where: eq(users.id, member.userId) }))!;
  const pkg = await db.query.packages.findFirst({ where: eq(packages.id, member.packageId) });
  const trainer = member.trainerId
    ? (await db.select({ name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(eq(trainers.id, member.trainerId)))[0]
    : undefined;

  const open = await db.query.payments.findFirst({
    where: and(eq(payments.memberId, memberId), inArray(payments.status, ["pending", "overdue"])),
    orderBy: (t, { asc: a }) => [a(t.dueDate)],
  });
  const [paid] = await db
    .select({ id: payments.id, paidAt: payments.paidAt, invoiceId: invoices.id, invoiceNo: invoices.invoiceNo })
    .from(payments).leftJoin(invoices, eq(invoices.paymentId, payments.id))
    .where(and(eq(payments.memberId, memberId), eq(payments.status, "paid")))
    .orderBy(desc(payments.paidAt)).limit(1);

  // Phone messages
  const rows = await db.select().from(notifications)
    .where(and(eq(notifications.recipientUserId, user.id), ne(notifications.status, "queued"), ne(notifications.status, "failed")))
    .orderBy(sql`coalesce(${notifications.sentAt}, ${notifications.scheduledFor})`, asc(notifications.id));
  const metaOf = (r: (typeof rows)[number]) => (r.meta ?? {}) as Record<string, unknown>;
  const invIds = rows.map((r) => Number(metaOf(r).invoiceId)).filter(Boolean);
  const invRows = invIds.length ? await db.select({ id: invoices.id, no: invoices.invoiceNo, amount: payments.amount }).from(invoices).innerJoin(payments, eq(payments.id, invoices.paymentId)).where(inArray(invoices.id, invIds)) : [];
  const payIds = rows.map((r) => Number(metaOf(r).paymentId)).filter(Boolean);
  const payRows = payIds.length ? await db.select({ id: payments.id, status: payments.status }).from(payments).where(inArray(payments.id, payIds)) : [];
  const payStatus = new Map(payRows.map((p) => [p.id, p.status]));
  const phone: PhoneMsg[] = rows.map((r) => {
    const at = r.sentAt ?? r.scheduledFor;
    const meta = metaOf(r);
    const inv = invRows.find((x) => x.id === Number(meta.invoiceId));
    const link = (meta.link as PhoneLink | undefined) ?? null;
    return {
      id: r.id, body: r.body, time: fmtTime(timeOf(at)), day: fmtDayWeek(dayOf(at)), direction: r.direction,
      invoice: inv ? { id: inv.id, no: inv.no, amount: fmtMoney(inv.amount) } : null,
      link, linkPaid: link?.kind === "invoice" && payStatus.get(Number(meta.paymentId)) === "paid", push: meta.push === true,
    };
  });
  const keys = new Set(rows.map((r) => r.dedupeKey).filter(Boolean) as string[]);
  const types = new Set(rows.map((r) => r.type));

  // Fee steps
  const due = open?.dueDate;
  const sent3 = open ? keys.has(`fee_3day:${open.id}`) : false;
  const sentDue = open ? keys.has(`fee_due:${open.id}`) : false;
  const sentOver = open ? [...keys].some((k) => k.startsWith(`fee_overdue:${open.id}:`)) : false;
  const day3 = due ? addDays(due, -3) : "";
  const dayOver = due ? addDays(due, 3) : "";
  const status: [string, string] = !open ? ["Paid", "b-paid"]
    : open.status === "overdue" ? ["Overdue", "b-over"]
    : due === today ? ["Due today", "b-pend"]
    : paid?.paidAt && dayOf(paid.paidAt) >= addDays(today, -40) ? ["Paid", "b-paid"]
    : ["Active", "b-info"];

  // PT steps
  const plan = member.hasPt ? await db.query.dietPlans.findFirst({ where: and(eq(dietPlans.memberId, member.id), eq(dietPlans.active, true)) }) : undefined;
  const planSent = plan ? keys.has(`diet_plan:${plan.id}`) : false;
  const [nextSession] = member.hasPt
    ? await db.select({ at: ptSessions.scheduledAt }).from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
        .where(and(eq(ptSchedules.memberId, member.id), eq(ptSessions.status, "scheduled"), gt(ptSessions.scheduledAt, now))).orderBy(asc(ptSessions.scheduledAt)).limit(1)
    : [];
  const meals = plan ? await db.select().from(dietMeals).where(eq(dietMeals.dietPlanId, plan.id)).orderBy(asc(dietMeals.timeOfDay)) : [];
  const nextMeal = [...meals.map((x) => ({ m: x, t: at(today, x.timeOfDay) })), ...meals.map((x) => ({ m: x, t: at(addDays(today, 1), x.timeOfDay) }))].find((x) => x.t > now);
  const schedule = member.hasPt ? await db.query.ptSchedules.findFirst({ where: and(eq(ptSchedules.memberId, member.id), eq(ptSchedules.active, true)) }) : undefined;

  return (
    <section className={s.grid}>
      <div className={s.phoneCol}>
        <span className="label">{user.name.split(" ")[0]}&apos;s phone</span>
        <JourneyPhone userId={user.id} memberName={user.name} clock={fmtClock(now)} hasApp={member.hasPt} messages={phone} />
        <span className={s.phoneHint}>Tap the invoice link or the app link inside a message. They open on the phone.</span>
      </div>

      <div className={s.side}>
        <div className={`panel ${s.statusCard}`}>
          <div className={s.who}>
            <div>
              <span className="label">{member.hasPt ? "Member with personal trainer" : "Simple member"}</span>
              <h2>{user.name}</h2>
              <p className="muted">{pkg?.name ?? "Plan"} · {fmtMoney(member.feeAmount)}{trainer ? ` · Trainer ${trainer.name}` : ""}</p>
            </div>
            <span className={`badge ${status[1]} ${s.bigBadge}`}>{status[0]}</span>
          </div>
          <div className={s.facts}>
            <div><span className="label">Fee due</span><b>{due ? fmtDayLong(due) : "—"}</b></div>
            <div><span className="label">Demo clock</span><b>{fmtClock(now)}</b></div>
            <div><span className="label">Last payment</span><b>{paid?.paidAt ? `${fmtDay(dayOf(paid.paidAt))} · ${paid.invoiceNo ?? ""}` : "None yet"}</b></div>
          </div>
        </div>

        {types.has("invoice") && status[0] === "Paid" && paid?.invoiceId && (
          <div className={s.success}>
            <CircleCheck size={20} />
            <div><b>Paid. The system is updated and the thank-you message with receipt {paid.invoiceNo} was sent.</b>
              <span>Next fee due on {due ? fmtDayLong(due) : "—"}. The fee steps below now follow the new period.</span></div>
          </div>
        )}

        {member.hasPt && (
          <>
            <h3 className={s.secTitle}><Dumbbell size={16} />Personal training</h3>
            <ol className={s.steps}>
              <Step n={1} state={keys.has(`welcome:${member.id}`) ? "done" : "todo"} icon={<UserPlus size={16} />} title="Registered with a personal trainer"
                when={fmtDayWeek(member.joiningDate)} text={`Welcome message names ${trainer?.name ?? "the trainer"}${schedule ? `, sessions ${schedule.days.map((d) => DAY_NAMES[d]).join("/")} at ${fmtTime(schedule.startTime)}` : ""}, with a link to the Spotter app.`} />
              <Step n={2} state={planSent ? "done" : "todo"} icon={<Salad size={16} />} title={`${trainer?.name.split(" ")[0] ?? "Trainer"} sends the diet plan`} when={planSent ? "Sent" : "Now"}
                text={planSent ? "Diet plan details sent on WhatsApp with a link to the checklist in the app. The app shows a notification too." : "Meals, times and the post-workout note, plus a checklist link."}>
                {!planSent && <StepButton kind="diet" memberId={member.id} label="Send diet plan" variant="ink" />}
              </Step>
              <Step n={3} state={types.has("pt_1h") ? "done" : "todo"} icon={<Timer size={16} />} title="Session reminder" when={nextSession ? `${fmtDayWeek(dayOf(nextSession.at))}, ${fmtTime(timeOf(new Date(nextSession.at.getTime() - 3600_000)))}` : "—"}
                text="1 hour before the session: WhatsApp reminder and an app notification.">
                {nextSession && <StepButton kind="pt" which="before" memberId={member.id} label="Jump to 1 hour before" variant={planSent ? "ink" : "s"} />}
              </Step>
              <Step n={4} state={types.has("diet_post") ? "done" : "todo"} icon={<Smartphone size={16} />} title="After the session: diet follow-up" when="30 min after"
                text={plan?.postWorkoutNote ? `“${plan.postWorkoutNote}” with a link to the checklist.` : "Post-workout diet message with a link to the checklist."}>
                <StepButton kind="pt" which="after" memberId={member.id} label="Jump to after the session" disabled={!types.has("pt_1h")} />
              </Step>
              <Step n={5} state={types.has("diet_meal") ? "done" : "todo"} icon={<Utensils size={16} />} title="Meal reminder" when={nextMeal ? `${fmtDayWeek(dayOf(nextMeal.t))}, ${fmtTime(nextMeal.m.timeOfDay)}` : "—"}
                text={nextMeal ? `${nextMeal.m.label}: ${nextMeal.m.description}. They tick it off in the app.` : "Send the diet plan first."}>
                {plan && <StepButton kind="pt" which="meal" memberId={member.id} label="Jump to next meal" />}
              </Step>
            </ol>
          </>
        )}

        <h3 className={s.secTitle}><FileText size={16} />Membership &amp; fees</h3>
        <ol className={s.steps}>
          {!member.hasPt && (
            <Step n={1} state="done" icon={<UserPlus size={16} />} title="Registered" when={fmtDayWeek(member.joiningDate)}
              text={keys.has(`welcome:${member.id}`) ? "Registration message sent. The membership started that day." : `Member since ${fmtDayLong(member.joiningDate)}.`} />
          )}
          <Step n={member.hasPt ? 6 : 2} state={sent3 ? "done" : day3 && day3 < today ? "missed" : "todo"} icon={<BellRing size={16} />} title="3 days before the due date" when={day3 ? `${fmtDayWeek(day3)}, 9:00 AM` : "—"}
            text={sent3 ? "“Your membership period ends in 3 days” sent." : "“Your membership period ends in 3 days.”"}>
            {open && !sent3 && <StepButton kind="jump" step="before" memberId={member.id} label={day3 > today ? `Jump to ${fmtDay(day3)}` : "Send now"} variant="ink" />}
          </Step>
          <Step n={member.hasPt ? 7 : 3} state={sentDue ? "done" : "todo"} icon={<CalendarCheck size={16} />} title="Due date: invoice link" when={due ? `${fmtDayWeek(due)}, 9:00 AM` : "—"}
            text={sentDue ? "Invoice link sent on WhatsApp. Tap it on the phone to open the bill and pay." : "WhatsApp message with an invoice link the member opens and pays."}>
            {open && !sentDue && <StepButton kind="jump" step="due" memberId={member.id} label={(due ?? "") > today ? `Jump to ${fmtDay(due!)}` : "Send now"} variant={sent3 ? "ink" : "s"} />}
          </Step>
          <li className={s.branch}>
            <div className={`${s.branchCard} ${s.payCard}`}>
              <div className={s.bTitle}><HeartHandshake size={16} /><b>Pays</b></div>
              <p>Open the <b>invoice link</b> on the phone and tap Pay. The system updates to <b>Paid</b> and a thank-you message arrives with the receipt.</p>
              <div className={s.btns}>
                <StepButton kind="pay" method="cash" memberId={member.id} label="Or: paid at front desk" disabled={!open} />
              </div>
            </div>
            <div className={`${s.branchCard} ${sentOver ? s.overDone : ""}`}>
              <div className={s.bTitle}><CircleAlert size={16} /><b>Doesn&apos;t pay</b></div>
              <p>{sentOver ? "Reminder sent with the invoice link again. Status: Overdue until they pay." : `3 days after the due date (${dayOver ? fmtDayWeek(dayOver) : "…"}): a reminder with the invoice link.`}</p>
              <div className={s.btns}>
                {open && !sentOver && <StepButton kind="jump" step="after" memberId={member.id} label={dayOver > today ? `Jump to ${fmtDay(dayOver)}` : "Send now"} />}
                {sentOver && <span className="badge b-over">Reminder sent</span>}
              </div>
            </div>
          </li>
        </ol>

        <div className={s.foot}>
          <Link href={`${base}?type=simple`} className="btn btn-s btn-sm"><UserPlus size={14} />New simple member</Link>
          <Link href={`${base}?type=pt`} className="btn btn-s btn-sm"><Dumbbell size={14} />New PT member</Link>
          <Link href={`/owner/members/${member.id}`} className="btn btn-s btn-sm">Member profile</Link>
          <span className="muted" style={{ fontSize: 12 }}>Jumping moves the demo clock forward for the whole gym. &ldquo;Reset demo&rdquo; in the top bar starts over.</span>
        </div>
      </div>
    </section>
  );
}

function Step({ n, state, icon, title, when, text, children }: { n: number; state: "done" | "todo" | "missed"; icon: React.ReactNode; title: string; when: string; text: string; children?: React.ReactNode }) {
  return (
    <li className={`${s.step} ${s[state]}`}>
      <span className={s.num}>{state === "done" ? <CircleCheck size={18} /> : n}</span>
      <div className={s.stepMain}>
        <div className={s.stepTop}><span className={s.stepIc}>{icon}</span><b>{title}</b><span className={s.when}>{when}</span></div>
        <p>{state === "missed" ? `${text} (that date had already passed)` : text}</p>
      </div>
      <div className={s.stepAct}>{children}</div>
    </li>
  );
}
