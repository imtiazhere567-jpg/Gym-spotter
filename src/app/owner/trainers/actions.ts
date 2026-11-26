"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { trainers, users } from "@/db/schema";
import { requireRole } from "@/lib/session";

export type TrainerFormState = { ok?: boolean; message?: string; error?: string; nonce?: number };

export async function addTrainerAction(_: TrainerFormState, form: FormData): Promise<TrainerFormState> {
  await requireRole("owner");
  const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const phoneRaw = String(form.get("phone") ?? "").replace(/[\s-]/g, "");
  const specialty = String(form.get("specialty") ?? "").trim().slice(0, 60);
  const bio = String(form.get("bio") ?? "").trim().slice(0, 300) || null;

  if (name.length < 2) return { error: "Enter the trainer's full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email. The trainer logs in with it." };
  if (!specialty) return { error: "Add a specialty, for example Strength & PT." };
  let phone: string | null = null;
  if (phoneRaw) {
    const digits = phoneRaw.replace(/\D/g, "");
    const p = phoneRaw.startsWith("+") ? "+" + digits : digits.length === 11 && digits.startsWith("1") ? "+" + digits : "+1" + digits;
    if (!/^\+\d{10,14}$/.test(p)) return { error: "Enter the WhatsApp number like 718 555 0123 or +1 718 555 0123." };
    phone = p;
  }

  const db = await getDb();
  const taken = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (taken) return { error: "Someone already uses that email. Try another one." };

  const [u] = await db
    .insert(users)
    .values({ name, email, phone, role: "trainer", passwordHash: bcrypt.hashSync("demo1234", 8) })
    .returning();
  await db.insert(trainers).values({ userId: u.id, specialty, bio });

  revalidatePath("/owner/trainers");
  revalidatePath("/owner/sessions");
  return { ok: true, nonce: Date.now(), message: `${name} added. They can log in with ${email} and the password demo1234.` };
}
