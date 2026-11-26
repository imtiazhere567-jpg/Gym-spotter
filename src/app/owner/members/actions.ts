"use server";
import bcrypt from "bcryptjs";
import { eq, like } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { gyms, members, packages, payments, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { getNow, getToday } from "@/lib/clock";
import { addDays, addMonths, at, timeOf, weekday, fmtMoney } from "@/lib/dates";
import { markPaid } from "@/lib/fees";
import { msg } from "@/lib/messages";
import { sendNow } from "@/lib/notify";
import { requireRole } from "@/lib/session";

export type AddMemberState = {
  ok: boolean;
  message?: string;
  errors?: Partial<Record<string, string>>;
  memberId?: number;
  nonce?: number;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const schema = z
  .object({
    name: z.string().trim().min(2, "Enter the member's full name.").max(80, "Keep the name under 80 characters."),
    phone: z
      .string()
      .transform((v) => v.replace(/\D/g, "").replace(/^0/, "").replace(/^1(?=\d{10}$)/, ""))
      .refine((v) => /^\d{10}$/.test(v), "Enter the 10-digit US number, e.g. 718 555 0123."),
    email: z.string().trim().toLowerCase().max(120).optional().refine((v) => !v || z.string().email().safeParse(v).success, "Enter a valid email, or leave it empty."),
    joiningDate: z.string().regex(DAY, "Pick a joining date."),
    type: z.enum(["offline", "online"], { message: "Choose offline or online." }),
    packageId: z.coerce.number().int().positive("Choose a package."),
    feeAmount: z.coerce.number({ message: "Enter the fee in dollars." }).int("Use whole dollars.").min(0, "Fee can't be negative.").max(1_000_000, "That fee looks too high."),
    coachId: z.coerce.number().int().optional(),
    pt: z.boolean(),
    trainerId: z.coerce.number().int().optional(),
    days: z.array(z.coerce.number().int().min(0).max(6)),
    time: z.string().optional(),
    focus: z.string().trim().max(60, "Keep the focus short.").optional(),
    payMethod: z.enum(["cash", "card", "bank"], { message: "Choose how the first fee was paid." }),
    payRef: z.string().trim().max(60, "Keep the reference under 60 characters.").optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.pt) return;
    if (!v.trainerId) ctx.addIssue({ code: "custom", path: ["trainerId"], message: "Choose a trainer for PT." });
    if (!v.days.length) ctx.addIssue({ code: "custom", path: ["days"], message: "Pick at least one training day." });
    if (!v.time || !/^\d{2}:\d{2}$/.test(v.time)) ctx.addIssue({ code: "custom", path: ["time"], message: "Pick a session time." });
  });

const PAY_LABEL = { cash: "cash", card: "card", bank: "bank transfer" } as const;

const slug = (name: string) => name.toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/ +/g, ".") || "member";

