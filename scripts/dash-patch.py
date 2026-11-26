"""One-off: make the owner dashboard interactive (clickable KPIs, chart bars, sessions; filtered + paginated fee table with row pop-ups)."""
P = "src/app/owner/page.tsx"
s = open(P, encoding="utf8").read()

def rep(a, b):
    global s
    if a not in s:
        print("NO MATCH:", a[:80])
    s = s.replace(a, b)

rep('import { MarkPaidButton, RemindAllButton, RemindButton } from "./_lib/FeeButtons";',
    'import { MarkPaidButton, RemindAllButton, RemindButton } from "./_lib/FeeButtons";\nimport { MonthBar, QuickItem, QuickRow } from "./_lib/QuickView";\nimport Pager, { paginate } from "@/components/Pager";')

rep('export default async function OwnerDashboard({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {\n  await requireRole("owner");\n  const { tab: tabParam } = await searchParams;',
    'type SP = { tab?: string; fq?: string; fpkg?: string; fsort?: string; fp?: string };\n\nexport default async function OwnerDashboard({ searchParams }: { searchParams: Promise<SP> }) {\n  await requireRole("owner");\n  const sp = await searchParams;\n  const tabParam = sp.tab;')

rep('  const feeRows = tab === "due" ? dueToday : overdue;\n  const lastRem = await lastFeeReminders(db, feeRows.map((r) => r.userId));',
    '''  const allFeeRows = tab === "due" ? dueToday : overdue;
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
  const lastRem = await lastFeeReminders(db, feeRows.map((r) => r.userId));''')

# KPI cards → links
rep('        <div className="kpi">\n          <div className="k-top">Total members',
    '        <Link href="/owner/members" className="kpi" aria-label={`Total members: ${kpi.total}. Open the members list`}>\n          <div className="k-top">Total members')
rep('          <div className="sub">{kpi.offline} offline · {kpi.online} online · {kpi.pt} on PT</div>\n        </div>',
    '          <div className="sub">{kpi.offline} offline · {kpi.online} online · {kpi.pt} on PT</div>\n          <span className="k-more">View all members →</span>\n        </Link>')
rep('        <div className="kpi">\n          <div className="k-top">Fees due today',
    '        <Link href="/owner/fees?tab=today" className="kpi" aria-label="Fees due today. Open the list">\n          <div className="k-top">Fees due today')
rep('''            {kpi.dueTodayCount ? <><span className={s.warn}>{fmtMoney(kpi.dueTodayAmount)}</span> to collect</> : "Nothing due today"}
          </div>
        </div>''', '''            {kpi.dueTodayCount ? <><span className={s.warn}>{fmtMoney(kpi.dueTodayAmount)}</span> to collect</> : "Nothing due today"}
          </div>
          <span className="k-more">View list →</span>
        </Link>''')
rep('        <div className="kpi">\n          <div className="k-top">Overdue',
    '        <Link href="/owner/fees?tab=overdue" className="kpi" aria-label="Overdue fees. Open the list">\n          <div className="k-top">Overdue')
rep('''            {kpi.overdueCount ? <><span className={s.bad}>{fmtMoney(kpi.overdueAmount)}</span> outstanding</> : "Everyone is up to date"}
          </div>
        </div>''', '''            {kpi.overdueCount ? <><span className={s.bad}>{fmtMoney(kpi.overdueAmount)}</span> outstanding</> : "Everyone is up to date"}
          </div>
          <span className="k-more">View list →</span>
        </Link>''')
rep('        <div className="kpi hero">\n          <div className="k-top">Collected',
    '        <Link href={`/owner/fees?tab=paid&month=${today.slice(0, 7)}`} className="kpi hero" aria-label="Collected this month. Open the payments">\n          <div className="k-top">Collected')
rep('''            {change === null ? `Nothing collected in ${lastMonth}` : (''', '''            {change === null ? `No payments in ${lastMonth} to compare` : (''')
rep('''              <><span className={change >= 0 ? s.upHero : s.downHero}>{change >= 0 ? "+" : ""}{change}%</span> vs {lastMonth} ({kpi.collectedLastMonth.toLocaleString("en-US")})</>
            )}
          </div>
        </div>''', '''              <><span className={change >= 0 ? s.upHero : s.downHero}>{change >= 0 ? "+" : ""}{change}%</span> vs {lastMonth} ({kpi.collectedLastMonth.toLocaleString("en-US")})</>
            )}
          </div>
          <span className="k-more">View payments →</span>
        </Link>''')
rep('        <div className="kpi">\n          <div className="k-top">Pending',
    '        <Link href="/owner/fees?tab=unpaid" className="kpi" aria-label="Pending this month. Open the list">\n          <div className="k-top">Pending')
