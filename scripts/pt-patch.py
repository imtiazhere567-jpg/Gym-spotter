"""One-off: brand-coloured confirm, WhatsApp on PT schedule stop, clickable PT KPI boxes."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), ".."))

def edit(p, pairs):
    s = open(p, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", p, a[:70])
        s = s.replace(a, b, 1)
    open(p, "w", encoding="utf8").write(s)

# 1) Confirm pop-up in brand colours (ink + volt), not red
edit("src/components/Confirm.tsx", [
    ('className={`btn ${opts.danger ? "btn-d" : "btn-p"}`}', 'className={`btn ${opts.danger ? "btn-ink cf-go" : "btn-p"}`}'),
])
css = open("src/app/globals.css", encoding="utf8").read()
css = css.replace(".cf-ic.cf-danger { background: var(--danger-bg); color: var(--danger); }",
                  ".cf-ic.cf-danger { background: var(--ink-950); color: var(--volt-400); }")
css += """
.cf-go { color: var(--volt-400); }
.cf-go:hover:not(:disabled) { background: #1D232C; }
"""
open("src/app/globals.css", "w", encoding="utf8").write(css)

# 2) Tell the member (and their trainer) on WhatsApp when a PT schedule is stopped
edit("src/app/owner/sessions/actions.ts", [
    ('import { requireRole } from "@/lib/session";', 'import { requireRole } from "@/lib/session";\nimport { sendNow } from "@/lib/notify";\nimport { DAY_NAMES, fmtTime } from "@/lib/dates";'),
    ('''  revalidatePath("/", "layout");
  return { ok: true, message: `Schedule stopped · ${cancelled} upcoming session${cancelled === 1 ? "" : "s"} cancelled` };''',
     '''  // WhatsApp: the member, and the trainer
  const now = await getNow(db);
  const m = await db.query.members.findFirst({ where: eq(members.id, sch.memberId) });
  const mu = m ? await db.query.users.findFirst({ where: eq(users.id, m.userId) }) : undefined;
  const tr = await db.query.trainers.findFirst({ where: eq(trainers.id, sch.trainerId) });
  const tu = tr ? await db.query.users.findFirst({ where: eq(users.id, tr.userId) }) : undefined;
  const when = `${[...sch.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_NAMES[d]).join("/")} at ${fmtTime(sch.startTime)}`;
  if (mu) {
    await sendNow(db, {
      recipientUserId: mu.id, type: "pt_stopped", scheduledFor: now, meta: { scheduleId },
      body: `Hi ${mu.name.split(" ")[0]}, your personal training sessions with ${tu?.name.split(" ")[0] ?? "your trainer"} (${when}) have been stopped${cancelled ? ` and your ${cancelled} upcoming session${cancelled === 1 ? " is" : "s are"} cancelled` : ""}. Your gym membership stays active. Want to restart PT? Just reply or ask at the front desk. – Spotter Fitness`,
    });
  }
  if (tu && mu) {
    await sendNow(db, {
      recipientUserId: tu.id, type: "pt_stopped", scheduledFor: now, meta: { scheduleId },
      body: `${mu.name}'s PT schedule (${when}) has been stopped by the gym. ${cancelled} upcoming session${cancelled === 1 ? "" : "s"} removed from your calendar.`,
    });
  }

  revalidatePath("/", "layout");
  return { ok: true, message: `Schedule stopped · ${cancelled} session${cancelled === 1 ? "" : "s"} cancelled · ${mu?.name.split(" ")[0] ?? "Member"} and the trainer were told on WhatsApp` };'''),
])

# 3) PT KPI boxes → pop-up lists
edit("src/app/owner/_lib/quick-actions.ts", [
    ('export type ListKind = "members" | "due" | "overdue" | "collected" | "pending" | "new" | "expiring" | "messages" | "sessions";',
     'export type ListKind = "members" | "due" | "overdue" | "collected" | "pending" | "new" | "expiring" | "messages" | "sessions" | "today" | "schedules" | "attendance";'),
    ('''  } else if (kind === "sessions") {''', '''  } else if (kind === "today" || kind === "attendance") {
    const now = await getNow(db);
    const range = kind === "today" ? [at(today), at(addDays(today, 1))] : [at(addDays(today, -28)), now];
    const list = await db.select({ id: ptSessions.id, at: ptSessions.scheduledAt, status: ptSessions.status, focus: ptSessions.focus, memberId: members.id, name: users.name, trainerId: ptSchedules.trainerId })
      .from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId)).innerJoin(members, eq(members.id, ptSchedules.memberId)).innerJoin(users, eq(users.id, members.userId))
      .where(and(gte(ptSessions.scheduledAt, range[0]), lt(ptSessions.scheduledAt, range[1]))).orderBy(kind === "today" ? ptSessions.scheduledAt : desc(ptSessions.scheduledAt));
    const shown = kind === "attendance" ? list.filter((x) => x.status === "done" || x.status === "missed") : list;
    const tIds = [...new Set(shown.map((x) => x.trainerId))];
    const tNames = tIds.length ? await db.select({ id: trainers.id, name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(inArray(trainers.id, tIds)) : [];
    const tBy = new Map(tNames.map((x) => [x.id, x.name.split(" ")[0]]));
    const doneN = shown.filter((x) => x.status === "done").length, missN = shown.filter((x) => x.status === "missed").length;
    title = kind === "today" ? "Today's PT sessions" : "Attendance · last 4 weeks";
    summary = kind === "today"
      ? `${shown.length} sessions · ${doneN} done · ${shown.filter((x) => x.status === "scheduled").length} still to come`
      : `${doneN} done · ${missN} missed${doneN + missN ? ` · ${Math.round((doneN / (doneN + missN)) * 100)}% attended` : ""}`;
    fullHref = `/owner/sessions${kind === "today" ? `?day=${today}` : ""}`;
    rows = shown.map((x) => ({
      memberId: x.memberId, name: x.name, line: `${kind === "today" ? "" : `${fmtDayWeek(dayOf(x.at))}, `}${fmtTime(timeOf(x.at))} · with ${tBy.get(x.trainerId) ?? "trainer"}${x.focus ? ` · ${x.focus}` : ""}`,
      badge: x.status === "done" ? { label: "Done", cls: "b-paid" } : x.status === "missed" ? { label: "Missed", cls: "b-over" } : x.status === "cancelled" ? { label: "Cancelled", cls: "b-muted" } : { label: "Upcoming", cls: "b-muted" },
      amount: null,
    }));
  } else if (kind === "schedules") {
    const list = await db.select({ days: ptSchedules.days, time: ptSchedules.startTime, focus: ptSchedules.focus, memberId: members.id, name: users.name, trainerId: ptSchedules.trainerId })
      .from(ptSchedules).innerJoin(members, eq(members.id, ptSchedules.memberId)).innerJoin(users, eq(users.id, members.userId))
      .where(eq(ptSchedules.active, true)).orderBy(ptSchedules.startTime);
    const tIds = [...new Set(list.map((x) => x.trainerId))];
    const tNames = tIds.length ? await db.select({ id: trainers.id, name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(inArray(trainers.id, tIds)) : [];
    const tBy = new Map(tNames.map((x) => [x.id, x.name.split(" ")[0]]));
    title = "Active PT schedules";
    summary = `${list.length} members on a weekly personal training plan`;
    fullHref = "/owner/sessions";
    rows = list.map((x) => ({
      memberId: x.memberId, name: x.name,
      line: `${[...x.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAY_NAMES[d]).join("/")} · ${fmtTime(x.time)} · with ${tBy.get(x.trainerId) ?? "trainer"}${x.focus ? ` · ${x.focus}` : ""}`,
      badge: { label: "Active", cls: "b-paid" }, amount: null,
    }));
  } else if (kind === "sessions") {'''),
])

edit("src/app/owner/sessions/page.tsx", [
    ('import { QuickBox, QuickRow } from "../_lib/QuickView";', 'import { KpiCard, QuickBox, QuickRow } from "../_lib/QuickView";'),
    ('''        <div className="kpi hero">
          <div className="k-top">Today<span className="ic"><CalendarClock size={17} /></span></div>''', '''        <KpiCard list="today" className="hero" label="Today's PT sessions. Show the list">
          <div className="k-top">Today<span className="ic"><CalendarClock size={17} /></span></div>'''),
    ('''          <div className="sub">{todays.filter((s) => s.status === "done").length} done · {todays.filter((s) => s.status === "scheduled").length} still to come</div>
        </div>''', '''          <div className="sub">{todays.filter((s) => s.status === "done").length} done · {todays.filter((s) => s.status === "scheduled").length} still to come</div>
          <span className="k-more">View details →</span>
        </KpiCard>'''),
    ('''        <div className="kpi">
          <div className="k-top">Next 7 days''', '''        <KpiCard list="sessions" label="Sessions in the next 7 days. Show the list">
          <div className="k-top">Next 7 days'''),
    ('''          <div className="sub">sessions booked</div>
        </div>''', '''          <div className="sub">sessions booked</div>
          <span className="k-more">View details →</span>
        </KpiCard>'''),
    ('''        <div className="kpi">
          <div className="k-top">Active schedules''', '''        <KpiCard list="schedules" label="Active PT schedules. Show the list">
          <div className="k-top">Active schedules'''),
    ('''          <div className="sub">PT clients on a weekly plan</div>
        </div>''', '''          <div className="sub">PT clients on a weekly plan</div>
          <span className="k-more">View details →</span>
        </KpiCard>'''),
    ('''        <div className="kpi">
          <div className="k-top">Attendance · 4 weeks''', '''        <KpiCard list="attendance" label="Attendance over the last 4 weeks. Show the list">
          <div className="k-top">Attendance · 4 weeks'''),
    ('''          <div className="sub">{done} done · {missed} missed</div>
        </div>''', '''          <div className="sub">{done} done · {missed} missed</div>
          <span className="k-more">View details →</span>
        </KpiCard>'''),
])
print("done")
