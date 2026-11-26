"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { getNow } from "@/lib/clock";
import { getTrainerCtx } from "../_lib/data";
import { reviewOp, type Result } from "../_lib/ops";

/** Save feedback on a check-in, mark it reviewed and send it to the client on WhatsApp. */
export async function reviewAction(fd: FormData): Promise<Result> {
  const db = await getDb();
  const { trainer, acting } = await getTrainerCtx(db);
  const r = await reviewOp(db, trainer.id, acting.name, Number(fd.get("entryId")), String(fd.get("feedback") ?? ""), await getNow(db));
  if (r.ok) revalidatePath("/", "layout");
  return r;
}
