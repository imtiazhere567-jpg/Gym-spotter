import "server-only";
import { asc, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { gyms, invoices, members, packages, payments, users } from "@/db/schema";
import { addDays, dayOf } from "@/lib/dates";

export type ReceiptData = {
  invoiceId: number;
  invoiceNo: string;
  issuedDay: string;
  gymName: string;
  gymAddress: string;
  logo: string;
  memberId: number;
  memberUserId: number;
  memberName: string;
  memberPhone: string | null;
  packageName: string;
  periodStart: string;
  periodEnd: string;
  amount: number;
  paidDay: string | null;
  method: "cash" | "card" | "online" | "bank" | null;
  nextDue: string;
};

/** Everything the receipt shows, for one invoice. Null if the invoice doesn't exist. */
export async function loadReceipt(db: DB, invoiceId: number): Promise<ReceiptData | null> {
  if (!Number.isInteger(invoiceId) || invoiceId <= 0) return null;
  const [row] = await db
    .select({
      invoiceId: invoices.id,
      invoiceNo: invoices.invoiceNo,
      issuedAt: invoices.issuedAt,
      memberId: members.id,
      memberUserId: users.id,
      memberName: users.name,
      memberPhone: users.phone,
      packageName: packages.name,
      periodStart: payments.periodStart,
      periodEnd: payments.periodEnd,
      amount: payments.amount,
      paidAt: payments.paidAt,
      method: payments.method,
    })
    .from(invoices)
    .innerJoin(payments, eq(payments.id, invoices.paymentId))
    .innerJoin(members, eq(members.id, payments.memberId))
    .innerJoin(users, eq(users.id, members.userId))
    .innerJoin(packages, eq(packages.id, members.packageId))
    .where(eq(invoices.id, invoiceId))
    .limit(1);
  if (!row) return null;
  const gym = await db.query.gyms.findFirst({ orderBy: [asc(gyms.id)] });
  return {
    invoiceId: row.invoiceId,
    invoiceNo: row.invoiceNo,
    issuedDay: dayOf(row.issuedAt),
    gymName: gym?.name ?? "Spotter Fitness",
    gymAddress: gym?.address ?? "Atlantic Ave, Brooklyn, NY",
    logo: await (await import("@/lib/settings")).getLogo(db),
    memberId: row.memberId,
    memberUserId: row.memberUserId,
    memberName: row.memberName,
    memberPhone: row.memberPhone,
    packageName: row.packageName,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    amount: row.amount,
    paidDay: row.paidAt ? dayOf(row.paidAt) : null,
    method: row.method,
    nextDue: addDays(row.periodEnd, 1),
  };
}
