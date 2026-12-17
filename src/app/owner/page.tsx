import MobileChoice from "@/components/MobileChoice";
import Link from "next/link";
import { AlertTriangle, CalendarCheck, CalendarClock, Hourglass, Inbox, PartyPopper, Search, UserPlus, Users, Wallet } from "lucide-react";
import { getDb } from "@/db";
import { getNow, getToday } from "@/lib/clock";
import { addDays, diffDays, fmtDay, fmtMoney, monthName, timeOf, weekday } from "@/lib/dates";
import { refreshFeeStatuses } from "@/lib/fees";
import { requireRole } from "@/lib/session";
import { initials } from "@/components/Logo";
import { MarkPaidButton, RemindAllButton, RemindButton } from "./_lib/FeeButtons";
import { KpiCard, ListLink, MonthBar, QuickBox, QuickItem, QuickRow } from "./_lib/QuickView";
import { inArray } from "drizzle-orm";
import { members } from "@/db/schema";
import Pager, { paginate } from "@/components/Pager";
import DashFeeFilters from "./DashFeeFilters";
import {
  MESSAGE_TYPE_LABEL, collectedByMonth, dashboardKpis, dueTodayPayments, fmtWhen, lastFeeReminders, messageTypeBadge,
  newMembersThisMonth, openPaymentsDueBetween, overduePayments, recentMessages, sessionsOn,
} from "./_lib/queries";
import { ChannelIcon } from "./_lib/ui";
import s from "./_lib/owner.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

const DAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const k = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n));

/** A round axis step (1/2/2.5/5 × 10^n) giving 3–5 gridlines above zero, and the top value. */
function axis(max: number) {
  const target = Math.max(max, 1000) / 4;
  const pow = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((v) => v >= target) ?? 10 * pow;
  const steps = Math.max(1, Math.ceil(max / step));
  return { step, steps, top: step * steps };
}

type SP = { tab?: string; fq?: string; fpkg?: string; fsort?: string; fp?: string };

