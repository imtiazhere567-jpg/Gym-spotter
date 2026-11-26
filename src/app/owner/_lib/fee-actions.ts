"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, type DB } from "@/db";
import { members, packages, payments, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { dayOf } from "@/lib/dates";
import { markPaid } from "@/lib/fees";
import { msg } from "@/lib/messages";
import { sendNow } from "@/lib/notify";
import { requireRole } from "@/lib/session";

/* Owner fee actions shared by the dashboard, member detail (and any other owner page).
   All return { ok, message } so a client button can show it in a toast. */

export type ActionResult = { ok: boolean; message: string; invoiceId?: number };

/** Mark an open payment as Paid (cash, by the owner). Sends the invoice on WhatsApp and opens the next period. */
export async function markPaidAction(paymentId: number): Promise<ActionResult> {
  const session = await requireRole("owner");
  const db = await getDb();
  const p = await db.query.payments.findFirst({ where: eq(payments.id, paymentId) });
  if (!p) return { ok: false, message: "That payment no longer exists." };
  const name = await memberName(db, p.memberId);
  if (p.status === "paid") return { ok: false, message: `${name} has already paid this one.` };
  const r = await markPaid(db, paymentId, { method: "cash", byUserId: session.uid, now: await getNow(db) });
  revalidatePath("/", "layout");
  return { ok: true, message: `${name} marked as Paid · invoice ${r.invoiceNo} sent on WhatsApp`, invoiceId: r.invoiceId };
}

/** Send a fee reminder right now for one open payment (template picked by how late it is). */
export async function remindAction(paymentId: number): Promise<ActionResult> {
  await requireRole("owner");
  const db = await getDb();
  const sent = await sendFeeReminder(db, paymentId);
  if (!sent) return { ok: false, message: "Nothing to remind: this fee is already paid." };
  revalidatePath("/", "layout");
  return { ok: true, message: `Reminder sent to ${sent.name}${sent.channel === "whatsapp" ? " on WhatsApp" : ` by ${sent.channel}`}` };
}

/** Send reminders for several open payments at once. */
export async function remindAllAction(paymentIds: number[]): Promise<ActionResult> {
  await requireRole("owner");
  const db = await getDb();
  let n = 0;
  for (const id of paymentIds) if (await sendFeeReminder(db, id)) n++;
  revalidatePath("/", "layout");
  return n
    ? { ok: true, message: `${n} reminder${n === 1 ? "" : "s"} sent on WhatsApp` }
    : { ok: false, message: "No open fees to remind." };
}

async function memberName(db: DB, memberId: number) {
  const [r] = await db.select({ name: users.name }).from(members).innerJoin(users, eq(users.id, members.userId)).where(eq(members.id, memberId));
  return r?.name ?? "Member";
}

async function sendFeeReminder(db: DB, paymentId: number) {
  const [row] = await db
    .select({ p: payments, userId: members.userId, name: users.name, phone: users.phone, pkg: packages.name })
    .from(payments)
    .innerJoin(members, eq(members.id, payments.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(eq(payments.id, paymentId));
  if (!row || row.p.status === "paid") return null;
  const now = await getNow(db);
  const today = dayOf(now);
  const p = row.p;
  const body =
    p.dueDate < today ? msg.feeOverdue(row.name, p.amount, p.dueDate)
    : p.dueDate === today ? msg.feeDue(row.name, p.amount)
    : msg.fee3day(row.name, row.pkg, p.amount, p.dueDate);
  await sendNow(db, {
    recipientUserId: row.userId,
    type: "fee_manual",
    body,
    scheduledFor: now,
    meta: { paymentId: p.id, cta: "pay", manual: true },
  });
  return { name: row.name, channel: row.phone ? "whatsapp" : "email" };
}
