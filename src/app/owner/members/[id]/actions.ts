"use server";
import { and, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { members, packages, payments, ptSchedules, trainers, users } from "@/db/schema";
import { requireRole } from "@/lib/session";

export type EditMemberState = { ok: boolean; message?: string; errors?: Partial<Record<string, string>>; nonce?: number };

const schema = z.object({
  memberId: z.coerce.number().int().positive(),
  packageId: z.coerce.number().int().positive("Choose a package."),
  feeAmount: z.coerce.number({ message: "Enter the fee in dollars." }).int("Use whole dollars.").min(0, "Fee can't be negative.").max(1_000_000, "That fee looks too high."),
  phone: z
    .string()
    .transform((v) => v.replace(/\D/g, "").replace(/^92(?=3\d{9}$)/, "").replace(/^0/, ""))
    .refine((v) => /^\d{10}$/.test(v), "Enter the 10-digit US number, e.g. 718 555 0123."),
  status: z.enum(["active", "frozen"], { message: "Choose active or frozen." }),
  trainerId: z.coerce.number().int().optional(),
});

/** Owner edits a member: package, fee, phone, status, trainer. The open payment follows the new fee. */
export async function updateMember(_prev: EditMemberState, fd: FormData): Promise<EditMemberState> {
  await requireRole("owner");
  const parsed = schema.safeParse({
    memberId: fd.get("memberId"),
    packageId: fd.get("packageId"),
    feeAmount: fd.get("feeAmount"),
    phone: fd.get("phone") ?? "",
    status: fd.get("status"),
    trainerId: (fd.get("trainerId") as string | null) || undefined,
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { ok: false, errors, message: "Please fix the highlighted fields.", nonce: Date.now() };
  }
  const v = parsed.data;
  const db = await getDb();
  const m = await db.query.members.findFirst({ where: eq(members.id, v.memberId) });
  if (!m) return { ok: false, message: "This member no longer exists.", nonce: Date.now() };
  const pkg = await db.query.packages.findFirst({ where: eq(packages.id, v.packageId) });
  if (!pkg) return { ok: false, errors: { packageId: "That package no longer exists." }, nonce: Date.now() };
  if (pkg.isOnline !== (m.type === "online")) {
    return { ok: false, errors: { packageId: m.type === "online" ? "Online clients need an online package." : "Pick an in-gym package." }, nonce: Date.now() };
  }
  if (v.trainerId && !(await db.query.trainers.findFirst({ where: eq(trainers.id, v.trainerId) }))) {
    return { ok: false, errors: { trainerId: "That trainer no longer exists." }, nonce: Date.now() };
  }
  const phone = `+1${v.phone}`;
  if (await db.query.users.findFirst({ where: and(eq(users.phone, phone), ne(users.id, m.userId)) })) {
    return { ok: false, errors: { phone: "Another account already uses this number." }, nonce: Date.now() };
  }

  await db.update(users).set({ phone }).where(eq(users.id, m.userId));
  await db
    .update(members)
    .set({ packageId: pkg.id, feeAmount: v.feeAmount, status: v.status, trainerId: v.trainerId ?? null })
    .where(eq(members.id, m.id));
  // The current open bill follows the new fee.
  await db
    .update(payments)
    .set({ amount: v.feeAmount })
    .where(and(eq(payments.memberId, m.id), inArray(payments.status, ["pending", "overdue"])));
  // A PT member's active schedule moves to the new trainer.
  if (m.hasPt && v.trainerId) {
    await db.update(ptSchedules).set({ trainerId: v.trainerId }).where(and(eq(ptSchedules.memberId, m.id), eq(ptSchedules.active, true)));
  }

  revalidatePath("/", "layout");
  return { ok: true, message: "Member details saved", nonce: Date.now() };
}
