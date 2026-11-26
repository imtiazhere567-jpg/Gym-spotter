"""One-off: custom reminder days/times + PT timings, and the reminder engine uses them."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), ".."))

def edit(p, pairs):
    s = open(p, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", p, a[:80])
        s = s.replace(a, b, 1)
    open(p, "w", encoding="utf8").write(s)

# ---------- settings types ----------
edit("src/lib/settings.ts", [
    ('export type Reminders = { threeDay: boolean; dueDay: boolean; overdue: boolean; overdueEvery: number; summaryTime: string; graceDays: number };',
     'export type Reminders = { beforeDays: number[]; dueDay: boolean; overdue: boolean; overdueEvery: number; sendTime: string; summaryTime: string; graceDays: number };'),
    ('export type PtSettings = { leadMinutes: number; dietFollowUp: boolean; mealReminders: boolean };',
     'export type PtSettings = { leadMinutes: number; trainerLeadMinutes: number; dietFollowUp: boolean; dietAfterMinutes: number; mealReminders: boolean };'),
    ('  reminders: { threeDay: true, dueDay: true, overdue: true, overdueEvery: 3, summaryTime: "09:00", graceDays: 0 },',
     '  reminders: { beforeDays: [3], dueDay: true, overdue: true, overdueEvery: 3, sendTime: "09:00", summaryTime: "09:00", graceDays: 0 },'),
    ('  pt: { leadMinutes: 60, dietFollowUp: true, mealReminders: true },',
     '  pt: { leadMinutes: 60, trainerLeadMinutes: 30, dietFollowUp: true, dietAfterMinutes: 30, mealReminders: true },'),
    ('''    return {
      threeDay: bool(o.threeDay, d.threeDay), dueDay: bool(o.dueDay, d.dueDay), overdue: bool(o.overdue, d.overdue),
      overdueEvery: oneOf(int(o.overdueEvery, d.overdueEvery, 1, 30), OVERDUE_EVERY, d.overdueEvery),
      summaryTime: hhmm(o.summaryTime, d.summaryTime), graceDays: int(o.graceDays, d.graceDays, 0, 14),
    };''', '''    // Days before the due date: 1–30, unique, biggest first, max 5. Old rows had a single "threeDay" switch.
    const rawDays = Array.isArray(o.beforeDays) ? o.beforeDays : typeof o.threeDay === "boolean" ? (o.threeDay ? [3] : []) : d.beforeDays;
    const beforeDays = [...new Set(rawDays.map((x) => int(x, 0, 0, 30)).filter((x) => x >= 1))].sort((a, b) => b - a).slice(0, 5);
    return {
      beforeDays, dueDay: bool(o.dueDay, d.dueDay), overdue: bool(o.overdue, d.overdue),
      overdueEvery: int(o.overdueEvery, d.overdueEvery, 1, 30), sendTime: hhmm(o.sendTime, d.sendTime),
      summaryTime: hhmm(o.summaryTime, d.summaryTime), graceDays: int(o.graceDays, d.graceDays, 0, 14),
    };'''),
    ('''    return {
      leadMinutes: oneOf(int(o.leadMinutes, d.leadMinutes, 1, 600), LEAD_MINUTES, d.leadMinutes),
      dietFollowUp: bool(o.dietFollowUp, d.dietFollowUp), mealReminders: bool(o.mealReminders, d.mealReminders),
    };''', '''    return {
      leadMinutes: int(o.leadMinutes, d.leadMinutes, 5, 720), trainerLeadMinutes: int(o.trainerLeadMinutes, d.trainerLeadMinutes, 5, 240),
      dietFollowUp: bool(o.dietFollowUp, d.dietFollowUp), dietAfterMinutes: int(o.dietAfterMinutes, d.dietAfterMinutes, 0, 240),
      mealReminders: bool(o.mealReminders, d.mealReminders),
    };'''),
])

# ---------- message templates ----------
edit("src/lib/messages.ts", [
    ('''  fee3day: (name: string, pkg: string, amount: number, due: string) =>
    `Hi ${first(name)}, your ${pkg} membership period ends in 3 days, on ${fmtDay(due)}. Your fee of ${fmtMoney(amount)} is due that day. We'll send your invoice on the day.`,''',
     '''  fee3day: (name: string, pkg: string, amount: number, due: string, days = 3) =>
    `Hi ${first(name)}, your ${pkg} membership period ends in ${days === 1 ? "1 day (tomorrow)" : `${days} days`}, on ${fmtDay(due)}. Your fee of ${fmtMoney(amount)} is due that day. We'll send your invoice on the day.`,'''),
    ('''  pt1h: (time: string, trainer: string) =>
    `Session in 1 hour: ${fmtTime(time)} with ${first(trainer)}. See you on the floor!`,''',
     '''  pt1h: (time: string, trainer: string, lead = 60) =>
    `Session in ${lead % 60 === 0 ? `${lead / 60} hour${lead === 60 ? "" : "s"}` : lead > 60 ? `${Math.floor(lead / 60)} h ${lead % 60} min` : `${lead} minutes`}: ${fmtTime(time)} with ${first(trainer)}. See you on the floor!`,'''),
])

# ---------- scheduler uses the settings ----------
edit("src/lib/scheduler.ts", [
    ('import { addDays, at, dayOf, diffDays, timeOf, weekday } from "./dates";', 'import { addDays, at, dayOf, diffDays, timeOf, weekday } from "./dates";\nimport { getSettings } from "./settings";'),
    ('''  const today = dayOf(now);
  await refreshFeeStatuses(db, today, true);''', '''  const today = dayOf(now);
  await refreshFeeStatuses(db, today, true);
  const { reminders: rem, pt: ptCfg } = await getSettings(db, ["reminders", "pt"]);'''),
    ('''    const pt1h = new Date(s.at.getTime() - 60 * MIN);''', '''    const pt1h = new Date(s.at.getTime() - ptCfg.leadMinutes * MIN);'''),
    ('''body: msg.pt1h(time, s.trainerName), meta:''', '''body: msg.pt1h(time, s.trainerName, ptCfg.leadMinutes), meta:'''),
    ('''    const tr = new Date(s.at.getTime() - 30 * MIN);''', '''    const tr = new Date(s.at.getTime() - ptCfg.trainerLeadMinutes * MIN);'''),
    ('''    const post = new Date(s.at.getTime() + (s.dur + 30) * MIN);
    if (s.status === "done" && inWin(post)) {''', '''    const post = new Date(s.at.getTime() + (s.dur + ptCfg.dietAfterMinutes) * MIN);
    if (ptCfg.dietFollowUp && s.status === "done" && inWin(post)) {'''),
    ('''  if (plans.length) {
    const meals''', '''  if (plans.length && ptCfg.mealReminders) {
    const meals'''),
    ('''    const three = at(addDays(p.due, -3), "09:00");
    if (inFeeWin(three)) {
      add({ recipientUserId: p.userId, type: "fee_3day", dedupeKey: `fee_3day:${p.id}`, scheduledFor: three,
        body: msg.fee3day(p.name, p.pkg, p.amount, p.due), meta: { paymentId: p.id } });
    }
    const dueAt = at(p.due, "09:00");
    if (inFeeWin(dueAt)) {''', '''    // Before the due date: one reminder per chosen day (3 days keeps its original key).
    for (const n of rem.beforeDays) {
      const when = at(addDays(p.due, -n), rem.sendTime);
      if (inFeeWin(when)) {
        add({ recipientUserId: p.userId, type: n === 3 ? "fee_3day" : "fee_before", dedupeKey: n === 3 ? `fee_3day:${p.id}` : `fee_${n}day:${p.id}`, scheduledFor: when,
          body: msg.fee3day(p.name, p.pkg, p.amount, p.due, n), meta: { paymentId: p.id, daysBefore: n } });
      }
    }
    const dueAt = at(p.due, rem.sendTime);
    if (rem.dueDay && inFeeWin(dueAt)) {'''),
    ('''      const late = diffDays(p.due, d);
      const when = at(d, "09:00");
      if (late > 0 && late % 3 === 0 && inFeeWin(when)) {''', '''      const late = diffDays(p.due, d) - rem.graceDays;
      const when = at(d, rem.sendTime);
      if (rem.overdue && late > 0 && late % rem.overdueEvery === 0 && inFeeWin(when)) {'''),
    ('''      const exp = at(addDays(p.due, -7), "09:00");''', '''      const exp = at(addDays(p.due, -7), rem.sendTime);'''),
    ('''  for (const d of winDays) {
    const when = at(d, "09:00");
    if (!inWin(when) || owners.length === 0) continue;''', '''  for (const d of winDays) {
    const when = at(d, rem.summaryTime);
    if (!inWin(when) || owners.length === 0) continue;'''),
])

# ---------- settings actions ----------
edit("src/app/owner/settings/actions.ts", [
    ('''  await saveSetting(db, "reminders", {
    threeDay: on(f, "threeDay"), dueDay: on(f, "dueDay"), overdue: on(f, "overdue"),
    overdueEvery: Number(f.get("overdueEvery")), summaryTime: txt(f, "summaryTime"), graceDays: Number(f.get("graceDays")),
  });''', '''  const beforeDays = txt(f, "beforeDays").split(",").map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 30);
  const overdueEvery = Number(f.get("overdueEvery"));
  if (!Number.isInteger(overdueEvery) || overdueEvery < 1 || overdueEvery > 30) return { error: "Overdue reminders: repeat every 1–30 days." };
  await saveSetting(db, "reminders", {
    beforeDays, dueDay: on(f, "dueDay"), overdue: on(f, "overdue"), overdueEvery, sendTime: txt(f, "sendTime"),
    summaryTime: txt(f, "summaryTime"), graceDays: Number(f.get("graceDays")),
  });'''),
    ('''  await saveSetting(db, "pt", { leadMinutes: Number(f.get("leadMinutes")), dietFollowUp: on(f, "dietFollowUp"), mealReminders: on(f, "mealReminders") });''',
     '''  const leadMinutes = Number(f.get("leadMinutes")), trainerLeadMinutes = Number(f.get("trainerLeadMinutes")), dietAfterMinutes = Number(f.get("dietAfterMinutes"));
  if (!(leadMinutes >= 5 && leadMinutes <= 720)) return { error: "Session reminder: between 5 minutes and 12 hours before." };
  if (!(trainerLeadMinutes >= 5 && trainerLeadMinutes <= 240)) return { error: "Trainer reminder: between 5 minutes and 4 hours before." };
  if (!(dietAfterMinutes >= 0 && dietAfterMinutes <= 240)) return { error: "Diet follow-up: 0–240 minutes after the session." };
  await saveSetting(db, "pt", { leadMinutes, trainerLeadMinutes, dietFollowUp: on(f, "dietFollowUp"), dietAfterMinutes, mealReminders: on(f, "mealReminders") });'''),
])
print("done")
