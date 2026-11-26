"""One-off: give the seed's message history the same links / wording as the live engine."""
import re
P = "src/db/seed.ts"
s = open(P, encoding="utf8").read()
n0 = s

s = s.replace('import { msg } from "../lib/messages";', 'import { links, msg } from "../lib/messages";')
lines = s.split("\n")
out = []
for ln in lines:
    if 'type: "fee_3day"' in ln:
        ln = ln.replace('meta: { paymentId: mb.openPaymentId, cta: "pay" }', 'meta: { paymentId: mb.openPaymentId }')
    elif 'type: "fee_due"' in ln or ('type: "fee_overdue"' in ln and 'cta: "pay"' in ln):
        ln = ln.replace('meta: { paymentId: mb.openPaymentId, cta: "pay" }', 'meta: { paymentId: mb.openPaymentId, cta: "pay", link: links.bill(mb.openPaymentId, amount) }')
    elif 'type: "fee_overdue"' in ln and 'fallback:' in ln:
        ln = ln.replace('meta: { paymentId: mb.openPaymentId, fallback:', 'meta: { paymentId: mb.openPaymentId, link: links.bill(mb.openPaymentId, amount), fallback:')
    elif 'type: "pt_1h"' in ln and "sess.memberUserId" in ln:
        ln = ln.replace("meta: { sessionId: sess.id }", 'meta: { sessionId: sess.id, push: true, link: links.app("/member/schedule", "See your session in the app") }')
    elif 'type: "diet_post"' in ln and "sess.memberUserId" in ln:
        ln = ln.replace("meta: { sessionId: sess.id }", 'meta: { sessionId: sess.id, push: true, link: links.app("/member/diet", "Open your diet checklist") }')
    elif 'type: "pt_1h"' in ln and "aliMonId" in ln:
        ln = ln.replace("meta: { sessionId: aliMonId }", 'meta: { sessionId: aliMonId, push: true, link: links.app("/member/schedule", "See your session in the app") }')
    elif 'type: "diet_post"' in ln and "aliMonId" in ln:
        ln = ln.replace("meta: { sessionId: aliMonId }", 'meta: { sessionId: aliMonId, push: true, link: links.app("/member/diet", "Open your diet checklist") }')
    elif 'type: "diet_meal"' in ln:
        ln = ln.replace("meta: { mealId: m.id }", 'meta: { mealId: m.id, push: true, ...(name === "Alex Turner" ? { link: links.app("/member/diet", "Open your diet checklist") } : {}) }')
    out.append(ln)
s = "\n".join(out)
s = re.sub(r"body: `Payment received ✅ \$\{fmtMoney\(Number\(p\.amount\)\)\} for \$\{pkgName\(mb\.spec\)\}\. Next due date: \$\{fmtDay\(nextDue\)\}\. Your receipt \$\{inv\?\.no\} is attached\. Thanks, \$\{name\.split\(\" \"\)\[0\]\}!`,",
           'body: msg.thanks(name, Number(p.amount), pkgName(mb.spec), nextDue, inv?.no ?? ""),', s)
open(P, "w", encoding="utf8").write(s)
print("changed" if s != n0 else "NO CHANGE", "| links.bill:", s.count("links.bill"), "| links.app:", s.count("links.app"), "| thanks:", s.count("msg.thanks"))
