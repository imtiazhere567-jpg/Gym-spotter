"""One-off: add invoice/app links to scheduler messages and the thank-you message to markPaid."""
def edit(path, pairs):
    s = open(path, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", path, a[:70])
        s = s.replace(a, b)
    open(path, "w", encoding="utf8").write(s)

edit("src/lib/scheduler.ts", [
    ('import { msg } from "./messages";', 'import { links, msg } from "./messages";'),
    ('    const meta = { paymentId: p.id, cta: "pay" };\n',
     '    const meta = { paymentId: p.id, cta: "pay", link: links.bill(p.id, p.amount) };\n'),
    ('body: msg.fee3day(p.name, p.pkg, p.amount, p.due), meta });',
     'body: msg.fee3day(p.name, p.pkg, p.amount, p.due), meta: { paymentId: p.id } });'),
    ('body: msg.pt1h(time, s.trainerName), meta: { sessionId: s.id, trainer: s.trainerName, time, focus: s.focus } });',
     'body: msg.pt1h(time, s.trainerName), meta: { sessionId: s.id, trainer: s.trainerName, time, focus: s.focus, push: true, link: links.app("/member/schedule", "See your session in the app") } });'),
    ('body: msg.dietPost(s.memberName, noteByMember.get(s.memberId)), meta: { sessionId: s.id } });',
     'body: msg.dietPost(s.memberName, noteByMember.get(s.memberId)), meta: { sessionId: s.id, push: true, link: links.app("/member/diet", "Open your diet checklist") } });'),
    ('.select({ planId: dietPlans.id, memberId: dietPlans.memberId, note: dietPlans.postWorkoutNote, userId: members.userId })',
     '.select({ planId: dietPlans.id, memberId: dietPlans.memberId, note: dietPlans.postWorkoutNote, userId: members.userId, type: members.type })'),
    ('    const userByPlan = new Map(plans.map((p) => [p.planId, p.userId]));',
     '    const userByPlan = new Map(plans.map((p) => [p.planId, p.userId]));\n    const typeByPlan = new Map(plans.map((p) => [p.planId, p.type]));'),
    ('body: msg.dietMeal(m.label, m.description), meta: { mealId: m.id } });',
     'body: msg.dietMeal(m.label, m.description),\n          meta: { mealId: m.id, push: true, ...(typeByPlan.get(m.dietPlanId) === "offline" ? { link: links.app("/member/diet", "Open your diet checklist") } : {}) } });'),
])

edit("src/lib/fees.ts", [
    ('  const first = user?.name.split(" ")[0] ?? "there";\n', ''),
    ('    body: `Payment received ✅ ${fmtMoney(p.amount)} for ${pkg?.name ?? "your package"}. Next due date: ${fmtDay(nextDue)}. Your receipt ${invoiceNo} is attached. Thanks, ${first}!`,',
     '    body: msg.thanks(user?.name ?? "there", p.amount, pkg?.name ?? "your", nextDue, invoiceNo),'),
    ('import { sendNow } from "./notify";', 'import { sendNow } from "./notify";\nimport { msg } from "./messages";'),
])
print("done")
