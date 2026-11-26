"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { members, payments, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { fmtMoney } from "@/lib/dates";
import { markPaid } from "@/lib/fees";
import { queueMessage, sendNow } from "@/lib/notify";
import { getSession } from "@/lib/session";

/**
 * Pay the bill from the WhatsApp invoice link.
 * - online: marks the fee Paid → thank-you message with the receipt.
 * - desk:   cash at the front desk. Staff (owner, incl. the simulator) confirm → Paid (cash). A member only tells the gym.
 * - bank:   bank transfer. A member reports the transfer (gym is notified, fee stays open until staff confirm).
 *           Staff confirm → Paid (bank) → thank-you message.
 */
export async function payBill(paymentId: number, method: "online" | "desk" | "bank" = "online", reference = ""): Promise<{ ok: boolean; message: string }> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Please log in again." };
  const db = await getDb();
  const p = await db.query.payments.findFirst({ where: eq(payments.id, paymentId) });
  if (!p) return { ok: false, message: "This invoice no longer exists." };
  const m = await db.query.members.findFirst({ where: eq(members.id, p.memberId) });
  if (!m || (session.role !== "owner" && session.uid !== m.userId)) return { ok: false, message: "This invoice belongs to someone else." };
  if (p.status === "paid") return { ok: true, message: "Already paid. Thank you!" };
  const now = await getNow(db);
  const staff = session.role === "owner";

  if (method === "desk" && !staff) {
    await queueMessage(db, { recipientUserId: m.userId, type: "reply", direction: "in", scheduledFor: now, body: `I'll pay ${fmtMoney(p.amount)} at the front desk.`, meta: { paymentId: p.id } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Got it. Show this invoice at the front desk and staff will confirm your payment." };
  }

  if (method === "bank" && !staff) {
    const ref = reference.replace(/[^\w\s#-]/g, "").trim().slice(0, 40) || "-";
    await db.update(payments).set({ providerRef: `bank-claim:${ref}` }).where(eq(payments.id, p.id));
    const u = await db.query.users.findFirst({ where: eq(users.id, m.userId) });
    await queueMessage(db, { recipientUserId: m.userId, type: "reply", direction: "in", scheduledFor: now, body: `I've sent ${fmtMoney(p.amount)} by bank transfer${ref !== "-" ? ` (ref ${ref})` : ""}.`, meta: { paymentId: p.id } });
    await sendNow(db, { recipientUserId: m.userId, type: "bank_claim", scheduledFor: new Date(now.getTime() + 1000), body: `Thanks, ${u?.name.split(" ")[0] ?? "there"}! We've noted your bank transfer of ${fmtMoney(p.amount)}. We'll confirm as soon as it arrives, usually within 1 business day.`, meta: { paymentId: p.id } });
    const owner = await db.query.users.findFirst({ where: eq(users.role, "owner") });
    if (owner) await sendNow(db, { recipientUserId: owner.id, type: "bank_claim", scheduledFor: new Date(now.getTime() + 1000), body: `${u?.name ?? "A member"} says they sent ${fmtMoney(p.amount)} by bank transfer${ref !== "-" ? ` (ref ${ref})` : ""}. Check your bank, then mark it paid in Fees.`, meta: { paymentId: p.id } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Thanks! The gym has been told and will confirm your transfer." };
  }

  const r = await markPaid(db, p.id, {
    method: method === "desk" ? "cash" : method === "bank" ? "bank" : "online",
    byUserId: staff && method !== "online" ? session.uid : null,
    now,
    providerRef: method === "online" ? `DEMO-${Date.now().toString(36)}` : undefined,
  });
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: method === "desk" ? `Paid at the front desk · thank-you message with receipt ${r.invoiceNo} sent on WhatsApp.`
      : method === "bank" ? `Bank transfer confirmed · thank-you message with receipt ${r.invoiceNo} sent on WhatsApp.`
      : `Paid · thank you! Receipt ${r.invoiceNo} sent on WhatsApp.`,
  };
}
