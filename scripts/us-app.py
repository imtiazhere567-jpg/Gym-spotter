"""One-off: switch the app code from Lahore/PKR to Brooklyn NY/USD. Prints any replacement that didn't match."""
import re

def edit(path, pairs, regex=False):
    s = open(path, encoding="utf8").read()
    for a, b in pairs:
        if regex:
            s2 = re.sub(a, b, s)
            if s2 == s:
                print("NO MATCH", path, a[:60])
            s = s2
        else:
            if a not in s:
                print("NO MATCH", path, a[:60])
            s = s.replace(a, b)
    open(path, "w", encoding="utf8").write(s)

A = "src/app/"

# ---------- dates & money ----------
edit("src/lib/dates.ts", [
    ("/* Date helpers. The gym runs on Asia/Karachi time (UTC+5, no daylight saving).",
     "/* Date helpers. The gym runs on New York time. For the demo we use Eastern Standard Time (UTC−5) all year."),
    ('export const TZ = "Asia/Karachi";\nconst OFFSET_MS = 5 * 60 * 60 * 1000;',
     'export const TZ = "America/New_York";\nconst OFFSET_MS = -5 * 60 * 60 * 1000;'),
    ('/** Default demo "now": Wednesday 25 Nov 2026, 09:00 Karachi. */\nexport const DEMO_START_ISO = "2026-11-25T09:00:00+05:00";',
     '/** Default demo "now": Wednesday Nov 25, 2026, 9:00 AM New York. */\nexport const DEMO_START_ISO = "2026-11-25T09:00:00-05:00";'),
    ("/** Calendar day in Karachi for a moment. */", "/** Calendar day in New York for a moment. */"),
    ('/** "HH:mm" in Karachi for a moment. */', '/** "HH:mm" in New York for a moment. */'),
    ('/** The moment for a Karachi calendar day + "HH:mm". */', '/** The moment for a New York calendar day + "HH:mm". */'),
    ("return new Date(`${day}T${hhmm}:00+05:00`);", "return new Date(`${day}T${hhmm}:00-05:00`);"),
    ('/** "1 Dec" */\nexport function fmtDay(day: string): string {\n  const { m, d } = parts(day);\n  return `${d} ${MONTHS[m - 1]}`;',
     '/** "Dec 1" */\nexport function fmtDay(day: string): string {\n  const { m, d } = parts(day);\n  return `${MONTHS[m - 1]} ${d}`;'),
    ('/** "1 Dec 2026" */\nexport function fmtDayLong(day: string): string {\n  const { y, m, d } = parts(day);\n  return `${d} ${MONTHS[m - 1]} ${y}`;',
     '/** "Dec 1, 2026" */\nexport function fmtDayLong(day: string): string {\n  const { y, m, d } = parts(day);\n  return `${MONTHS[m - 1]} ${d}, ${y}`;'),
    ('/** "Wed 25 Nov" */\nexport function fmtDayWeek(day: string): string {\n  return `${DAYS[weekday(day)]} ${fmtDay(day)}`;',
     '/** "Wed, Nov 25" */\nexport function fmtDayWeek(day: string): string {\n  return `${DAYS[weekday(day)]}, ${fmtDay(day)}`;'),
    ('/** "7:00 pm" from "19:00" */', '/** "7:00 PM" from "19:00" */'),
    ('const suffix = h >= 12 ? "pm" : "am";', 'const suffix = h >= 12 ? "PM" : "AM";'),
    ('/** "PKR 5,000" */\nexport function fmtMoney(n: number): string {\n  return "PKR " + Math.round(n).toLocaleString("en-US");',
     '/** "$60" */\nexport function fmtMoney(n: number): string {\n  return "$" + Math.round(n).toLocaleString("en-US");'),
    ('/** "Wed 25 Nov 2026 · 09:00" */\nexport function fmtClock(d: Date): string {\n  const day = dayOf(d);\n  return `${DAYS[weekday(day)]} ${fmtDayLong(day)} · ${timeOf(d)}`;',
     '/** "Wed, Nov 25, 2026 · 9:00 AM" */\nexport function fmtClock(d: Date): string {\n  const day = dayOf(d);\n  return `${DAYS[weekday(day)]}, ${fmtDayLong(day)} · ${fmtTime(timeOf(d))}`;'),
])

