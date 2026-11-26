"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { getNow } from "@/lib/clock";
import { getTrainerCtx } from "../_lib/data";
import { copyLastWeekOp, saveDayOp, setVideosOp, type ExerciseInput, type Result } from "../_lib/ops";

const intOrNull = (v: FormDataEntryValue | undefined) => {
  const t = String(v ?? "").trim();
  const n = Number(t);
  return t !== "" && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

/** Save one day of the weekly plan (title + exercises). */
export async function saveDayAction(fd: FormData): Promise<Result> {
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const ids = fd.getAll("ex_id"), names = fd.getAll("ex_name"), sets = fd.getAll("ex_sets"), reps = fd.getAll("ex_reps"), vids = fd.getAll("ex_video");
  const rows: ExerciseInput[] = names.map((n, i) => ({
    id: intOrNull(ids[i]), exercise: String(n), sets: intOrNull(sets[i]), reps: String(reps[i] ?? ""), videoId: intOrNull(vids[i]),
  }));
  const r = await saveDayOp(db, trainer.id, Number(fd.get("memberId")), String(fd.get("week")), Number(fd.get("day")), String(fd.get("title") ?? ""), rows);
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

/** Replace this week's plan with a copy of last week's. */
export async function copyLastWeekAction(fd: FormData): Promise<Result> {
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const r = await copyLastWeekOp(db, trainer.id, Number(fd.get("memberId")), String(fd.get("week")));
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

/** Set exactly which library videos the client can see. */
export async function setVideosAction(fd: FormData): Promise<Result> {
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const ids = fd.getAll("videoId").map((v) => Number(v));
  const r = await setVideosOp(db, trainer.id, Number(fd.get("memberId")), ids, await getNow(db));
  if (r.ok) revalidatePath("/", "layout");
  return r;
}