export default async function OwnerDashboard({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole("owner");
  const sp = await searchParams;
  const tabParam = sp.tab;
  const tab = tabParam === "due" ? "due" : "overdue";
  const db = await getDb();
  const now = await getNow(db);
  const today = await getToday(db);
  await refreshFeeStatuses(db, today);

  const [kpi, months, sessions, overdue, dueToday, newMembers, expiring, messages] = await Promise.all([
    dashboardKpis(db, today),
    collectedByMonth(db, today, 6),
    sessionsOn(db, today),
    overduePayments(db),
    dueTodayPayments(db, today),
    newMembersThisMonth(db, today),
    openPaymentsDueBetween(db, addDays(today, 1), addDays(today, 7)),
    recentMessages(db, { day: today, until: now, limit: 5 }),
  ]);
  const allFeeRows = tab === "due" ? dueToday : overdue;
  // Filters + sort + pagination for "Fees needing action"
  const fq = (sp.fq ?? "").trim().toLowerCase();
  const fpkg = sp.fpkg ?? "";
  const fsort = sp.fsort === "amount" || sp.fsort === "name" ? sp.fsort : "due";
  const pkgOptions = [...new Set(allFeeRows.map((r) => r.packageName))].sort();
  const filtered = allFeeRows
    .filter((r) => (!fq || r.name.toLowerCase().includes(fq)) && (!fpkg || r.packageName === fpkg))
    .sort((a, b) => fsort === "amount" ? b.p.amount - a.p.amount : fsort === "name" ? a.name.localeCompare(b.name) : a.p.dueDate.localeCompare(b.p.dueDate));
  const FEE_PAGE = 8;
  const { page: fpage, rows: feeRows } = paginate(filtered, sp.fp, FEE_PAGE);
  const feeHref = (over: Partial<SP>) => {
    const p = new URLSearchParams();
    const m = { tab: tab === "overdue" ? undefined : tab, fq: sp.fq, fpkg: sp.fpkg, fsort: sp.fsort, fp: undefined as string | undefined, ...over };
    for (const [k2, v] of Object.entries(m)) if (v) p.set(k2, String(v));
    const q = p.toString();
    return `/owner${q ? `?${q}` : ""}#fees-title`;
  };
  const lastRem = await lastFeeReminders(db, feeRows.map((r) => r.userId));
  const msgUserIds = [...new Set(messages.map((m) => m.recipientUserId))];
  const msgMembers = msgUserIds.length ? await db.select({ id: members.id, userId: members.userId }).from(members).where(inArray(members.userId, msgUserIds)) : [];
  const memberByUser = new Map(msgMembers.map((x) => [x.userId, x.id]));

  const hour = Number(timeOf(now).slice(0, 2));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const [, mm, dd] = today.split("-").map(Number);
  const lastMonth = monthName(((mm + 10) % 12) + 1);
  const change = kpi.collectedLastMonth > 0 ? Math.round(((kpi.collectedThisMonth - kpi.collectedLastMonth) / kpi.collectedLastMonth) * 100) : null;

  // Chart geometry: y from 200 (0) to 20 (top), bars 56 wide, 97 apart starting at x=74.
  const { step, steps, top } = axis(Math.max(...months.map((m) => m.total)));
  const y = (v: number) => 200 - (v / top) * 180;
  const ticks = Array.from({ length: steps + 1 }, (_, i) => i * step);
  const chartLabel = "Fees collected per month: " + months.map((m) => `${MONTH_FULL[Number(m.key.slice(5)) - 1]} ${fmtMoney(m.total)}`).join(", ");

  // The next upcoming session gets highlighted.
  const nextIdx = sessions.findIndex((x) => x.status === "scheduled" && x.at.getTime() + 60 * 60 * 1000 > now.getTime());

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>{greeting}</h1>
          <p>{DAY_FULL[weekday(today)]}, {dd} {MONTH_FULL[mm - 1]} · here&apos;s what needs you today.</p>
        </div>
        <span className="sp" />
        <form action="/owner/members" className={s.search} role="search">
          <Search size={17} aria-hidden="true" />
          <label htmlFor="dash-q" className="sr-only">Search members</label>
          <input id="dash-q" name="q" type="search" placeholder="Search members or phone…" autoComplete="off" />
        </form>
        <Link className="btn btn-p" href="/owner/members?add=1"><UserPlus size={17} />Add member</Link>
      </div>

      {/* KPIs */}
      <section className={`kpis ${s.kpis}`} aria-label="Key numbers">
        <KpiCard list="members" label={`Total members: ${kpi.total}. Show the list`}>
          <div className="k-top">Total members<span className="ic"><Users size={17} /></span></div>
          <strong className="num">{kpi.total}</strong>
          <div className={s.split} aria-hidden="true">
            <span style={{ flex: kpi.offline, background: "var(--ink-950)" }} />
            <span style={{ flex: kpi.online, background: "var(--volt-400)" }} />
          </div>
          <div className="sub">{kpi.offline} offline · {kpi.online} online · {kpi.pt} on PT</div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="due" label="Fees due today. Show the list">
          <div className="k-top">Fees due today<span className="ic"><CalendarCheck size={17} /></span></div>
          <strong className="num">{kpi.dueTodayCount}</strong>
          <div className="sub">
            {kpi.dueTodayCount ? <><span className={s.warn}>{fmtMoney(kpi.dueTodayAmount)}</span> to collect</> : "Nothing due today"}
          </div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="overdue" label="Overdue fees. Show the list">
          <div className="k-top">Overdue<span className="ic"><AlertTriangle size={17} /></span></div>
          <strong className="num">{kpi.overdueCount}</strong>
          <div className="sub">
            {kpi.overdueCount ? <><span className={s.bad}>{fmtMoney(kpi.overdueAmount)}</span> outstanding</> : "Everyone is up to date"}
          </div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="collected" className="hero" label="Collected this month. Show the payments">
          <div className="k-top">Collected · {MONTH_FULL[mm - 1]}<span className="ic"><Wallet size={17} /></span></div>
          <strong className="num">{fmtMoney(kpi.collectedThisMonth)}</strong>
          <div className="sub">
            {change === null ? `No payments in ${lastMonth} to compare` : (
              <><span className={change >= 0 ? s.upHero : s.downHero}>{change >= 0 ? "+" : ""}{change}%</span> vs {lastMonth} ({kpi.collectedLastMonth.toLocaleString("en-US")})</>
            )}
          </div>
          <span className="k-more">View details →</span>
        </KpiCard>
        <KpiCard list="pending" label="Pending this month. Show the list">
          <div className="k-top">Pending · {MONTH_FULL[mm - 1]}<span className="ic"><Hourglass size={17} /></span></div>
          <strong className="num">{fmtMoney(kpi.pendingThisMonth)}</strong>
          <div className="sub">Due + overdue + due by month end</div>
          <span className="k-more">View details →</span>
        </KpiCard>
      </section>

      {/* Chart + sessions */}
      <section className="grid12">
        <div className="panel c8">
          <div className="panel-h">
            <h2>Fees collected</h2><span className="meta">Last 6 months · USD · click a bar for details</span><span className="sp" />
            <div className={s.legend}>
              <span><i style={{ background: "var(--volt-700)" }} />Collected</span>
              <span><i style={{ background: "var(--ink-950)" }} />This month (so far)</span>
            </div>
          </div>
          <div className={`panel-b ${s.chart}`}>
            <svg viewBox="0 0 640 230" role="img" aria-label={chartLabel}>
              <g stroke="#E4E7EC" strokeWidth="1">
                {ticks.map((v) => (
                  <line key={v} x1="48" x2="630" y1={y(v)} y2={y(v)} strokeDasharray={v ? "3 4" : undefined} />
                ))}
              </g>
              {ticks.map((v) => (
                <text key={v} x="40" y={y(v) + 4} textAnchor="end">{k(v)}</text>
              ))}
              {months.map((m, i) => {
                const x = 74 + i * 97;
                const current = i === months.length - 1;
                const yy = y(m.total);
                return (
                  <MonthBar key={m.key} ym={m.key} label={`${MONTH_FULL[Number(m.key.slice(5)) - 1]} ${m.key.slice(0, 4)}`}>
                    <rect x={x - 8} y={20} width="72" height="210" fill="transparent" />
                    {m.total > 0 && <rect x={x} y={yy} width="56" height={200 - yy} rx={Math.min(6, (200 - yy) / 2)} fill={current ? "#0E1116" : "#4D7C0F"} />}
                    <text className={s.val} x={x + 28} y={yy - 6} textAnchor="middle">{k(m.total)}</text>
                    <text x={x + 28} y="220" textAnchor="middle">{monthName(Number(m.key.slice(5)))}</text>
                  </MonthBar>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="panel c4">
          <div className="panel-h">
            <h2>Today&apos;s PT sessions</h2><span className="meta">{sessions.length} session{sessions.length === 1 ? "" : "s"}</span><span className="sp" />
            <ListLink list="sessions">Next 7 days</ListLink>
          </div>
          <div className="panel-b">
            {sessions.length === 0 ? (
              <div className={s.empty}><CalendarClock size={22} /><b>No PT sessions today</b>A quiet day on the floor.</div>
            ) : (
              <ul className={s.sessions}>
                {sessions.map((x, i) => {
                  const t = timeOf(x.at);
                  const isNext = i === nextIdx;
                  const reminder = timeOf(new Date(x.at.getTime() - 60 * 60 * 1000));
                  const badge =
                    x.status === "done" ? <span className="badge b-paid">Done</span>
                    : x.status === "missed" ? <span className="badge b-over">Missed</span>
                    : x.status === "cancelled" ? <span className="badge b-muted">Cancelled</span>
                    : isNext ? <span className="badge b-pend">Next · reminder {reminder}</span>
                    : x.at.getTime() <= now.getTime() ? <span className="badge b-info">In progress</span>
                    : <span className="badge b-muted">Upcoming</span>;
                  return (
                    <QuickItem key={x.id} memberId={x.memberId} sessionId={x.id} className={x.status === "done" ? s.done : isNext ? s.next : undefined}>
                      <time>{t}</time>
                      <div className={s.who}>
                        <b>{x.memberName}</b>
                        <span>with {x.trainerName.split(" ")[0]}{x.focus ? ` · ${x.focus}` : ""}</span>
                      </div>
                      {badge}
                    </QuickItem>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Fees needing action */}
      <section className="panel" aria-labelledby="fees-title">
        <div className="panel-h">
          <h2 id="fees-title">Fees needing action</h2><span className="sp" />
          <MobileChoice label="Fee list" value={tab} options={[{ value: "overdue", label: "Overdue", count: overdue.length, href: feeHref({ tab: undefined, fp: undefined }) }, { value: "due", label: "Due today", count: dueToday.length, href: feeHref({ tab: "due", fp: undefined }) }]} />
          <nav className="tabs hide-m" aria-label="Fee lists">
            <Link href={feeHref({ tab: undefined, fp: undefined })} scroll={false} className={tab === "overdue" ? "on" : ""} aria-current={tab === "overdue" ? "page" : undefined}>
              Overdue<span className={s.n}>{overdue.length}</span>
            </Link>
            <Link href={feeHref({ tab: "due", fp: undefined })} scroll={false} className={tab === "due" ? "on" : ""} aria-current={tab === "due" ? "page" : undefined}>
              Due today<span className={s.n}>{dueToday.length}</span>
            </Link>
          </nav>
          <RemindAllButton paymentIds={filtered.map((r) => r.p.id)} />
        </div>
        <DashFeeFilters tab={tab} fq={sp.fq ?? ""} fpkg={fpkg} fsort={fsort} plans={pkgOptions} />
        <div className="panel-b tablewrap">
          {feeRows.length === 0 ? (
            <div className={s.empty}>
              <PartyPopper size={22} />
              <b>{allFeeRows.length ? "No fees match these filters" : tab === "due" ? "No fees due today" : "No overdue fees"}</b>
              {allFeeRows.length ? "Try another name or plan." : tab === "due" ? "Nobody's fee falls due today." : "Everyone has paid on time. Nice."}
            </div>
          ) : (
            <table className="tbl">
              <thead>
                <tr><th>Member</th><th>Package</th><th>Due date</th><th>Status</th><th>Last reminder</th><th className="r">Amount</th><th className="r">Actions</th></tr>
              </thead>
              <tbody>
                {feeRows.map((r) => {
                  const late = diffDays(r.p.dueDate, today);
                  const lr = lastRem.get(r.userId);
                  return (
                    <QuickRow key={r.p.id} memberId={r.memberId}>
                      <td data-label="Member">
                        <div className="person">
                          <div className="av">{initials(r.name)}</div>
                          <div><b>{r.name}</b><span>{r.type === "online" ? "Online client" : "Offline member"}</span></div>
                        </div>
                      </td>
                      <td data-label="Package">{r.packageName}{r.hasPt ? " + PT" : ""}</td>
                      <td data-label="Due date" className="num">{fmtDay(r.p.dueDate)}</td>
                      <td data-label="Status">{tab === "due" ? <span className="badge b-pend">Due today</span> : <span className="badge b-over">Overdue · {late}d</span>}</td>
                      <td data-label="Last reminder" className={s.lastRem}>{lr ? fmtWhen(lr.at, today, lr.channel) : "None yet"}</td>
                      <td data-label="Amount" className={s.amt}>{fmtMoney(r.p.amount)}</td>
                      <td data-label="Actions">
                        <div className="actions">
                          <RemindButton paymentId={r.p.id} name={r.name} />
                          <MarkPaidButton paymentId={r.p.id} name={r.name} />
                        </div>
                      </td>
                    </QuickRow>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {filtered.length > 0 && <Pager page={fpage} pageSize={FEE_PAGE} total={filtered.length} href={(n) => feeHref({ fp: n > 1 ? String(n) : undefined })} label="fees" />}
      </section>

      {/* Bottom row */}
      <section className="grid12">
        <div className="panel c4">
          <div className="panel-h"><h2>New members</h2><span className="meta">{MONTH_FULL[mm - 1]}</span><span className="sp" /><ListLink list="new">View all</ListLink></div>
          <div className="panel-b">
            {newMembers.length === 0 ? (
              <div className={s.empty}><UserPlus size={22} /><b>No new members yet this month</b><Link className="link" href="/owner/members?add=1">Add a member</Link></div>
            ) : (
              <ul className={s.list}>
                {newMembers.map((m) => (
                  <QuickItem key={m.id} memberId={m.id}>
                    <div className="av">{initials(m.name)}</div>
                    <div><b>{m.name}</b>
                      <div className={s.meta}>
                        {m.type === "online" ? <><span className="badge b-info">Online</span>{m.packageName}</> : <>Offline · {m.packageName}{m.hasPt ? " + PT" : ""}</>}
                      </div>
                    </div>
                    <div className={s.right}><b>{fmtDay(m.joiningDate)}</b>joined</div>
                  </QuickItem>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="panel c4">
          <div className="panel-h"><h2>Packages expiring</h2><span className="meta">Next 7 days</span><span className="sp" /><ListLink list="expiring">View all</ListLink></div>
          <div className="panel-b">
            {expiring.length === 0 ? (
              <div className={s.empty}><CalendarCheck size={22} /><b>Nothing expiring this week</b>No renewals due in the next 7 days.</div>
            ) : (
              <ul className={s.list}>
                {expiring.map((r) => {
                  const d = diffDays(today, r.p.dueDate);
                  return (
                    <QuickItem key={r.p.id} memberId={r.memberId}>
                      <div className="av">{initials(r.name)}</div>
                      <div><b>{r.name}</b><div className={s.meta}>{r.packageName} · {fmtMoney(r.p.amount)}</div></div>
                      <div className={s.right}><b>{fmtDay(r.p.dueDate)}</b>in {d} day{d === 1 ? "" : "s"}</div>
                    </QuickItem>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="panel c4">
          <div className="panel-h"><h2>Messages sent</h2><span className="meta">Today</span><span className="sp" /><ListLink list="messages">View all</ListLink></div>
          <div className="panel-b">
            {messages.length === 0 ? (
              <div className={s.empty}><Inbox size={22} /><b>No messages sent yet today</b>Reminders go out automatically as the day goes on.</div>
            ) : (
              messages.map((m) => {
                const who = m.recipientRole === "owner" ? "You (owner)" : m.recipientRole === "trainer" ? `${m.recipientName.split(" ")[0]} (trainer)` : m.recipientName;
                const when = m.sentAt ?? m.scheduledFor;
                return (
                  <QuickBox key={m.id} memberId={memberByUser.get(m.recipientUserId)} list="messages" className={s.msg}>
                    <ChannelIcon channel={m.channel} queued={m.status === "queued"} className={(c) => `${s.ch} ${c === "wa" ? "" : s[`ch-${c}`]}`} />
                    <div style={{ minWidth: 0 }}>
                      <div className={s.row}>
                        <b>{who}</b>
                        {m.status === "failed" ? <span className="badge b-over">Failed</span>
                          : m.channel === "sms" ? <span className="badge b-info">via SMS</span>
                          : <span className={`badge ${messageTypeBadge(m.type)}`}>{MESSAGE_TYPE_LABEL[m.type] ?? m.type}</span>}
                        <time>{timeOf(when)}</time>
                      </div>
                      <p title={m.body}>{m.body}</p>
                    </div>
                  </QuickBox>
                );
              })
            )}
          </div>
        </div>
      </section>
    </>
  );
}
