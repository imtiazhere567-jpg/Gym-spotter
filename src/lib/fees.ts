import "server-only";
import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { invoices, members, packages, payments, users } from "@/db/schema";
import { addDays, addMonths } from "./dates";
import { sendNow } from "./notify";
import { msg } from "./messages";

/**
 * Fee rules (Module 1):
 * - Each member has one open payment row (pending/overdue) for their current period; next_due_date = its due date.
 * - pending → overdue once today is past the due date (refreshFeeStatuses).
 * - Marking Paid: sets paid, creates an invoice, sends it on WhatsApp, opens the next period and moves next_due_date.
 */

/* Statuses only change when the (demo) day changes, so the update runs once per day instead of on every page view. */
const refreshed = globalThis as unknown as { __spotterFeeDay?: string };
export async function refreshFeeStatuses(db: DB, today: string, force = false): Promise<void> {
  if (!force && refreshed.__spotterFeeDay === today) return;
  await db.update(payments).set({ status: "overdue" }).where(and(eq(payments.status, "pending"), lt(payments.dueDate, today)));
  // If the (demo) clock moved back, fees whose due date is no longer past become pending again.
  await db.update(payments).set({ status: "pending" }).where(and(eq(payments.status, "overdue"), gte(payments.dueDate, today)));
  refreshed.__spotterFeeDay = today;
}

export async function nextInvoiceNo(db: DB, year: number): Promise<string> {
  const prefix = `INV-${year}-`;
  const [r] = await db
    .select({ max: sql<string | null>`max(${invoices.invoiceNo})` })
    .from(invoices)
    .where(sql`${invoices.invoiceNo} like ${prefix + "%"}`);
  const n = r?.max ? Number(r.max.slice(prefix.length)) + 1 : 1;
  return prefix + String(n).padStart(4, "0");
}

export type PaidResult = { invoiceId: number; invoiceNo: string; nextDueDate: string };

/** Mark an open payment as Paid. Idempotent: an already-paid payment returns its existing invoice. */
export async function markPaid(
  db: DB,
  paymentId: number,
  opts: { method: "cash" | "card" | "online" | "bank"; byUserId?: number | null; now: Date; providerRef?: string; /** When the money was taken, if earlier than now (e.g. paid on joining day). */ paidAt?: Date },
): Promise<PaidResult> {
  const p = await db.query.payments.findFirst({ where: eq(payments.id, paymentId) });
  if (!p) throw new Error("Payment not found");
  const member = await db.query.members.findFirst({ where: eq(members.id, p.memberId) });
  if (!member) throw new Error("Member not found");

  if (p.status === "paid") {
    const inv = await db.query.invoices.findFirst({ where: eq(invoices.paymentId, p.id) });
    return { invoiceId: inv!.id, invoiceNo: inv!.invoiceNo, nextDueDate: member.nextDueDate };
  }

  const pkg = await db.query.packages.findFirst({ where: eq(packages.id, member.packageId) });
  const user = await db.query.users.findFirst({ where: eq(users.id, member.userId) });
  const months = pkg?.months ?? 1;

  await db
    .update(payments)
    .set({ status: "paid", paidAt: opts.paidAt ?? opts.now, method: opts.method, markedByUserId: opts.byUserId ?? null, providerRef: opts.providerRef ?? null })
    .where(eq(payments.id, p.id));

  const invoiceNo = await nextInvoiceNo(db, opts.now.getUTCFullYear());
  const [inv] = await db.insert(invoices).values({ paymentId: p.id, invoiceNo, issuedAt: opts.paidAt ?? opts.now }).returning();

  // Open the next period.
  const nextDue = addMonths(p.dueDate, months);
  await db.insert(payments).values({
    memberId: member.id,
    amount: member.feeAmount,
    periodStart: nextDue,
    periodEnd: addDays(addMonths(nextDue, months), -1),
    dueDate: nextDue,
    status: "pending",
  });
  await db.update(members).set({ nextDueDate: nextDue, status: "active" }).where(eq(members.id, member.id));

  await sendNow(db, {
    recipientUserId: member.userId,
    type: "invoice",
    dedupeKey: `invoice:${p.id}`,
    scheduledFor: opts.now,
    body: msg.thanks(user?.name ?? "there", p.amount, pkg?.name ?? "your", nextDue, invoiceNo),
    meta: { invoiceId: inv.id, invoiceNo, paymentId: p.id },
  });

  return { invoiceId: inv.id, invoiceNo, nextDueDate: nextDue };
}

/** The member's open (pending/overdue) payment, if any. */
export async function openPayment(db: DB, memberId: number) {
  return db.query.payments.findFirst({
    where: and(eq(payments.memberId, memberId), inArray(payments.status, ["pending", "overdue"])),
    orderBy: (t, { asc }) => [asc(t.dueDate)],
  });
}
