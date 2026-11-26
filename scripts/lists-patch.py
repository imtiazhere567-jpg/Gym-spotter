"""One-off: more pop-up lists (new members, expiring packages, today's messages, PT sessions)."""
P = "src/app/owner/_lib/quick-actions.ts"
s = open(P, encoding="utf8").read()

def rep(a, b):
    global s
    if a not in s:
        print("NO MATCH:", a[:80])
    s = s.replace(a, b, 1)

rep('export type ListKind = "members" | "due" | "overdue" | "collected" | "pending";',
    'export type ListKind = "members" | "due" | "overdue" | "collected" | "pending" | "new" | "expiring" | "messages" | "sessions";')
rep('''  const { listMembers, dueTodayPayments, overduePayments, feeState } = await import("./queries");''',
    '''  const { listMembers, dueTodayPayments, overduePayments, feeState, newMembersThisMonth, openPaymentsDueBetween, recentMessages, MESSAGE_TYPE_LABEL, messageTypeBadge } = await import("./queries");
  const { getNow } = await import("@/lib/clock");''')
rep('''  } else {
    const list = await db.select({ memberId: members.id, name: users.name, amount: payments.amount, due: payments.dueDate, status: payments.status, pkg: packages.name })''',
    '''  } else if (kind === "new") {
    const list = await newMembersThisMonth(db, today);
    title = `New members · ${mName}`;
    summary = `${list.length} joined since ${fmtDay(monthStart)}`;
    fullHref = "/owner/members";
    rows = list.map((m) => ({ memberId: m.id, name: m.name, line: `${m.type === "online" ? "Online" : "Offline"} · ${m.packageName}${m.hasPt ? " + PT" : ""} · joined ${fmtDay(m.joiningDate)}`, badge: { label: "New", cls: "b-volt" }, amount: null }));
  } else if (kind === "expiring") {
    const list = await openPaymentsDueBetween(db, addDays(today, 1), addDays(today, 7));
    title = "Packages expiring";
    summary = `${list.length} due in the next 7 days · ${fmtMoney(list.reduce((x, r) => x + r.p.amount, 0))}`;
    fullHref = "/owner/fees?tab=due";
    rows = list.map((r) => { const d = diffDays(today, r.p.dueDate); return { memberId: r.memberId, name: r.name, line: `${r.packageName} · ends ${fmtDay(r.p.dueDate)}`, badge: { label: `In ${d} day${d === 1 ? "" : "s"}`, cls: "b-pend" }, amount: fmtMoney(r.p.amount) }; });
  } else if (kind === "messages") {
    const now = await getNow(db);
    const list = await recentMessages(db, { day: today, until: now, limit: 500 });
    const ids = [...new Set(list.map((m) => m.recipientUserId))];
    const mem = ids.length ? await db.select({ id: members.id, userId: members.userId }).from(members).where(inArray(members.userId, ids)) : [];
    const byUser = new Map(mem.map((x) => [x.userId, x.id]));
    title = "Messages sent today";
    summary = `${list.length} message${list.length === 1 ? "" : "s"} · WhatsApp first, then SMS or email`;
    fullHref = "/owner/messages";
    rows = list.map((m) => ({
      memberId: byUser.get(m.recipientUserId) ?? 0,
      name: m.recipientRole === "owner" ? "You (owner)" : m.recipientRole === "trainer" ? `${m.recipientName} (trainer)` : m.recipientName,
      line: `${fmtTime(timeOf(m.sentAt ?? m.scheduledFor))} · ${m.body}`,
      badge: m.status === "failed" ? { label: "Failed", cls: "b-over" } : { label: MESSAGE_TYPE_LABEL[m.type] ?? m.type, cls: messageTypeBadge(m.type) },
      amount: null,
    }));
  } else if (kind === "sessions") {
    const list = await db.select({ id: ptSessions.id, at: ptSessions.scheduledAt, status: ptSessions.status, focus: ptSessions.focus, memberId: members.id, name: users.name, trainerId: ptSchedules.trainerId })
      .from(ptSessions).innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId)).innerJoin(members, eq(members.id, ptSchedules.memberId)).innerJoin(users, eq(users.id, members.userId))
      .where(and(gte(ptSessions.scheduledAt, at(today)), lt(ptSessions.scheduledAt, at(addDays(today, 7))))).orderBy(ptSessions.scheduledAt);
    const tIds = [...new Set(list.map((x) => x.trainerId))];
    const tNames = tIds.length ? await db.select({ id: trainers.id, name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(inArray(trainers.id, tIds)) : [];
    const tBy = new Map(tNames.map((t) => [t.id, t.name.split(" ")[0]]));
    title = "PT sessions · next 7 days";
    summary = `${list.length} sessions from ${fmtDay(today)} to ${fmtDay(addDays(today, 6))}`;
    fullHref = "/owner/sessions";
    rows = list.map((x) => ({
      memberId: x.memberId, name: x.name, line: `${fmtDayWeek(dayOf(x.at))}, ${fmtTime(timeOf(x.at))} · with ${tBy.get(x.trainerId) ?? "trainer"}${x.focus ? ` · ${x.focus}` : ""}`,
      badge: x.status === "done" ? { label: "Done", cls: "b-paid" } : x.status === "missed" ? { label: "Missed", cls: "b-over" } : x.status === "cancelled" ? { label: "Cancelled", cls: "b-muted" } : { label: "Upcoming", cls: "b-muted" },
      amount: null,
    }));
  } else {
    const list = await db.select({ memberId: members.id, name: users.name, amount: payments.amount, due: payments.dueDate, status: payments.status, pkg: packages.name })''')
open(P, "w", encoding="utf8").write(s)
print("done")
