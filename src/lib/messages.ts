/* WhatsApp message templates (brand voice: short, friendly, clear action, name + amount + date, max one emoji).
   Shared by the seed, the scheduler, the simulator and manual "Send reminder" actions.
   Links: messages carry meta.link = { href, label, kind: "invoice" | "app" } and the simulator renders them as tappable cards. */
import { fmtDay, fmtMoney, fmtTime, DAY_NAMES } from "./dates";

const first = (name: string) => name.split(" ")[0];
const days = (d: number[]) => [...d].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => DAY_NAMES[x]).join("/");

export type MsgLink = { href: string; label: string; kind: "invoice" | "app" };

export const msg = {
  /** Simple member: registration. */
  welcome: (name: string, pkg: string, amount: number, due: string, paidToday = false) =>
    `Welcome to Spotter Fitness, ${first(name)}! 🎉 You're registered on the ${pkg} plan (${fmtMoney(amount)}) and your membership starts today. ` +
    (paidToday
      ? `Your first payment is done, and your next fee is due on ${fmtDay(due)}.`
      : `Your current period runs until ${fmtDay(due)}, when your fee is due.`) +
    ` We'll remind you 3 days before.`,
  /** Member with a personal trainer: registration + trainer + app. */
  welcomePt: (name: string, pkg: string, amount: number, due: string, trainer: string, d: number[], time: string) =>
    `Welcome to Spotter Fitness, ${first(name)}! 🎉 You're registered on the ${pkg} plan (${fmtMoney(amount)}) with personal training.\n\n` +
    `Your personal trainer: ${trainer}\nSessions: ${days(d)} at ${fmtTime(time)}\nFee due: ${fmtDay(due)}\n\n` +
    `Your diet plan, workout checklist and session reminders are all in the Spotter app. Tap below to open it.`,
  /** Trainer shared a diet plan (PT members). */
  dietPlan: (name: string, trainer: string, title: string, meals: { label: string; timeOfDay: string; description: string }[], note?: string | null) =>
    `Hi ${first(name)}, ${first(trainer)} has sent your diet plan: ${title}.\n\n` +
    meals.map((m) => `• ${fmtTime(m.timeOfDay)} ${m.label}: ${m.description}`).join("\n") +
    (note ? `\n\nAfter training: ${note}` : "") +
    `\n\nTick off each meal in your checklist in the Spotter app. We'll remind you at every meal time.`,
  fee3day: (name: string, pkg: string, amount: number, due: string, days = 3) =>
    `Hi ${first(name)}, your ${pkg} membership period ends in ${days === 1 ? "1 day (tomorrow)" : `${days} days`}, on ${fmtDay(due)}. Your fee of ${fmtMoney(amount)} is due that day. We'll send your invoice on the day.`,
  feeDue: (name: string, amount: number) =>
    `Hi ${first(name)}, your membership period ends today. Your invoice for ${fmtMoney(amount)} is ready. Tap below to pay online, or choose "Pay at desk" and pay at the front desk.`,
  feeOverdue: (name: string, amount: number, due: string) =>
    `Hi ${first(name)}, your fee of ${fmtMoney(amount)} was due on ${fmtDay(due)} and is still unpaid. Please pay using the invoice below so your membership stays active.`,
  /** Sent after payment, with the receipt attached. */
  thanks: (name: string, amount: number, pkg: string, nextDue: string, invoiceNo: string) =>
    `Thank you, ${first(name)}! ✅ Your fee of ${fmtMoney(amount)} for the ${pkg} plan is paid and your membership continues. Next fee due: ${fmtDay(nextDue)}. Your receipt ${invoiceNo} is attached.`,
  ownerSummary: (dueCount: number, dueAmt: number, overCount: number, overAmt: number, sessions: number) =>
    `Today: ${dueCount} fees due (${fmtMoney(dueAmt)}), ${overCount} overdue (${fmtMoney(overAmt)}), ${sessions} PT sessions.`,
  expiry: (name: string, pkg: string, due: string) =>
    `Hi ${first(name)}, your ${pkg} package ends on ${fmtDay(due)}. Renew at the desk or tap below to keep training without a break.`,
  pt1h: (time: string, trainer: string, lead = 60) =>
    `Session in ${lead % 60 === 0 ? `${lead / 60} hour${lead === 60 ? "" : "s"}` : lead > 60 ? `${Math.floor(lead / 60)} h ${lead % 60} min` : `${lead} minutes`}: ${fmtTime(time)} with ${first(trainer)}. See you on the floor!`,
  trainerSession: (time: string, member: string, focus?: string | null) =>
    `Next session at ${fmtTime(time)}: ${member}${focus ? ` · ${focus}` : ""}.`,
  trainerDay: (items: { time: string; member: string }[]) =>
    items.length
      ? `Good morning! Today: ${items.map((i) => `${fmtTime(i.time)} ${i.member}`).join(" · ")}.`
      : "Good morning! No PT sessions today.",
  dietPost: (name: string, note?: string | null) =>
    note ? `Great session today, ${first(name)}! ${note}` : `Great session today, ${first(name)}! Have your protein shake within 30 minutes.`,
  dietMeal: (label: string, description: string) => `${label} time: ${description}. Tick it off in your checklist.`,
};

/** Standard links. */
export const links = {
  bill: (paymentId: number, amount: number): MsgLink => ({ href: `/bill/${paymentId}`, label: `Invoice · ${fmtMoney(amount)} · View and pay`, kind: "invoice" }),
  app: (href: string, label = "Open in the Spotter app"): MsgLink => ({ href, label, kind: "app" }),
};
