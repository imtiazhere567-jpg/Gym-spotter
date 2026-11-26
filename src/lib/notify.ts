import "server-only";
import { and, eq, isNull, lte, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { notifications, users } from "@/db/schema";

/**
 * Messaging layer. Every message goes through queueMessage() and is stored in `notifications`.
 *
 * Dedupe keys (one message per key, ever). Use exactly these formats:
 *   fee_3day:{paymentId}            fee_due:{paymentId}           fee_overdue:{paymentId}:{day}
 *   invoice:{paymentId}             owner_summary:{day}           expiry:{paymentId}
 *   pt_1h:{sessionId}               trainer_session:{sessionId}   trainer_day:{trainerUserId}:{day}
 *   diet_post:{sessionId}           diet_meal:{mealId}:{day}      (test/reply messages: no key)
 *
 * MESSAGING_MODE=demo (default): "sending" just marks the row sent; the WhatsApp simulator shows it.
 * MESSAGING_MODE=live: plug real providers into deliver() (WhatsApp → SMS → email fallback).
 */

export type MessageInput = {
  recipientUserId: number;
  type: string;
  body: string;
  scheduledFor: Date;
  dedupeKey?: string | null;
  meta?: Record<string, unknown>;
  direction?: "out" | "in";
  channel?: "whatsapp" | "sms" | "email";
};

/** Insert a message. Returns the new row id, or null if the dedupe key already exists. */
export async function queueMessage(db: DB, m: MessageInput): Promise<number | null> {
  const rows = await db
    .insert(notifications)
    .values({
      recipientUserId: m.recipientUserId,
      type: m.type,
      body: m.body,
      scheduledFor: m.scheduledFor,
      dedupeKey: m.dedupeKey ?? null,
      meta: m.meta ?? null,
      direction: m.direction ?? "out",
      channel: m.channel ?? "whatsapp",
      status: m.direction === "in" ? "read" : "queued",
      sentAt: m.direction === "in" ? m.scheduledFor : null,
    })
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning({ id: notifications.id });
  return rows[0]?.id ?? null;
}

/** Queue a message and deliver it right away (used for invoices, test messages, manual reminders). */
export async function sendNow(db: DB, m: MessageInput): Promise<number | null> {
  const id = await queueMessage(db, m);
  if (id) await deliverDue(db, m.scheduledFor);
  return id;
}

/** Deliver every queued message whose time has come. Returns how many were sent. */
export async function deliverDue(db: DB, now: Date): Promise<number> {
  const due = await db
    .select({ id: notifications.id, phone: users.phone })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.recipientUserId))
    .where(and(eq(notifications.status, "queued"), lte(notifications.scheduledFor, now), isNull(notifications.sentAt)));

  for (const row of due) {
    // Demo delivery. No WhatsApp number → fall back to email.
    const channel = row.phone ? "whatsapp" : "email";
    await db
      .update(notifications)
      .set({ status: "delivered", sentAt: now, channel })
      .where(eq(notifications.id, row.id));
  }
  return due.length;
}

/** Number of messages waiting to be sent. */
export async function queuedCount(db: DB): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(notifications).where(eq(notifications.status, "queued"));
  return r?.n ?? 0;
}