/** Create a member: user + member + first payment (paid on joining day → invoice + next period) + optional PT schedule. */
export async function createMember(_prev: AddMemberState, fd: FormData): Promise<AddMemberState> {
  const session = await requireRole("owner");
  const parsed = schema.safeParse({
    name: fd.get("name") ?? "",
    phone: fd.get("phone") ?? "",
    email: (fd.get("email") as string | null) || undefined,
    joiningDate: fd.get("joiningDate") ?? "",
    type: fd.get("type") ?? "",
    packageId: fd.get("packageId") ?? "",
    feeAmount: fd.get("feeAmount") ?? "",
    coachId: (fd.get("coachId") as string | null) || undefined,
    pt: fd.get("pt") === "on",
    trainerId: (fd.get("trainerId") as string | null) || undefined,
    days: fd.getAll("days").map(String),
    time: (fd.get("time") as string | null) || undefined,
    focus: (fd.get("focus") as string | null) || undefined,
    payMethod: fd.get("payMethod") ?? "",
    payRef: (fd.get("payRef") as string | null) || undefined,
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { ok: false, errors, message: "Please fix the highlighted fields.", nonce: Date.now() };
  }
  const v = parsed.data;
  const db = await getDb();

  const pkg = await db.query.packages.findFirst({ where: eq(packages.id, v.packageId) });
  if (!pkg) return { ok: false, errors: { packageId: "That package no longer exists." }, nonce: Date.now() };
  if (v.type === "online" && !pkg.isOnline) return { ok: false, errors: { packageId: "Online clients need an online package." }, nonce: Date.now() };
  const trainerId = v.pt ? v.trainerId : v.type === "online" ? v.coachId : undefined;
  if (trainerId && !(await db.query.trainers.findFirst({ where: eq(trainers.id, trainerId) }))) {
    return { ok: false, errors: { [v.pt ? "trainerId" : "coachId"]: "That trainer no longer exists." }, nonce: Date.now() };
  }
  const phone = `+1${v.phone}`;
  if (await db.query.users.findFirst({ where: eq(users.phone, phone) })) {
    return { ok: false, errors: { phone: "Another account already uses this number." }, nonce: Date.now() };
  }

  // Email: given, or first.last@spotter.demo (made unique with a number).
  let email = v.email;
  if (email) {
    if (await db.query.users.findFirst({ where: eq(users.email, email) })) return { ok: false, errors: { email: "That email is already in use." }, nonce: Date.now() };
  } else {
    const base = slug(v.name);
    const taken = new Set((await db.select({ e: users.email }).from(users).where(like(users.email, `${base}%@spotter.demo`))).map((r) => r.e));
    email = `${base}@spotter.demo`;
    for (let n = 2; taken.has(email); n++) email = `${base}${n}@spotter.demo`;
  }

  const gym = await db.query.gyms.findFirst();
  const gymId = gym?.id ?? (await db.insert(gyms).values({ name: "Spotter Fitness", address: "Atlantic Ave, Brooklyn, NY", timezone: "America/New_York", currency: "USD" }).returning())[0].id;
  const now = await getNow(db);
  const today = await getToday(db);

  const [u] = await db
    .insert(users)
    .values({ name: v.name, email, passwordHash: await bcrypt.hash("demo1234", 8), role: v.type === "online" ? "client" : "member", phone })
    .returning();

  const [m] = await db
    .insert(members)
    .values({
      userId: u.id,
      gymId,
      type: v.type,
      joiningDate: v.joiningDate,
      packageId: pkg.id,
      feeAmount: v.feeAmount,
      nextDueDate: v.joiningDate,
      status: "active",
      hasPt: v.pt,
      trainerId: trainerId ?? null,
      goal: v.focus && v.pt ? v.focus : null,
    })
    .returning();

  // Welcome message first, then the first period is paid on joining day (markPaid sends the receipt and opens the next period).
  await sendNow(db, {
    recipientUserId: u.id,
    type: "welcome",
    dedupeKey: `welcome:${m.id}`,
    scheduledFor: new Date(now.getTime() - 1000),
    body: msg.welcome(v.name, pkg.name, v.feeAmount, addMonths(v.joiningDate, pkg.months), true),
  });
  const [p] = await db
    .insert(payments)
    .values({
      memberId: m.id,
      amount: v.feeAmount,
      periodStart: v.joiningDate,
      periodEnd: addDays(addMonths(v.joiningDate, pkg.months), -1),
      dueDate: v.joiningDate,
      status: "pending",
    })
    .returning();
  // The first fee is taken on joining day (backdated if the joining date is in the past).
  const paidAt = v.joiningDate < today ? at(v.joiningDate, timeOf(now)) : undefined;
  const paid = await markPaid(db, p.id, { paidAt, method: v.payMethod, byUserId: session.uid, now, providerRef: v.payRef ? `${v.payMethod}:${v.payRef}` : undefined });

  if (v.pt && v.trainerId && v.time) {
    const [sch] = await db
      .insert(ptSchedules)
      .values({ memberId: m.id, trainerId: v.trainerId, days: [...new Set(v.days)].sort(), startTime: v.time, durationMin: 60, focus: v.focus ?? null })
      .returning();
    // Sessions for the next 14 days (the scheduler keeps this rolling; the unique index makes it safe).
    const start = v.joiningDate > today ? v.joiningDate : today;
    const rows: (typeof ptSessions.$inferInsert)[] = [];
    for (let d = start; d <= addDays(start, 13); d = addDays(d, 1)) {
      const when = at(d, v.time);
      if (v.days.includes(weekday(d)) && when > now) rows.push({ scheduleId: sch.id, scheduledAt: when, status: "scheduled", focus: v.focus ?? null });
    }
    if (rows.length) await db.insert(ptSessions).values(rows).onConflictDoNothing();
  }

  revalidatePath("/", "layout");
  return {
    ok: true,
    memberId: m.id,
    message: `${v.name} added · ${fmtMoney(v.feeAmount)} paid by ${PAY_LABEL[v.payMethod]} · receipt ${paid.invoiceNo} sent on WhatsApp`,
    nonce: Date.now(),
  };
}
