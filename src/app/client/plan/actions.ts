"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { getActing } from "@/lib/acting";
import { setWorkoutItemDone } from "@/app/member/_shared/core";

const Input = z.object({ itemId: z.number().int().positive(), done: z.boolean() });

/** Tick or untick an exercise in the client's own plan. */
export async function toggleExerciseAction(input: { itemId: number; done: boolean }): Promise<{ ok: boolean }> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false };
  const db = await getDb();
  const acting = await getActing(db, "client");
  const member = await db.query.members.findFirst({ where: eq(members.userId, acting.userId) });
  if (!member) return { ok: false };
  const ok = await setWorkoutItemDone(db, member.id, parsed.data.itemId, parsed.data.done);
  if (ok) {
    revalidatePath("/client/plan");
    revalidatePath("/client");
  }
  return { ok };
}
