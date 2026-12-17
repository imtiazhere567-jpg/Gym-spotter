import type { Metadata } from "next";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { AlertTriangle, ClipboardList, MonitorSmartphone, Scale } from "lucide-react";
import { getDb } from "@/db";
import { members, payments, progressEntries, trainers, users, videoAssignments, workoutPlans } from "@/db/schema";
import { getToday } from "@/lib/clock";
import { dayOf, diffDays, fmtDay, mondayOf } from "@/lib/dates";
import { refreshFeeStatuses } from "@/lib/fees";
import { requireRole } from "@/lib/session";
import { initials } from "@/components/Logo";
import styles from "./online.module.css";
import { KpiCard, QuickRow } from "../_lib/QuickView";
import Pager, { paginate } from "@/components/Pager";
import OnlineFilters from "./OnlineFilters";

export const metadata: Metadata = { title: "Online clients" };

export default async function OnlinePage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string; coach?: string; fee?: string; plan?: string; checkin?: string }> }) {
  await requireRole("owner");
  const sp = await searchParams;
  const db = await getDb();
  const today = await getToday(db);
  await refreshFeeStatuses(db, today);
  const week = mondayOf(today);
  const coach = alias(users, "coach_user");

  const clients = await db
    .select({ id: members.id, name: users.name, email: users.email, goal: members.goal, status: members.status, coach: coach.name, nextDue: members.nextDueDate })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .leftJoin(trainers, eq(trainers.id, members.trainerId))
    .leftJoin(coach, eq(coach.id, trainers.userId))
    .where(eq(members.type, "online"))
    .orderBy(asc(users.name));
  const ids = clients.map((c) => c.id);

  const [open, progress, plans, vids] = ids.length
    ? await Promise.all([
        db.select({ memberId: payments.memberId, status: payments.status, dueDate: payments.dueDate, amount: payments.amount })
          .from(payments).where(and(inArray(payments.memberId, ids), inArray(payments.status, ["pending", "overdue"]))).orderBy(asc(payments.dueDate)),
        db.select({ memberId: progressEntries.memberId, weight: progressEntries.weightKg, createdAt: progressEntries.createdAt, weekStart: progressEntries.weekStart, reviewedAt: progressEntries.reviewedAt })
          .from(progressEntries).where(inArray(progressEntries.memberId, ids)).orderBy(desc(progressEntries.createdAt)),
        db.select({ memberId: workoutPlans.memberId }).from(workoutPlans).where(and(inArray(workoutPlans.memberId, ids), eq(workoutPlans.weekStart, week))),
        db.select({ memberId: videoAssignments.memberId, n: sql<number>`count(*)::int` }).from(videoAssignments).where(inArray(videoAssignments.memberId, ids)).groupBy(videoAssignments.memberId),
      ])
    : [[], [], [], []];

  const rows = clients.map((c) => {
    const pay = open.find((p) => p.memberId === c.id);
    const last = progress.find((p) => p.memberId === c.id);
    const prev = progress.filter((p) => p.memberId === c.id)[1];
    return {
      ...c,
      pay,
      last,
      change: last && prev ? Math.round((last.weight - prev.weight) * 10) / 10 : null,
      plan: plans.some((p) => p.memberId === c.id),
      videos: vids.find((v) => v.memberId === c.id)?.n ?? 0,
    };
  });

  // Search + filters
  const q = (sp.q ?? "").trim().toLowerCase();
  const feeState = (r: (typeof rows)[number]) => {
    if (!r.pay) return "paid";
    const d = diffDays(today, r.pay.dueDate);
    return r.pay.status === "overdue" || d < 0 ? "overdue" : d <= 3 ? "soon" : "paid";
  };
  const coaches = [...new Set(rows.map((r) => r.coach).filter(Boolean) as string[])].sort();
  const filtered = rows.filter((r) =>
    (!q || r.name.toLowerCase().includes(q) || (q.includes("@") && r.email.toLowerCase().includes(q)) || (r.goal ?? "").toLowerCase().includes(q)) &&
    (!sp.coach || (sp.coach === "none" ? !r.coach : r.coach === sp.coach)) &&
    (!sp.fee || feeState(r) === sp.fee) &&
    (!sp.plan || (sp.plan === "yes" ? r.plan : !r.plan)) &&
    (!sp.checkin || (sp.checkin === "review" ? !!r.last && !r.last.reviewedAt : !r.last)));
  const PAGE = 10;
  const { page, rows: pageRows } = paginate(filtered, sp.page, PAGE);
  const pageHref = (n: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: sp.q, coach: sp.coach, fee: sp.fee, plan: sp.plan, checkin: sp.checkin })) if (v) p.set(k, v);
    if (n > 1) p.set("page", String(n));
    const str = p.toString();
    return `/owner/online${str ? `?${str}` : ""}`;
  };
  const overdueCount = rows.filter((r) => r.pay?.status === "overdue").length;
  const planCount = rows.filter((r) => r.plan).length;
  const recentCheckins = rows.filter((r) => r.last && diffDays(r.last.weekStart, today) <= 14).length;

  const feeBadge = (r: (typeof rows)[number]) => {
    if (!r.pay) return <span className="badge b-paid">Paid up</span>;
    const d = diffDays(today, r.pay.dueDate);
    if (r.pay.status === "overdue" || d < 0) return <span className="badge b-over">Overdue · {-d}d</span>;
    if (d === 0) return <span className="badge b-pend">Due today</span>;
    if (d <= 3) return <span className="badge b-pend">Due {fmtDay(r.pay.dueDate)}</span>;
    return <span className="badge b-paid">Paid · next {fmtDay(r.pay.dueDate)}</span>;
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Online clients</h1>
          <p>Coached remotely: weekly plans, check-ins and videos.</p>
        </div>
      </div>

      <section className="kpis" aria-label="Online totals">
        <KpiCard list="online" className="hero" label="Online clients. Show the list">
          <div className="k-top">Online clients<span className="ic"><MonitorSmartphone size={17} /></span></div>
          <strong className="num">{rows.length}</strong>
          <div className="sub">{rows.filter((r) => r.status === "active").length} active</div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="online_plan" label="Workout plans this week. Show the list">
          <div className="k-top">Plan this week<span className="ic"><ClipboardList size={17} /></span></div>
          <strong className="num">{planCount}</strong>
          <div className="sub">{rows.length - planCount} still need a plan for {fmtDay(week)}</div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="online_checkins" label="Recent check-ins. Show the list">
          <div className="k-top">Checked in · 2 weeks<span className="ic"><Scale size={17} /></span></div>
          <strong className="num">{recentCheckins}</strong>
          <div className="sub">sent a weight check-in recently</div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="online_overdue" label="Online clients with overdue fees. Show the list">
          <div className="k-top">Fees overdue<span className="ic"><AlertTriangle size={17} /></span></div>
          <strong className="num">{overdueCount}</strong>
          <div className="sub">{overdueCount ? "need to pay" : "Everyone is paid up"}</div>
          <span className="k-more">View details →</span>
        </KpiCard>
      </section>

      <section className="panel">
        <div className="panel-h"><h2>All online clients</h2><span className="meta">Week of {fmtDay(week)} · click a client for details</span></div>
        <OnlineFilters q={sp.q ?? ""} coach={sp.coach ?? ""} fee={sp.fee ?? ""} plan={sp.plan ?? ""} checkin={sp.checkin ?? ""} coaches={coaches} />
        <div className="panel-b tablewrap">
          {filtered.length === 0 ? (
            <p className="empty">{rows.length === 0 ? "No online clients yet. Add one from Members and pick an online package." : "No clients match these filters. Try another search or clear the filters."}</p>
          ) : (
            <table className={`tbl ${styles.tbl}`}>
              <thead><tr><th>Client</th><th>Coach</th><th>Fee</th><th>Last check-in</th><th>Plan this week</th><th className="r">Videos</th></tr></thead>
              <tbody>
                {pageRows.map((r) => (
                  <QuickRow key={r.id} memberId={r.id}>
                    <td data-label="Client">
                      <div className="person">
                        <div className="av">{initials(r.name)}</div>
                        <div>
                          <b>{r.name}</b>
                          <span>{r.goal ?? "No goal set"}{r.status !== "active" ? ` · ${r.status}` : ""}</span>
                        </div>
                      </div>
                    </td>
                    <td data-label="Coach">{r.coach ?? <span className="badge b-over">No coach</span>}</td>
                    <td data-label="Fee">{feeBadge(r)}</td>
                    <td data-label="Last check-in" className={styles.nowrap}>
                      {r.last ? (
                        <>
                          <b className="num">{r.last.weight.toFixed(1)} lb</b>
                          {r.change !== null && r.change !== 0 && <span className={`num ${r.change < 0 ? styles.down : styles.up}`}> {r.change > 0 ? "+" : ""}{r.change.toFixed(1)}</span>}
                          <span className={styles.sub}>{fmtDay(dayOf(r.last.createdAt))}{r.last.reviewedAt ? " · reviewed" : " · awaiting review"}</span>
                        </>
                      ) : (
                        <span className="muted">No check-ins yet</span>
                      )}
                    </td>
                    <td data-label="Plan this week">{r.plan ? <span className="badge b-paid">Yes</span> : <span className="badge b-pend">Not yet</span>}</td>
                    <td data-label="Videos" className="r num">{r.videos}</td>
                  </QuickRow>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {filtered.length > 0 && <Pager page={page} pageSize={PAGE} total={filtered.length} href={pageHref} label={filtered.length === rows.length ? "online clients" : `clients (of ${rows.length})`} />}
      </section>
    </>
  );
}
