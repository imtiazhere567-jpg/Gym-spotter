"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { packages } from "@/db/schema";
import { requireRole } from "@/lib/session";

export type PackageState = { ok: boolean; message?: string; errors?: Partial<Record<string, string>>; nonce?: number };

const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 } as const;

const schema = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2, "Give the package a name.").max(40, "Keep the name under 40 characters."),
  duration: z.enum(["monthly", "quarterly", "yearly"], { message: "Choose a duration." }),
  price: z.coerce.number({ message: "Enter the price in dollars." }).int("Use whole dollars.").min(0, "Price can't be negative.").max(1_000_000, "That price looks too high."),
  isOnline: z.boolean(),
});

/** Create or update a package. Existing members keep their own fee amount. */
export async function savePackage(_prev: PackageState, fd: FormData): Promise<PackageState> {
  await requireRole("owner");
  const parsed = schema.safeParse({
    id: (fd.get("id") as string | null) || undefined,
    name: fd.get("name") ?? "",
    duration: fd.get("duration") ?? "",
    price: fd.get("price") ?? "",
    isOnline: fd.get("isOnline") === "on",
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { ok: false, errors, nonce: Date.now() };
  }
  const v = parsed.data;
  const db = await getDb();
  const values = { name: v.name, duration: v.duration, months: MONTHS[v.duration], price: v.price, isOnline: v.isOnline };
  if (v.id) {
    const existing = await db.query.packages.findFirst({ where: eq(packages.id, v.id) });
    if (!existing) return { ok: false, message: "That package no longer exists.", nonce: Date.now() };
    await db.update(packages).set(values).where(eq(packages.id, v.id));
  } else {
    await db.insert(packages).values(values);
  }
  revalidatePath("/owner", "layout");
  return { ok: true, message: v.id ? `${v.name} updated` : `${v.name} added`, nonce: Date.now() };
}
