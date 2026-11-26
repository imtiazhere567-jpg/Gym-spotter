"""One-off: every dashboard click opens a pop-up instead of navigating."""
P = "src/app/owner/page.tsx"
s = open(P, encoding="utf8").read()

def rep(a, b, count=1):
    global s
    if a not in s:
        print("NO MATCH:", a[:90])
    s = s.replace(a, b, count)

rep('import { KpiCard, MonthBar, QuickItem, QuickRow } from "./_lib/QuickView";',
    'import { KpiCard, ListLink, MonthBar, QuickBox, QuickItem, QuickRow } from "./_lib/QuickView";\nimport { inArray } from "drizzle-orm";\nimport { members } from "@/db/schema";')

# message recipients → member ids
rep('''  const lastRem = await lastFeeReminders(db, feeRows.map((r) => r.userId));''',
    '''  const lastRem = await lastFeeReminders(db, feeRows.map((r) => r.userId));
  const msgUserIds = [...new Set(messages.map((m) => m.recipientUserId))];
  const msgMembers = msgUserIds.length ? await db.select({ id: members.id, userId: members.userId }).from(members).where(inArray(members.userId, msgUserIds)) : [];
  const memberByUser = new Map(msgMembers.map((x) => [x.userId, x.id]));''')

# Sessions: header link + plain names
rep('<Link className="link" href="/owner/sessions">Schedule</Link>', '<ListLink list="sessions">Next 7 days</ListLink>')
rep('<b><Link href={`/owner/members/${x.memberId}`}>{x.memberName}</Link></b>', '<b>{x.memberName}</b>')

# Fee rows: plain names
rep('<div><b><Link className={s.personLink} href={`/owner/members/${r.memberId}`}>{r.name}</Link></b>', '<div><b>{r.name}</b>')

# New members
rep('<span className="sp" /><Link className="link" href="/owner/members">All members</Link></div>', '<span className="sp" /><ListLink list="new">View all</ListLink></div>')
rep('<div className={s.empty}><UserPlus size={22} /><b>No new members yet this month</b><Link className="link" href="/owner/members?add=1">Add a member</Link></div>',
    '<div className={s.empty}><UserPlus size={22} /><b>No new members yet this month</b><Link className="link" href="/owner/members?add=1">Add a member</Link></div>')
rep('''                {newMembers.map((m) => (
                  <li key={m.id}>
                    <div className="av">{initials(m.name)}</div>
                    <div><Link href={`/owner/members/${m.id}`}><b>{m.name}</b></Link>''', '''                {newMembers.map((m) => (
                  <QuickItem key={m.id} memberId={m.id}>
                    <div className="av">{initials(m.name)}</div>
                    <div><b>{m.name}</b>''')
rep('''                    <div className={s.right}><b>{fmtDay(m.joiningDate)}</b>joined</div>
                  </li>''', '''                    <div className={s.right}><b>{fmtDay(m.joiningDate)}</b>joined</div>
                  </QuickItem>''')

# Expiring
rep('<div className="panel-h"><h2>Packages expiring</h2><span className="meta">Next 7 days</span></div>',
    '<div className="panel-h"><h2>Packages expiring</h2><span className="meta">Next 7 days</span><span className="sp" /><ListLink list="expiring">View all</ListLink></div>')
rep('''                    <li key={r.p.id}>
                      <div className="av">{initials(r.name)}</div>
                      <div><Link href={`/owner/members/${r.memberId}`}><b>{r.name}</b></Link>''', '''                    <QuickItem key={r.p.id} memberId={r.memberId}>
                      <div className="av">{initials(r.name)}</div>
                      <div><b>{r.name}</b>''')
rep('''                      <div className={s.right}><b>{fmtDay(r.p.dueDate)}</b>in {d} day{d === 1 ? "" : "s"}</div>
                    </li>''', '''                      <div className={s.right}><b>{fmtDay(r.p.dueDate)}</b>in {d} day{d === 1 ? "" : "s"}</div>
                    </QuickItem>''')

# Messages
rep('<span className="sp" /><Link className="link" href="/owner/messages">Open log</Link></div>', '<span className="sp" /><ListLink list="messages">View all</ListLink></div>')
rep('                  <div key={m.id} className={s.msg}>', '                  <QuickBox key={m.id} memberId={memberByUser.get(m.recipientUserId)} list="messages" className={s.msg}>')
rep('''                      <p title={m.body}>{m.body}</p>
                    </div>
                  </div>''', '''                      <p title={m.body}>{m.body}</p>
                    </div>
                  </QuickBox>''')
open(P, "w", encoding="utf8").write(s)
print("done")
