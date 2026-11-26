"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { getActing } from "@/lib/acting";
import { getNow } from "@/lib/clock";
import { saveCheckIn } from "@/app/member/_shared/core";

const CheckIn = z.object({
  weight: z.coerce.number({ invalid_type_error: "Enter your weight in lb, for example 153.2." })
    .min(66, "That looks too low. Enter your weight in lb (66–550).")
    .max(550, "That looks too high. Enter your weight in lb (66–550)."),
  note: z.string().trim().max(500, "Keep the note under 500 characters.").optional(),
  photos: z.array(
    z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, "Photos must be JPEG images.").max(400_000, "That photo is too large."),
  ).max(2, "You can add up to 2 photos."),
});

export type CheckInResult = { ok: true; message: string } | { ok: false; error: string; field?: "weight" | "note" | "photos" };

export async function submitCheckInAction(input: { weight: string; note: string; photos: string[] }): Promise<CheckInResult> {
  const parsed = CheckIn.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue.message, field: issue.path[0] as "weight" | "note" | "photos" };
  }
  const db = await getDb();
  const acting = await getActing(db, "client");
  const member = await db.query.members.findFirst({ where: eq(members.userId, acting.userId) });
  if (!member) return { ok: false, error: "We couldn't find your account." };
  const weightKg = Math.round(parsed.data.weight * 10) / 10;
  const res = await saveCheckIn(db, member.id, { weightKg, note: parsed.data.note || null, photos: parsed.data.photos }, await getNow(db));
  revalidatePath("/client", "layout");
  return {
    ok: true,
    message: `${res.updated ? "Check-in updated" : "Check-in sent"} · ${weightKg.toFixed(1)} lb${res.notified ? ". Your coach has been told on WhatsApp." : "."}`,
  };
}