rep('          <div className="sub">Due + overdue + due by month end</div>\n        </div>',
    '          <div className="sub">Due + overdue + due by month end</div>\n          <span className="k-more">View list →</span>\n        </Link>')

# Chart bars
rep('''                  <g key={m.key}>
                    {m.total > 0''', '''                  <MonthBar key={m.key} ym={m.key} label={`${MONTH_FULL[Number(m.key.slice(5)) - 1]} ${m.key.slice(0, 4)}`}>
                    <rect x={x - 8} y={20} width="72" height="210" fill="transparent" />
                    {m.total > 0''')
rep('''                    <text x={x + 28} y="220" textAnchor="middle">{monthName(Number(m.key.slice(5)))}</text>
                  </g>''', '''                    <text x={x + 28} y="220" textAnchor="middle">{monthName(Number(m.key.slice(5)))}</text>
                  </MonthBar>''')
rep('<h2>Fees collected</h2><span className="meta">Last 6 months · USD</span>', '<h2>Fees collected</h2><span className="meta">Last 6 months · USD · click a bar for details</span>')

# Sessions
rep('                    <li key={x.id} className={x.status === "done" ? s.done : isNext ? s.next : undefined}>',
    '                    <QuickItem key={x.id} memberId={x.memberId} sessionId={x.id} className={x.status === "done" ? s.done : isNext ? s.next : undefined}>')
rep('''                      {badge}
                    </li>''', '''                      {badge}
                    </QuickItem>''')

# Fee table: tabs reset page, filters, rows, pager
rep('<Link href="/owner?tab=overdue" scroll={false}', '<Link href={feeHref({ tab: undefined, fp: undefined })} scroll={false}')
rep('<Link href="/owner?tab=due" scroll={false}', '<Link href={feeHref({ tab: "due", fp: undefined })} scroll={false}')
rep('<RemindAllButton paymentIds={feeRows.map((r) => r.p.id)} />', '''<RemindAllButton paymentIds={filtered.map((r) => r.p.id)} />
        </div>
        <form className="filters" action="/owner" role="search" aria-label="Filter fees">
          {tab === "due" && <input type="hidden" name="tab" value="due" />}
          <label className="sr-only" htmlFor="fq">Search member</label>
          <input className="input" id="fq" name="fq" type="search" placeholder="Search member…" defaultValue={sp.fq ?? ""} />
          <label className="sr-only" htmlFor="fpkg">Plan</label>
          <select className="select" id="fpkg" name="fpkg" defaultValue={fpkg}>
            <option value="">All plans</option>
            {pkgOptions.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <label className="sr-only" htmlFor="fsort">Sort</label>
          <select className="select" id="fsort" name="fsort" defaultValue={fsort}>
            <option value="due">Sort: oldest due first</option>
            <option value="amount">Sort: highest amount</option>
            <option value="name">Sort: name A–Z</option>
          </select>
          <button type="submit" className="btn btn-s btn-sm">Apply</button>
          {(sp.fq || sp.fpkg || sp.fsort) && <Link className="link" href={feeHref({ fq: undefined, fpkg: undefined, fsort: undefined })}>Clear filters</Link>}
          <span className="muted" style={{ fontSize: 12, marginLeft: "auto" }}>Click a row for member details</span>
        </form>
        <div style={{ display: "none" }}>''')
rep('''          {feeRows.length === 0 ? (
            <div className={s.empty}>
              <PartyPopper size={22} />
              <b>{tab === "due" ? "No fees due today" : "No overdue fees"}</b>
              {tab === "due" ? "Nobody's fee falls due today." : "Everyone has paid on time. Nice."}
            </div>''', '''          {feeRows.length === 0 ? (
            <div className={s.empty}>
              <PartyPopper size={22} />
              <b>{allFeeRows.length ? "No fees match these filters" : tab === "due" ? "No fees due today" : "No overdue fees"}</b>
              {allFeeRows.length ? "Try another name or plan." : tab === "due" ? "Nobody's fee falls due today." : "Everyone has paid on time. Nice."}
            </div>''')
rep('                    <tr key={r.p.id}>', '                    <QuickRow key={r.p.id} memberId={r.memberId}>')
rep('''                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>''', '''                      </td>
                    </QuickRow>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {filtered.length > 0 && <Pager page={fpage} pageSize={FEE_PAGE} total={filtered.length} href={(n) => feeHref({ fp: n > 1 ? String(n) : undefined })} label="fees" />}
      </section>''')
open(P, "w", encoding="utf8").write(s)
print("done")
