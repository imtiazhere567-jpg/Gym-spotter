"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { getActing } from "@/lib/acting";
import { getNow } from "@/lib/clock";
import { fmtDay } from "@/lib/dates";
import { payOpenFee } from "./core";

const PayInput = z.object({
  role: z.enum(["member", "client"]),
  method: z.enum(["card", "applepay", "googlepay"]),
});

export type PayResult = { ok: true; invoiceNo: string; nextDue: string } | { ok: false; error: string };

/** Demo checkout. Pays the open fee of the member whose app is shown (never a payment id from the browser). */
export async function payNowAction(input: { role: "member" | "client"; method: "card" | "applepay" | "googlepay" }): Promise<PayResult> {
  const parsed = PayInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a payment method." };
  const db = await getDb();
  const acting = await getActing(db, parsed.data.role);
  const member = await db.query.members.findFirst({ where: eq(members.userId, acting.userId) });
  if (!member) return { ok: false, error: "We couldn't find your membership." };
  const res = await payOpenFee(db, member.id, await getNow(db));
  if (!res) return { ok: false, error: "There's nothing to pay right now." };
  revalidatePath("/", "layout");
  return { ok: true, invoiceNo: res.invoiceNo, nextDue: fmtDay(res.nextDueDate) };
}