# ---------- demo users ----------
edit("src/lib/acting.ts", [
    ('trainer: "usman@spotter.demo",', 'trainer: "ryan@spotter.demo",'),
    ('member: "ali@spotter.demo",', 'member: "alex@spotter.demo",'),
    ('client: "hina@spotter.demo",', 'client: "emma@spotter.demo",'),
])
edit(A + "login/LoginForm.tsx", [
    ('{ role: "Trainer", name: "Usman Haider", email: "usman@spotter.demo",', '{ role: "Trainer", name: "Ryan Cooper", email: "ryan@spotter.demo",'),
    ('{ role: "Member", name: "Ali Raza", email: "ali@spotter.demo", note: "PT with Usman, Monthly package"',
     '{ role: "Member", name: "Alex Turner", email: "alex@spotter.demo", note: "PT with Ryan, Monthly package"'),
    ('{ role: "Online client", name: "Hina Shah", email: "hina@spotter.demo",', '{ role: "Online client", name: "Emma Wilson", email: "emma@spotter.demo",'),
])
edit(A + "login/page.tsx", [("Spotter Fitness · Gulberg, Lahore", "Spotter Fitness · Brooklyn, New York")])
edit(A + "api/dev-login/route.ts", [("?email=ali@spotter.demo", "?email=alex@spotter.demo")])
edit(A + "owner/simulator/page.tsx", [
    ('const GYM_ADDRESS = "Spotter Fitness, Gulberg III";', 'const GYM_ADDRESS = "Spotter Fitness, Atlantic Ave";'),
    ('const quick = ["ali@spotter.demo", "hina@spotter.demo", "usman@spotter.demo"];', 'const quick = ["alex@spotter.demo", "emma@spotter.demo", "ryan@spotter.demo"];'),
])

# ---------- location fallbacks ----------
edit(A + "owner/layout.tsx", [('{gym?.address ?? "Lahore"} · {gym?.currency ?? "PKR"}', '{gym?.address ?? "Brooklyn, NY"} · {gym?.currency ?? "USD"}')])
edit(A + "invoice/data.ts", [('gymAddress: gym?.address ?? "Lahore",', 'gymAddress: gym?.address ?? "Atlantic Ave, Brooklyn, NY",')])
edit(A + "member/page.tsx", [("Spotter Fitness, Gulberg ·", "Spotter Fitness, Brooklyn ·")])
edit(A + "member/_shared/Checkout.tsx", [
    ('{ id: "jazzcash", label: "JazzCash", Icon: Smartphone, field: "0300 1234567 · demo wallet" },',
     '{ id: "applepay", label: "Apple Pay", Icon: Smartphone, field: "Demo wallet · no real charge" },'),
    ('{ id: "easypaisa", label: "Easypaisa", Icon: Wallet, field: "0345 7654321 · demo wallet" },',
     '{ id: "googlepay", label: "Google Pay", Icon: Wallet, field: "Demo wallet · no real charge" },'),
    ('// "PKR 5,000"', '// "$60"'),
    ("Spotter Fitness, Gulberg</div>", "Spotter Fitness, Brooklyn</div>"),
])
edit(A + "member/_shared/data.ts", [("(Karachi time)", "(New York time)")])
edit(A + "owner/_lib/queries.ts", [("(Karachi)", "(New York)")])

# ---------- phones ----------
US_FMT = 'const m = PHONE.match(/^\\+1(\\d{3})(\\d{3})(\\d{4})$/);\n  return m ? `+1 (${m[1]}) ${m[2]}-${m[3]}` : PHONE;'
edit(A + "invoice/Receipt.tsx", [
    ('/** "+923001234567" → "+92 300 1234567" */', '/** "+17185550100" → "+1 (718) 555-0100" */'),
    (r"const m = p.match(/^\+92(\d{3})(\d+)$/);" + "\n  return m ? `+92 ${m[1]} ${m[2]}` : p;", US_FMT.replace("PHONE", "p")),
])
edit(A + "owner/_lib/ui.tsx", [
    ('/** "+92 300 1110000" from "+923001110000". */', '/** "+1 (718) 555-0100" from "+17185550100". */'),
    (r"const m = phone.match(/^\+92(\d{3})(\d{7})$/);" + "\n  return m ? `+92 ${m[1]} ${m[2]}` : phone;", US_FMT.replace("PHONE", "phone")),
])
for f in [A + "owner/members/actions.ts", A + "owner/members/[id]/actions.ts"]:
    edit(f, [
        ("/^3\\d{9}$/", "/^\\d{10}$/"),
        ("`+92${v.phone}`", "`+1${v.phone}`"),
        ('"Enter the fee in PKR."', '"Enter the fee in dollars."'),
        ('"Use whole rupees."', '"Use whole dollars."'),
    ])
