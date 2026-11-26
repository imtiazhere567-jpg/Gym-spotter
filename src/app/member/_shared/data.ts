import "server-only";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import { invoices, members, packages, payments, trainers, users } from "@/db/schema";
import { getActing } from "@/lib/acting";
import { getNow } from "@/lib/clock";
import { addMonths, dayOf, diffDays, timeOf } from "@/lib/dates";
import { openPayment } from "@/lib/fees";

export type AppRole = "member" | "client";

/** Everything a member/client page needs about the person whose app is shown. */
export async function loadMe(role: AppRole) {
  const db = await getDb();
  const acting = await getActing(db, role);
  const member = await db.query.members.findFirst({ where: eq(members.userId, acting.userId) });
  if (!member) notFound();
  const user = await db.query.users.findFirst({ where: eq(users.id, member.userId) });
  const pkg = await db.query.packages.findFirst({ where: eq(packages.id, member.packageId) });
  const now = await getNow(db);
  const today = dayOf(now);
  let trainer: { id: number; userId: number; name: string; first: string; specialty: string; bio: string | null } | null = null;
  if (member.trainerId) {
    const t = await db.query.trainers.findFirst({ where: eq(trainers.id, member.trainerId) });
    const tu = t ? await db.query.users.findFirst({ where: eq(users.id, t.userId) }) : undefined;
    if (t && tu) trainer = { id: t.id, userId: tu.id, name: tu.name, first: tu.name.split(" ")[0], specialty: t.specialty, bio: t.bio };
  }
  const name = user?.name ?? acting.name;
  return { db, acting, member, name, first: name.split(" ")[0], pkg, trainer, now, today };
}

export type Me = Awaited<ReturnType<typeof loadMe>>;

/** "Good morning/afternoon/evening" from the demo clock (New York time). */
export function greeting(now: Date): string {
  const h = Number(timeOf(now).slice(0, 2));
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export type FeeState = {
  paymentId: number;
  amount: number;
  dueDate: string;
  daysLeft: number; // negative when overdue
  cycleDays: number;
  kind: "paid" | "soon" | "today" | "overdue";
  badge: string;
  badgeClass: string;
  payable: boolean; // due within 7 days or overdue
};

/** The member's current fee, as shown on Home and Fees. Status comes from the dates, so it's right even before the nightly refresh runs. */
export async function feeState(db: DB, memberId: number, months: number, today: string): Promise<FeeState | null> {
  const p = await openPayment(db, memberId);
  if (!p) return null;
  const daysLeft = diffDays(today, p.dueDate);
  const cycleDays = Math.max(1, diffDays(addMonths(p.dueDate, -months), p.dueDate));
  let kind: FeeState["kind"] = "paid";
  if (daysLeft < 0) kind = "overdue";
  else if (daysLeft === 0) kind = "today";
  else if (daysLeft <= 7) kind = "soon";
  const badge =
    kind === "overdue" ? `Overdue · ${-daysLeft} day${daysLeft === -1 ? "" : "s"}` :
    kind === "today" ? "Due today" :
    kind === "soon" ? `Due in ${daysLeft} day${daysLeft === 1 ? "" : "s"}` : "Paid";
  const badgeClass = kind === "overdue" ? "b-over" : kind === "paid" ? "b-paid" : "b-pend";
  return { paymentId: p.id, amount: p.amount, dueDate: p.dueDate, daysLeft, cycleDays, kind, badge, badgeClass, payable: kind !== "paid" };
}

/** Paid payments with their invoice, newest first. */
export async function paymentHistory(db: DB, memberId: number) {
  return db
    .select({
      id: payments.id, amount: payments.amount, periodStart: payments.periodStart, paidAt: payments.paidAt, method: payments.method,
      providerRef: payments.providerRef, invoiceId: invoices.id, invoiceNo: invoices.invoiceNo,
    })
    .from(payments)
    .leftJoin(invoices, eq(invoices.paymentId, payments.id))
    .where(and(eq(payments.memberId, memberId), eq(payments.status, "paid")))
    .orderBy(desc(payments.paidAt), desc(payments.id));
}

export const METHOD_LABEL: Record<string, string> = { cash: "Cash at front desk", card: "Card at front desk", online: "Online", bank: "Bank transfer" };

const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "December" from a 'YYYY-MM-DD' day. */
export function monthOfDay(day: string): string {
  return FULL_MONTHS[Number(day.slice(5, 7)) - 1];
}
