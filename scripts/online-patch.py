"""One-off: online clients page → clickable KPI boxes (pop-up lists) and row pop-ups."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), ".."))

def edit(p, pairs):
    s = open(p, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", p, a[:70])
        s = s.replace(a, b, 1)
    open(p, "w", encoding="utf8").write(s)

edit("src/app/owner/_lib/quick-actions.ts", [
    ('| "today" | "schedules" | "attendance";', '| "today" | "schedules" | "attendance" | "online" | "online_plan" | "online_checkins" | "online_overdue";'),
    ('''  } else if (kind === "today" || kind === "attendance") {''', '''  } else if (kind === "online" || kind === "online_plan" || kind === "online_checkins" || kind === "online_overdue") {
    const { progressEntries, workoutPlans } = await import("@/db/schema");
    const coachU = (await import("drizzle-orm/pg-core")).alias(users, "coach_u");
    const week = (await import("@/lib/dates")).mondayOf(today);
    const list = await db.select({ memberId: members.id, name: users.name, goal: members.goal, status: members.status, coach: coachU.name })
      .from(members).innerJoin(users, eq(users.id, members.userId)).leftJoin(trainers, eq(trainers.id, members.trainerId)).leftJoin(coachU, eq(coachU.id, trainers.userId))
      .where(eq(members.type, "online")).orderBy(users.name);
    const ids = list.map((x) => x.memberId);
    const [open, prog, plans] = ids.length ? await Promise.all([
      db.select({ memberId: payments.memberId, status: payments.status, due: payments.dueDate, amount: payments.amount }).from(payments).where(and(inArray(payments.memberId, ids), inArray(payments.status, ["pending", "overdue"]))),
      db.select({ memberId: progressEntries.memberId, weight: progressEntries.weightKg, at: progressEntries.createdAt, weekStart: progressEntries.weekStart, reviewed: progressEntries.reviewedAt }).from(progressEntries).where(inArray(progressEntries.memberId, ids)).orderBy(desc(progressEntries.createdAt)),
      db.select({ memberId: workoutPlans.memberId }).from(workoutPlans).where(and(inArray(workoutPlans.memberId, ids), eq(workoutPlans.weekStart, week))),
    ]) : [[], [], []];
    const lastOf = (id: number) => prog.find((p) => p.memberId === id);
    const hasPlan = (id: number) => plans.some((p) => p.memberId === id);
    const coachOf = (c: string | null) => (c ? `Coach ${c.split(" ")[0]}` : "No coach");
    if (kind === "online") {
      title = "Online clients";
      summary = `${list.length} clients · ${list.filter((x) => x.status === "active").length} active`;
      rows = list.map((x) => ({ memberId: x.memberId, name: x.name, line: `${x.goal ?? "No goal set"} · ${coachOf(x.coach)}`, badge: hasPlan(x.memberId) ? { label: "Plan ready", cls: "b-paid" } : { label: "Needs plan", cls: "b-pend" }, amount: null }));
    } else if (kind === "online_plan") {
      const sorted = [...list].sort((a, b) => Number(hasPlan(a.memberId)) - Number(hasPlan(b.memberId)));
      const n = list.filter((x) => hasPlan(x.memberId)).length;
      title = `Workout plans · week of ${fmtDay(week)}`;
      summary = `${n} have a plan · ${list.length - n} still need one`;
      rows = sorted.map((x) => ({ memberId: x.memberId, name: x.name, line: coachOf(x.coach), badge: hasPlan(x.memberId) ? { label: "Plan ready", cls: "b-paid" } : { label: "Needs plan", cls: "b-pend" }, amount: null }));
    } else if (kind === "online_checkins") {
      const recent = list.filter((x) => { const l = lastOf(x.memberId); return l && diffDays(l.weekStart, today) <= 14; });
      title = "Check-ins · last 2 weeks";
      summary = `${recent.length} of ${list.length} clients sent a weight check-in`;
      rows = recent.map((x) => { const l = lastOf(x.memberId)!; return { memberId: x.memberId, name: x.name, line: `${l.weight.toFixed(1)} lb · ${fmtDay(dayOf(l.at))} · ${coachOf(x.coach)}`, badge: l.reviewed ? { label: "Reviewed", cls: "b-paid" } : { label: "Awaiting review", cls: "b-pend" }, amount: null }; });
    } else {
      const over = list.filter((x) => open.some((p) => p.memberId === x.memberId && p.status === "overdue"));
      title = "Online clients · fees overdue";
      summary = `${over.length} client${over.length === 1 ? "" : "s"} · ${fmtMoney(open.filter((p) => p.status === "overdue").reduce((n, p) => n + p.amount, 0))} outstanding`;
      rows = over.map((x) => { const p = open.find((q) => q.memberId === x.memberId && q.status === "overdue")!; return { memberId: x.memberId, name: x.name, line: `Due ${fmtDay(p.due)} · ${coachOf(x.coach)}`, badge: { label: `Overdue · ${diffDays(p.due, today)}d`, cls: "b-over" }, amount: fmtMoney(p.amount) }; });
    }
    fullHref = kind === "online_overdue" ? "/owner/fees?tab=overdue&type=online" : "/owner/online";
  } else if (kind === "today" || kind === "attendance") {'''),
])

edit("src/app/owner/online/page.tsx", [
    ('import styles from "./online.module.css";', 'import styles from "./online.module.css";\nimport { KpiCard, QuickRow } from "../_lib/QuickView";'),
    ('''        <div className="kpi hero">
          <div className="k-top">Online clients''', '''        <KpiCard list="online" className="hero" label="Online clients. Show the list">
          <div className="k-top">Online clients'''),
    ('''          <div className="sub">{rows.filter((r) => r.status === "active").length} active</div>
        </div>''', '''          <div className="sub">{rows.filter((r) => r.status === "active").length} active</div>
          <span className="k-more">View details →</span>
        </KpiCard>'''),
    ('''        <div className="kpi">
          <div className="k-top">Plan this week''', '''        <KpiCard list="online_plan" label="Workout plans this week. Show the list">
          <div className="k-top">Plan this week'''),
    ('''          <div className="sub">{rows.length - planCount} still need a plan for {fmtDay(week)}</div>
        </div>''', '''          <div className="sub">{rows.length - planCount} still need a plan for {fmtDay(week)}</div>
          <span className="k-more">View details →</span>
        </KpiCard>'''),
    ('''        <div className="kpi">
          <div className="k-top">Checked in · 2 weeks''', '''        <KpiCard list="online_checkins" label="Recent check-ins. Show the list">
          <div className="k-top">Checked in · 2 weeks'''),
    ('''          <div className="sub">sent a weight check-in recently</div>
        </div>''', '''          <div className="sub">sent a weight check-in recently</div>
          <span className="k-more">View details →</span>
        </KpiCard>'''),
    ('''        <div className="kpi">
          <div className="k-top">Fees overdue''', '''        <KpiCard list="online_overdue" label="Online clients with overdue fees. Show the list">
          <div className="k-top">Fees overdue'''),
    ('''          <div className="sub"><Link className="link" href="/owner/fees?tab=overdue">See overdue fees</Link></div>
        </div>''', '''          <div className="sub">{overdueCount ? "need to pay" : "Everyone is paid up"}</div>
          <span className="k-more">View details →</span>
        </KpiCard>'''),
    ('<div className="panel-h"><h2>All online clients</h2><span className="meta">Week of {fmtDay(week)}</span></div>',
     '<div className="panel-h"><h2>All online clients</h2><span className="meta">Week of {fmtDay(week)} · click a client for details</span></div>'),
    ('                  <tr key={r.id}>', '                  <QuickRow key={r.id} memberId={r.id}>'),
    ('<b><Link href={`/owner/members/${r.id}`} className={styles.plain}>{r.name}</Link></b>', '<b>{r.name}</b>'),
    ('''                    <td className="r num">{r.videos}</td>
                  </tr>''', '''                    <td className="r num">{r.videos}</td>
                  </QuickRow>'''),
    ('import Link from "next/link";\n', ''),
])
print("done")