edit(A + "owner/members/actions.ts", [
    ('"Enter 10 digits after +92, starting with 3 (e.g. 300 1234567)."', '"Enter the 10-digit US number, e.g. 718 555 0123."'),
    ('{ name: "Spotter Fitness", address: "Lahore" }', '{ name: "Spotter Fitness", address: "Atlantic Ave, Brooklyn, NY", timezone: "America/New_York", currency: "USD" }'),
])
edit(A + "owner/members/[id]/actions.ts", [('"Enter 10 digits after +92, starting with 3."', '"Enter the 10-digit US number, e.g. 718 555 0123."')])
edit(A + "owner/members/AddMemberDrawer.tsx", [("<span>+92</span>", "<span>+1</span>"), ("<span>Fee amount (PKR)</span>", "<span>Fee amount ($)</span>")])
edit(A + "owner/members/[id]/EditMemberDrawer.tsx", [
    ('props.phone.replace(/^\\+92/, "")', 'props.phone.replace(/^\\+1/, "")'),
    ("<span>+92</span>", "<span>+1</span>"), ("<span>Fee amount (PKR)</span>", "<span>Fee amount ($)</span>"),
])
edit(A + "owner/trainers/actions.ts", [
    ('const p = phoneRaw.startsWith("+") ? phoneRaw : phoneRaw.startsWith("0") ? "+92" + phoneRaw.slice(1) : "+92" + phoneRaw;',
     'const digits = phoneRaw.replace(/\\D/g, "");\n    const p = phoneRaw.startsWith("+") ? "+" + digits : digits.length === 11 && digits.startsWith("1") ? "+" + digits : "+1" + digits;'),
    ('"Enter the WhatsApp number like 0300 1234567 or +92 300 1234567."', '"Enter the WhatsApp number like 718 555 0123 or +1 718 555 0123."'),
])
edit(A + "owner/packages/actions.ts", [('"Enter the price in PKR."', '"Enter the price in dollars."'), ('"Use whole rupees."', '"Use whole dollars."')])
edit(A + "owner/packages/PackageForm.tsx", [("<span>Price (PKR)</span>", "<span>Price ($)</span>")])
edit(A + "owner/page.tsx", [("Last 6 months · PKR", "Last 6 months · USD")])

# ---------- weights: kg → lb ----------
edit(A + "client/progress/actions.ts", [
    ('"Enter your weight in kg, for example 69.2."', '"Enter your weight in lb, for example 153.2."'),
    ('.min(30, "That looks too low. Enter your weight in kg (30–250).")', '.min(66, "That looks too low. Enter your weight in lb (66–550).")'),
    ('.max(250, "That looks too high. Enter your weight in kg (30–250).")', '.max(550, "That looks too high. Enter your weight in lb (66–550).")'),
    ("${weightKg.toFixed(1)} kg", "${weightKg.toFixed(1)} lb"),
])
edit(A + "client/progress/CheckInForm.tsx", [('"Enter your weight in kg (30–250), for example 69.2."', '"Enter your weight in lb (66–550), for example 153.2."'), ("<span>kg</span>", "<span>lb</span>")])
for f in [A + "client/page.tsx", A + "client/progress/page.tsx", A + "member/_shared/core.ts", A + "owner/online/page.tsx",
          A + "owner/members/[id]/page.tsx", A + "trainer/clients/[memberId]/page.tsx", A + "trainer/reviews/page.tsx", A + "trainer/_lib/Sparkline.tsx"]:
    edit(f, [(r"(?<![A-Za-z.])kg(?![A-Za-z:])", "lb")], regex=True)
print("done")
