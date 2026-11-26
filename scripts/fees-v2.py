"""One-off: fees page v2 — clickable KPI boxes filter the table, redesigned month chart, custom filter dropdowns."""
P = "src/app/owner/fees/page.tsx"
s = open(P, encoding="utf8").read()

def rep(a, b):
    global s
    if a not in s:
        print("NO MATCH:", a[:90])
    s = s.replace(a, b, 1)

rep('import { QuickRow } from "../_lib/QuickView";', 'import { QuickRow } from "../_lib/QuickView";\nimport FeeFilters from "./FeeFilters";')

# KPI boxes → links that filter the table below
rep('''        <div className="kpi hero">
          <div className="k-top">Collected''', '''        <Link href={`${qs({ tab: "paid", month: monthStart.slice(0, 7), page: undefined, inv: undefined })}#payments`} scroll={false} className={`kpi hero ${tab === "paid" && month === monthStart.slice(0, 7) ? "on" : ""}`}>
          <div className="k-top">Collected''')
rep('''          <div className="sub">{collected.n} payment{collected.n === 1 ? "" : "s"}{lastInv ? ` · up to ${lastInv.no}` : ""}</div>
        </div>''', '''          <div className="sub">{collected.n} payment{collected.n === 1 ? "" : "s"}{lastInv ? ` · up to ${lastInv.no}` : ""}</div>
          <span className="k-more">Show below ↓</span>
        </Link>''')
rep('''        <div className="kpi">
          <div className="k-top">Pending''', '''        <Link href={`${qs({ tab: "unpaid", month: undefined, page: undefined, inv: undefined })}#payments`} scroll={false} className={`kpi ${tab === "unpaid" ? "on" : ""}`}>
          <div className="k-top">Pending''')
rep('''          <div className="sub">{pendingMonth.n} fees: overdue + due by {fmtDay(monthEnd)}</div>
        </div>''', '''          <div className="sub">{pendingMonth.n} fees: overdue + due by {fmtDay(monthEnd)}</div>
          <span className="k-more">Show below ↓</span>
        </Link>''')
rep('''        <div className="kpi">
          <div className="k-top">Overdue''', '''        <Link href={`${qs({ tab: "overdue", month: undefined, page: undefined, inv: undefined })}#payments`} scroll={false} className={`kpi ${tab === "overdue" ? "on" : ""}`}>
          <div className="k-top">Overdue''')
rep('''          <div className="sub"><span className={styles.bad}>{fmtMoney(overdue.amt)}</span> outstanding</div>
        </div>''', '''          <div className="sub"><span className={styles.bad}>{fmtMoney(overdue.amt)}</span> outstanding</div>
          <span className="k-more">Show below ↓</span>
        </Link>''')
rep('''        <div className="kpi">
          <div className="k-top">Due today''', '''        <Link href={`${qs({ tab: "today", month: undefined, page: undefined, inv: undefined })}#payments`} scroll={false} className={`kpi ${tab === "today" ? "on" : ""}`}>
          <div className="k-top">Due today''')
rep('''          <div className="sub"><span className={styles.warn}>{fmtMoney(dueToday.amt)}</span> to collect</div>
        </div>''', '''          <div className="sub"><span className={styles.warn}>{fmtMoney(dueToday.amt)}</span> to collect</div>
          <span className="k-more">Show below ↓</span>
        </Link>''')

# Month chart
rep('''        <div className="panel-h"><h2>Collected by month</h2><span className="meta">Last 6 months, by payment date</span></div>
        <div className={`panel-b ${styles.strip}`}>
          {months.map((m) => {
            const v = byMonth.get(m)!;
            const current = m === today.slice(0, 7);
            return (
              <div key={m} className={`${styles.month} ${current ? styles.monthOn : ""}`}>
                <div className={styles.barTrack} aria-hidden="true"><i style={{ height: `${Math.max(4, Math.round((v / maxMonth) * 100))}%` }} /></div>
                <b className="num">{fmtMoney(v)}</b>
                <span>{monthName(Number(m.slice(5, 7)))} {m.slice(0, 4)}{current ? " · so far" : ""}</span>
              </div>
            );
          })}
        </div>''', '''        <div className="panel-h">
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
        </div>''')

# Payments panel anchor
rep('''        <div className="panel c8">
          <div className="panel-h">
            <h2>Payments</h2>''', '''        <div className="panel c8" id="payments" style={{ scrollMarginTop: 60 }}>
          <div className="panel-h">
            <h2>Payments</h2>''')

# Filters → custom dropdowns
start = s.index('          <form className="filters" action="/owner/fees" aria-label="Filter payments">')
end = s.index('          </form>', start) + len('          </form>')
s = s[:start] + '''          <FeeFilters month={month} pkg={pkgF} type={typeF} plans={pkgOptions}
            months={monthOptions.map((m) => ({ value: m, label: `${monthName(Number(m.slice(5)))} ${m.slice(0, 4)}` }))}
            base={Object.fromEntries(Object.entries({ tab: tab === "all" ? "" : tab, q }).filter(([, v]) => v)) as Record<string, string>} />''' + s[end:]
open(P, "w", encoding="utf8").write(s)
print("done")
