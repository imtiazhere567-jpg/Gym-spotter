"use server";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, type DB } from "@/db";
import { invoices, members, packages, payments, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { dayOf } from "@/lib/dates";
import { markPaid } from "@/lib/fees";
import { msg } from "@/lib/messages";
import { sendNow } from "@/lib/notify";
import { requireRole } from "@/lib/session";

export type ActionResult = { ok: boolean; message: string; invoiceId?: number };

const METHODS = ["cash", "card", "bank", "online"] as const;
type Method = (typeof METHODS)[number];

export async function markPaidAction(paymentId: number, method: string): Promise<ActionResult> {
  const session = await requireRole("owner");
  if (!METHODS.includes(method as Method)) return { ok: false, message: "Pick how they paid: cash, card, bank or online." };
  const db = await getDb();
  const p = await db.query.payments.findFirst({ where: eq(payments.id, paymentId) });
  if (!p) return { ok: false, message: "That payment no longer exists." };
  const wasPaid = p.status === "paid";
  const r = await markPaid(db, paymentId, { method: method as Method, byUserId: session.uid, now: await getNow(db) });
  const name = await memberName(db, p.memberId);
  revalidatePath("/", "layout");
  return {
    ok: true,
    invoiceId: r.invoiceId,
    message: wasPaid ? `${name} was already paid · ${r.invoiceNo}` : `${name} marked as Paid · invoice ${r.invoiceNo} sent on WhatsApp`,
  };
}

/** Fee reminder for one open payment, worded for where it stands (upcoming, due today, overdue). */
async function remindOne(db: DB, paymentId: number, now: Date): Promise<string | null> {
  const [row] = await db
    .select({ p: payments, userId: users.id, name: users.name, pkg: packages.name })
    .from(payments)
    .innerJoin(members, eq(members.id, payments.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(eq(payments.id, paymentId))
    .limit(1);
  if (!row || row.p.status === "paid") return null;
  const today = dayOf(now);
  const body =
    row.p.dueDate < today ? msg.feeOverdue(row.name, row.p.amount, row.p.dueDate)
    : row.p.dueDate === today ? msg.feeDue(row.name, row.p.amount)
    : msg.fee3day(row.name, row.pkg, row.p.amount, row.p.dueDate);
  // Manual reminders have no dedupe key: the owner can nudge again whenever they choose.
  await sendNow(db, {
    recipientUserId: row.userId,
    type: "fee_manual",
    body,
    scheduledFor: now,
    meta: { paymentId: row.p.id, cta: "pay", manual: true },
  });
  return row.name;
}

export async function remindAction(paymentId: number): Promise<ActionResult> {
  await requireRole("owner");
  const db = await getDb();
  const name = await remindOne(db, paymentId, await getNow(db));
  revalidatePath("/owner/fees");
  return name ? { ok: true, message: `Reminder sent to ${name} on WhatsApp` } : { ok: false, message: "This fee is already paid. No reminder needed." };
}

export async function remindAllOverdueAction(): Promise<ActionResult> {
  await requireRole("owner");
  const db = await getDb();
  const now = await getNow(db);
  const over = await db.select({ id: payments.id }).from(payments).where(eq(payments.status, "overdue"));
  for (const p of over) await remindOne(db, p.id, now);
  revalidatePath("/owner/fees");
  return { ok: true, message: over.length ? `${over.length} overdue reminder${over.length === 1 ? "" : "s"} sent on WhatsApp` : "No overdue fees. Nice work!" };
}

export async function resendInvoiceAction(invoiceId: number): Promise<ActionResult> {
  await requireRole("owner");
  const db = await getDb();
  const [row] = await db
    .select({ inv: invoices, p: payments, userId: users.id, name: users.name, pkg: packages.name })
    .from(invoices)
    .innerJoin(payments, eq(payments.id, invoices.paymentId))
    .innerJoin(members, eq(members.id, payments.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(and(eq(invoices.id, invoiceId), inArray(payments.status, ["paid"])))
    .limit(1);
  if (!row) return { ok: false, message: "Invoice not found." };
  const now = await getNow(db);
  await sendNow(db, {
    recipientUserId: row.userId,
    type: "invoice",
    body: `Here's your receipt ${row.inv.invoiceNo} for ${row.pkg} again. Thanks, ${row.name.split(" ")[0]}!`,
    scheduledFor: now,
    meta: { invoiceId: row.inv.id, invoiceNo: row.inv.invoiceNo, paymentId: row.p.id, resend: true },
  });
  revalidatePath("/owner/fees");
  return { ok: true, message: `${row.inv.invoiceNo} resent to ${row.name} on WhatsApp` };
}

async function memberName(db: DB, memberId: number): Promise<string> {
  const [r] = await db.select({ name: users.name }).from(members).innerJoin(users, eq(users.id, members.userId)).where(eq(members.id, memberId)).limit(1);
  return r?.name ?? "Member";
}
