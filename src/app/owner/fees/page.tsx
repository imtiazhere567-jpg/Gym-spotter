import MobileChoice from "@/components/MobileChoice";
import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, gte, ilike, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { AlertTriangle, CalendarCheck, ExternalLink, FileText, Hourglass, Search, Wallet } from "lucide-react";
import { getDb } from "@/db";
import { invoices, members, packages, payments, users } from "@/db/schema";
import { getToday } from "@/lib/clock";
import { addDays, addMonths, at, dayOf, diffDays, fmtDay, fmtDayLong, fmtMoney, monthName } from "@/lib/dates";
import { refreshFeeStatuses } from "@/lib/fees";
import { requireRole } from "@/lib/session";
import { initials } from "@/components/Logo";
import Receipt, { METHOD, payRef } from "../../invoice/Receipt";
import { loadReceipt } from "../../invoice/data";
import PrintButton from "../../invoice/[id]/PrintButton";
import { OpenRowActions, RemindAllButton, ResendButton } from "./FeeControls";
import { QuickRow } from "../_lib/QuickView";
import FeeFilters from "./FeeFilters";
import KpiLink from "./KpiLink";
import Pager, { paginate } from "@/components/Pager";
import styles from "./fees.module.css";

export const metadata: Metadata = { title: "Fees & invoices" };

const TABS = [
  { key: "all", label: "All" },
  { key: "unpaid", label: "Unpaid" },
  { key: "today", label: "Due today" },
  { key: "due", label: "Upcoming" },
  { key: "overdue", label: "Overdue" },
  { key: "paid", label: "Paid" },
] as const;
type Tab = (typeof TABS)[number]["key"];

/* Printing from this page prints only the receipt (the shell classes are global). */
const PRINT_CSS = `@media print {
  .owner-side, .demobar, .pagehead, .kpis, .toast { display: none !important; }
  .owner { display: block; }
  .owner-main { padding: 0; }
  body { background: #fff; }
}`;

type SP = { tab?: string; q?: string; inv?: string; month?: string; pkg?: string; type?: string; page?: string };

