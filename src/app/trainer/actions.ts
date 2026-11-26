"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { getNow } from "@/lib/clock";
import { getTrainerCtx } from "./_lib/data";
import { markSessionOp, type Result } from "./_lib/ops";

/** Mark a PT session done or missed. "Done" also sends the post-workout diet follow-up on WhatsApp. */
export async function markSessionAction(fd: FormData): Promise<Result> {
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const status = fd.get("status") === "missed" ? "missed" : "done";
  const r = await markSessionOp(db, trainer.id, Number(fd.get("sessionId")), status, await getNow(db));
  revalidatePath("/", "layout");
  return r;
}
