"""One-off: fees page → more tabs (today/unpaid), month/plan/type filters, pagination, row pop-ups."""
P = "src/app/owner/fees/page.tsx"
s = open(P, encoding="utf8").read()

def rep(a, b):
    global s
    if a not in s:
        print("NO MATCH:", a[:80])
    s = s.replace(a, b)

rep('import { OpenRowActions, RemindAllButton, ResendButton } from "./FeeControls";',
    'import { OpenRowActions, RemindAllButton, ResendButton } from "./FeeControls";\nimport { QuickRow } from "../_lib/QuickView";\nimport Pager, { paginate } from "@/components/Pager";')
rep('''const TABS = [
  { key: "all", label: "All" },
  { key: "due", label: "Due" },''', '''const TABS = [
  { key: "all", label: "All" },
  { key: "unpaid", label: "Unpaid" },
  { key: "today", label: "Due today" },
  { key: "due", label: "Upcoming" },''')
rep('export default async function FeesPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; inv?: string }> }) {',
    'type SP = { tab?: string; q?: string; inv?: string; month?: string; pkg?: string; type?: string; page?: string };\n\nexport default async function FeesPage({ searchParams }: { searchParams: Promise<SP> }) {')
rep('  const q = (sp.q ?? "").trim().slice(0, 80);\n',
    '  const q = (sp.q ?? "").trim().slice(0, 80);\n  const month = /^\\d{4}-\\d{2}$/.test(sp.month ?? "") ? sp.month! : "";\n  const pkgF = sp.pkg ?? "";\n  const typeF = sp.type === "offline" || sp.type === "online" ? sp.type : "";\n')
rep('    .where(and(or(open, and(eq(payments.status, "paid"), gte(payments.paidAt, at(addDays(today, -60))))), search));',
    '    .where(and(or(open, and(eq(payments.status, "paid"), gte(payments.paidAt, at(month && `${month}-01` < addDays(today, -60) ? `${month}-01` : addDays(today, -60))))), search));')
rep('''  const inTab = (r: (typeof rows)[number], t: Tab) => t === "all" || (t === "due" ? r.status === "pending" : r.status === t);
  const counts = Object.fromEntries(TABS.map((t) => [t.key, rows.filter((r) => inTab(r, t.key)).length])) as Record<Tab, number>;
  const list = rows.filter((r) => inTab(r, tab));''', '''  const inTab = (r: (typeof rows)[number], t: Tab) =>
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
  const { page, rows: list } = paginate(fullList, sp.page, PAGE);
  const monthOptions = Array.from({ length: 6 }, (_, i) => addMonths(monthStart, -i).slice(0, 7));''')
rep('''    const merged = { tab: tab === "all" ? undefined : tab, q: q || undefined, ...over };''',
    '''    const merged = { tab: tab === "all" ? undefined : tab, q: q || undefined, month: month || undefined, pkg: pkgF || undefined, type: typeF || undefined, page: page > 1 ? String(page) : undefined, ...over };''')
rep('''  const baseQuery = new URLSearchParams(Object.entries({ tab: tab === "all" ? "" : tab, q }).filter(([, v]) => v)).toString();''',
    '''  const baseQuery = new URLSearchParams(Object.entries({ tab: tab === "all" ? "" : tab, q, month, pkg: pkgF, type: typeF }).filter(([, v]) => v)).toString();''')
rep('''<Link key={t.key} href={qs({ tab: t.key === "all" ? undefined : t.key, inv: undefined })}''',
    '''<Link key={t.key} href={qs({ tab: t.key === "all" ? undefined : t.key, inv: undefined, page: undefined })}''')
rep('''            <span className="meta">Open fees + paid in the last 60 days</span>''',
    '''            <span className="meta">{month ? `${monthName(Number(month.slice(5)))} ${month.slice(0, 4)}` : "Open fees + paid in the last 60 days"} · click a row for details</span>''')
rep('''          <div className="panel-b tablewrap">
            {q && <p className={styles.searchNote}>''', '''          <form className="filters" action="/owner/fees" aria-label="Filter payments">
            {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
            {q && <input type="hidden" name="q" value={q} />}
            <label className="sr-only" htmlFor="f-month">Month</label>
            <select className="select" id="f-month" name="month" defaultValue={month}>
              <option value="">Any month</option>
              {monthOptions.map((m) => <option key={m} value={m}>{monthName(Number(m.slice(5)))} {m.slice(0, 4)}</option>)}
            </select>
            <label className="sr-only" htmlFor="f-pkg">Plan</label>
            <select className="select" id="f-pkg" name="pkg" defaultValue={pkgF}>
              <option value="">All plans</option>
              {pkgOptions.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <label className="sr-only" htmlFor="f-type">Member type</label>
            <select className="select" id="f-type" name="type" defaultValue={typeF}>
              <option value="">All members</option>
              <option value="offline">Offline</option>
              <option value="online">Online</option>
            </select>
            <button type="submit" className="btn btn-s btn-sm">Apply</button>
            {(month || pkgF || typeF) && <Link className="link" href={qs({ month: undefined, pkg: undefined, type: undefined, page: undefined })}>Clear filters</Link>}
          </form>
          <div className="panel-b tablewrap">
            {q && <p className={styles.searchNote}>''')
rep('''                    <tr key={r.id} className={sel ? styles.sel : undefined}>''', '''                    <QuickRow key={r.id} memberId={r.memberId} className={sel ? styles.sel : undefined}>''')
rep('''                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>''', '''                      </td>
                    </QuickRow>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={PAGE} total={fullList.length} href={(n) => qs({ page: n > 1 ? String(n) : undefined })} label="payments" />
        </div>''')
open(P, "w", encoding="utf8").write(s)
print("done")