export default async function FeesPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole("owner");
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as Tab) : "all";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : "";
  const pkgF = sp.pkg ?? "";
  const typeF = sp.type === "offline" || sp.type === "online" ? sp.type : "";

  const db = await getDb();
  const today = await getToday(db);
  await refreshFeeStatuses(db, today);

  const monthStart = today.slice(0, 8) + "01";
  const nextMonthStart = addMonths(monthStart, 1);
  const monthEnd = addDays(nextMonthStart, -1);
  const monthLabel = `${monthName(Number(today.slice(5, 7)))} ${today.slice(0, 4)}`;
  const open = inArray(payments.status, ["pending", "overdue"]);

  // ---- KPIs ----
  const agg = (where: SQL | undefined) =>
    db.select({ n: sql<number>`count(*)::int`, amt: sql<number>`coalesce(sum(${payments.amount}), 0)::int` }).from(payments).where(where);
  const [[collected], [pendingMonth], [overdue], [dueToday]] = await Promise.all([
    agg(and(eq(payments.status, "paid"), gte(payments.paidAt, at(monthStart)), lt(payments.paidAt, at(nextMonthStart)))),
    agg(and(open, sql`${payments.dueDate} <= ${monthEnd}`)),
    agg(eq(payments.status, "overdue")),
    agg(and(eq(payments.status, "pending"), eq(payments.dueDate, today))),
  ]);
  const [lastInv] = await db.select({ no: invoices.invoiceNo }).from(invoices).orderBy(desc(invoices.invoiceNo)).limit(1);

  // ---- Last 6 months collected ----
  const stripStart = addMonths(monthStart, -5);
  const paidRecent = await db
    .select({ amount: payments.amount, paidAt: payments.paidAt })
    .from(payments)
    .where(and(eq(payments.status, "paid"), gte(payments.paidAt, at(stripStart)), lt(payments.paidAt, at(nextMonthStart))));
  const months = Array.from({ length: 6 }, (_, i) => addMonths(stripStart, i).slice(0, 7));
  const byMonth = new Map(months.map((m) => [m, 0]));
  for (const p of paidRecent) {
    const m = dayOf(p.paidAt!).slice(0, 7);
    if (byMonth.has(m)) byMonth.set(m, byMonth.get(m)! + p.amount);
  }
  const maxMonth = Math.max(1, ...byMonth.values());

  // ---- Payments list: open payments + paid in the last 60 days ----
  const search = q ? or(ilike(users.name, `%${q}%`), ilike(invoices.invoiceNo, `%${q}%`)) : undefined;
  const rows = await db
    .select({
      id: payments.id,
      amount: payments.amount,
      periodStart: payments.periodStart,
      periodEnd: payments.periodEnd,
      dueDate: payments.dueDate,
      status: payments.status,
      paidAt: payments.paidAt,
      method: payments.method,
      providerRef: payments.providerRef,
      invoiceId: invoices.id,
      invoiceNo: invoices.invoiceNo,
      memberId: members.id,
      name: users.name,
      type: members.type,
      hasPt: members.hasPt,
      pkg: packages.name,
    })
    .from(payments)
    .innerJoin(members, eq(members.id, payments.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .leftJoin(invoices, eq(invoices.paymentId, payments.id))
    .where(and(or(open, and(eq(payments.status, "paid"), gte(payments.paidAt, at(month && `${month}-01` < addDays(today, -60) ? `${month}-01` : addDays(today, -60))))), search));

  // Overdue first (oldest first), then due/upcoming by date, then paid newest first.
  const rank = { overdue: 0, pending: 1, paid: 2 } as const;
  rows.sort((a, b) =>
    rank[a.status] - rank[b.status] ||
    (a.status === "paid" ? (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0) : a.dueDate.localeCompare(b.dueDate)),
  );
  const inTab = (r: (typeof rows)[number], t: Tab) =>
    t === "all" ? true
    : t === "unpaid" ? r.status !== "paid"
    : t === "today" ? r.status === "pending" && r.dueDate === today
    : t === "due" ? r.status === "pending"
    : r.status === t;
  const pkgOptions = [...new Set(rows.map((r) => r.pkg))].sort();
  const inFilters = (r: (typeof rows)[number]) =>
    (!pkgF || r.pkg === pkgF) && (!typeF || r.type === typeF) &&
    (!month || (r.status === "paid" ? !!r.paidAt && dayOf(r.paidAt).startsWith(month) : r.dueDate.startsWith(month) || r.dueDate < `${month}-01`));
  const scoped = rows.filter(inFilters);
  const counts = Object.fromEntries(TABS.map((t) => [t.key, scoped.filter((r) => inTab(r, t.key)).length])) as Record<Tab, number>;
  const fullList = scoped.filter((r) => inTab(r, tab));
  const PAGE = 15;
  const mLabel = (ym: string) => `${monthName(Number(ym.slice(5, 7)))} ${ym.slice(0, 4)}`;
  const emptyText =
    tab === "paid" ? (month ? `No payments collected in ${mLabel(month)} yet.` : "No paid fees in the last 60 days.")
    : tab === "today" ? "No fees are due today. Nice and quiet."
    : tab === "overdue" ? "No overdue fees. Everyone is paid up."
    : tab === "unpaid" ? "No unpaid fees. Everyone is paid up."
    : tab === "due" ? "No upcoming fees."
    : "No payments match these filters.";
  const { page, rows: list } = paginate(fullList, sp.page, PAGE);
  const monthOptions = Array.from({ length: 6 }, (_, i) => addMonths(monthStart, -i).slice(0, 7));

  // ---- Invoice preview ----
  const invParam = Number(sp.inv);
  const selectedId = invParam > 0 ? invParam : list.find((r) => r.invoiceId)?.invoiceId ?? rows.find((r) => r.invoiceId)?.invoiceId;
  const receipt = selectedId ? await loadReceipt(db, selectedId) : null;

  const qs = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { tab: tab === "all" ? undefined : tab, q: q || undefined, month: month || undefined, pkg: pkgF || undefined, type: typeF || undefined, page: page > 1 ? String(page) : undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/owner/fees?${s}` : "/owner/fees";
  };
  const baseQuery = new URLSearchParams(Object.entries({ tab: tab === "all" ? "" : tab, q, month, pkg: pkgF, type: typeF }).filter(([, v]) => v)).toString();

  const badge = (r: (typeof rows)[number]) => {
    if (r.status === "paid") return <span className="badge b-paid">Paid</span>;
    if (r.providerRef?.startsWith("bank-claim:")) return <span className="badge b-info" title="The member says they sent a bank transfer. Check your bank, then Mark as Paid (Bank).">Transfer reported</span>;
    const d = diffDays(today, r.dueDate);
    if (r.status === "overdue" || d < 0) return <span className="badge b-over">Overdue · {-d}d</span>;
    if (d === 0) return <span className="badge b-pend">Due today</span>;
    if (d <= 7) return <span className="badge b-pend">Due in {d} day{d === 1 ? "" : "s"}</span>;
    return <span className="badge b-muted">Upcoming</span>;
  };

  return (
    <>
      <style>{PRINT_CSS}</style>
      <div className="pagehead">
        <div>
          <h1>Fees &amp; invoices</h1>
          <p>{monthLabel} · mark payments, send reminders, check receipts.</p>
        </div>
        <span className="sp" />
        <form className={styles.search} role="search" action="/owner/fees">
          <Search size={16} aria-hidden="true" />
          <label className="sr-only" htmlFor="fee-q">Search member or invoice</label>
          <input id="fee-q" name="q" type="search" defaultValue={q} placeholder="Search member or invoice…" autoComplete="off" />
          {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
        </form>
        <RemindAllButton count={overdue.n} />
      </div>

      <section className="kpis" aria-label="Fee totals">
        <KpiLink href={`${qs({ tab: "paid", month: monthStart.slice(0, 7), page: undefined, inv: undefined })}#payments`} className={`kpi hero ${tab === "paid" && month === monthStart.slice(0, 7) ? "on" : ""}`}>
          <div className="k-top">Collected · {monthName(Number(today.slice(5, 7)))}<span className="ic"><Wallet size={17} /></span></div>
          <strong className="num">{fmtMoney(collected.amt)}</strong>
          <div className="sub">{collected.n} payment{collected.n === 1 ? "" : "s"}{lastInv ? ` · up to ${lastInv.no}` : ""}</div>
          <span className="k-more">Show below ↓</span>
        </KpiLink>
        <KpiLink href={`${qs({ tab: "unpaid", month: undefined, page: undefined, inv: undefined })}#payments`} className={`kpi ${tab === "unpaid" ? "on" : ""}`}>
          <div className="k-top">Pending · {monthName(Number(today.slice(5, 7)))}<span className="ic"><Hourglass size={17} /></span></div>
          <strong className="num">{fmtMoney(pendingMonth.amt)}</strong>
          <div className="sub">{pendingMonth.n} fees: overdue + due by {fmtDay(monthEnd)}</div>
          <span className="k-more">Show below ↓</span>
        </KpiLink>
        <KpiLink href={`${qs({ tab: "overdue", month: undefined, page: undefined, inv: undefined })}#payments`} className={`kpi ${tab === "overdue" ? "on" : ""}`}>
          <div className="k-top">Overdue<span className="ic"><AlertTriangle size={17} /></span></div>
          <strong className="num">{overdue.n}</strong>
          <div className="sub"><span className={styles.bad}>{fmtMoney(overdue.amt)}</span> outstanding</div>
          <span className="k-more">Show below ↓</span>
        </KpiLink>
        <KpiLink href={`${qs({ tab: "today", month: undefined, page: undefined, inv: undefined })}#payments`} className={`kpi ${tab === "today" ? "on" : ""}`}>
          <div className="k-top">Due today<span className="ic"><CalendarCheck size={17} /></span></div>
          <strong className="num">{dueToday.n}</strong>
          <div className="sub"><span className={styles.warn}>{fmtMoney(dueToday.amt)}</span> to collect</div>
          <span className="k-more">Show below ↓</span>
        </KpiLink>
      </section>

      <section className={`panel ${styles.stripPanel}`} aria-label="Collected in the last 6 months">
        <div className="panel-h">
          <h2>Collected by month</h2><span className="meta">Last 6 months · click a month to see its payments below</span><span className="sp" />
          <span className={styles.total6}>Total <b className="num">{fmtMoney([...byMonth.values()].reduce((x, v) => x + v, 0))}</b></span>
        </div>
        <div className={`panel-b ${styles.chart}`}>
          {months.map((m) => {
            const v = byMonth.get(m)!;
            const current = m === today.slice(0, 7);
            const selected = month === m && tab === "paid";
            const pct = v > 0 ? Math.max(6, Math.round((v / maxMonth) * 100)) : 0;
            return (
              <Link key={m} href={`${qs({ tab: "paid", month: m, page: undefined, inv: undefined })}#payments`} scroll={false}
                className={`${styles.col} ${current ? styles.colNow : ""} ${selected ? styles.colSel : ""}`}
                aria-label={`${monthName(Number(m.slice(5, 7)))} ${m.slice(0, 4)}: ${fmtMoney(v)} collected. Show payments`}>
                <b className={`num ${styles.colVal}`}>{v > 0 ? fmtMoney(v) : "$0"}</b>
                <span className={styles.colTrack} aria-hidden="true">{pct > 0 ? <i style={{ height: `${pct}%` }} /> : <em />}</span>
                <span className={styles.colLabel}>{monthName(Number(m.slice(5, 7)))}<small>{m.slice(0, 4)}{current ? " · so far" : ""}</small></span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className={`grid12 ${styles.grid}`}>
        <div className="panel c8" id="payments" style={{ scrollMarginTop: 60 }}>
          <div className="panel-h">
            <h2>Payments</h2>
            <span className="meta">{month ? `${monthName(Number(month.slice(5)))} ${month.slice(0, 4)}` : "Open fees + paid in the last 60 days"} · click a row for details</span>
            <span className="sp" />
            <MobileChoice label="Filter payments" value={tab} options={TABS.map((t) => ({ value: t.key, label: t.label, count: counts[t.key], href: qs({ tab: t.key === "all" ? undefined : t.key, inv: undefined, page: undefined }) }))} />
            <nav className="tabs hide-m" aria-label="Filter payments">
              {TABS.map((t) => (
                <Link key={t.key} href={qs({ tab: t.key === "all" ? undefined : t.key, inv: undefined, page: undefined })} className={tab === t.key ? "on" : ""} aria-current={tab === t.key ? "page" : undefined}>
                  {t.label}<span className={styles.n}>{counts[t.key]}</span>
                </Link>
              ))}
            </nav>
          </div>
          <FeeFilters month={month} pkg={pkgF} type={typeF} plans={pkgOptions}
            months={monthOptions.map((m) => ({ value: m, label: `${monthName(Number(m.slice(5)))} ${m.slice(0, 4)}` }))}
            base={Object.fromEntries(Object.entries({ tab: tab === "all" ? "" : tab, q }).filter(([, v]) => v)) as Record<string, string>} />
          <div className="panel-b tablewrap">
            {q && <p className={styles.searchNote}>Showing results for <b>&ldquo;{q}&rdquo;</b> · <Link className="link" href={qs({ q: undefined })}>Clear search</Link></p>}
            <table className={`tbl ${styles.tbl}`}>
              <thead>
                <tr><th>Member</th><th>Package</th><th>Period</th><th>Due date</th><th>Status</th><th>Method</th><th className="r">Amount</th><th>Invoice</th><th className="r">Action</th></tr>
              </thead>
              <tbody>
                {list.length === 0 && (
                  <tr><td colSpan={9} className="empty">{q ? `No payments match “${q}”. Try a member name or an invoice number like INV-2026-0412.` : emptyText}</td></tr>
                )}
                {list.map((r) => {
                  const sel = r.invoiceId != null && r.invoiceId === receipt?.invoiceId;
                  return (
                    <QuickRow key={r.id} memberId={r.memberId} className={sel ? styles.sel : undefined}>
                      <td data-label="Member">
                        <div className="person">
                          <div className="av">{initials(r.name)}</div>
                          <div><b>{r.name}</b><span>{r.type === "online" ? "Online client" : r.hasPt ? "Offline · PT" : "Offline member"}</span></div>
                        </div>
                      </td>
                      <td data-label="Package">{r.pkg}</td>
                      <td data-label="Period" className={`num ${styles.nowrap}`}>{fmtDay(r.periodStart)} – {fmtDay(r.periodEnd)}</td>
                      <td data-label="Due date" className={`num ${styles.nowrap}`}>{fmtDayLong(r.dueDate)}</td>
                      <td data-label="Status">{badge(r)}</td>
                      <td data-label="Method" className={styles.nowrap}>{r.method ? <>{METHOD[r.method]}{payRef(r.method, r.providerRef) && <small className="muted" style={{ display: "block" }}>{payRef(r.method, r.providerRef)}</small>}</> : <span className="muted">—</span>}</td>
                      <td data-label="Amount" className={`r num ${styles.amt}`}>{fmtMoney(r.amount)}</td>
                      <td data-label="Invoice" className={styles.nowrap}>
                        {r.invoiceNo ? (
                          <><span className={styles.mono}>{r.invoiceNo}</span><span className={styles.sub}>Paid {r.paidAt ? fmtDay(dayOf(r.paidAt)) : ""}</span></>
                        ) : (
                          <span className={styles.sub}>Issued when paid</span>
                        )}
                      </td>
                      <td data-label="Action">
                        {r.status === "paid" ? (
                          <div className="actions">
                            {r.invoiceId && (
                              <Link className="btn btn-s btn-sm" href={qs({ inv: String(r.invoiceId) })} scroll={false} aria-label={`Show invoice ${r.invoiceNo} for ${r.name}`}>
                                <FileText size={13} aria-hidden="true" />View
                              </Link>
                            )}
                          </div>
                        ) : (
                          <OpenRowActions paymentId={r.id} name={r.name} baseQuery={baseQuery} />
                        )}
                      </td>
                    </QuickRow>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={PAGE} total={fullList.length} href={(n) => qs({ page: n > 1 ? String(n) : undefined })} label="payments" />
        </div>

        <div className={`panel c4 ${styles.sticky}`} aria-labelledby="inv-title">
          <div className="panel-h"><h2 id="inv-title">Invoice preview</h2><span className="sp" />{receipt && <span className="badge b-paid">Sent on WhatsApp</span>}</div>
          {receipt ? (
            <>
              <div className={styles.receiptWrap}><Receipt r={receipt} /></div>
              <div className={styles.rActions}>
                <PrintButton className="btn btn-s btn-sm" />
                <Link className="btn btn-s btn-sm" href={`/invoice/${receipt.invoiceId}`}><ExternalLink size={14} aria-hidden="true" />Open page</Link>
                <ResendButton invoiceId={receipt.invoiceId} />
              </div>
            </>
          ) : (
            <p className="empty">Pick a paid payment to see its invoice. Receipts appear here as soon as you mark a fee as paid.</p>
          )}
        </div>
      </section>
    </>
  );
}
