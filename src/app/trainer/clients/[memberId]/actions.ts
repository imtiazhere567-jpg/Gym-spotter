"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { getTrainerCtx } from "../../_lib/data";
import { addNoteOp, saveDietOp, type MealInput, type Result } from "../../_lib/ops";

const int = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").trim());
  return String(v ?? "").trim() !== "" && Number.isFinite(n) ? Math.round(n) : null;
};
const str = (v: FormDataEntryValue | null) => String(v ?? "");

/** Save (or create) the client's active diet plan. Meals are replaced as a whole. */
export async function saveDietAction(fd: FormData): Promise<Result> {
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const labels = fd.getAll("meal_label"), times = fd.getAll("meal_time"), descs = fd.getAll("meal_desc");
  const kcals = fd.getAll("meal_kcal"), proteins = fd.getAll("meal_protein");
  const meals: MealInput[] = labels.map((l, i) => ({
    label: str(l), timeOfDay: str(times[i]), description: str(descs[i]), kcal: int(kcals[i]), protein: int(proteins[i]),
  }));
  const r = await saveDietOp(db, trainer.id, Number(fd.get("memberId")), {
    title: str(fd.get("title")),
    kcalTarget: int(fd.get("kcalTarget")),
    proteinTarget: int(fd.get("proteinTarget")),
    notes: str(fd.get("notes")),
    postWorkoutNote: str(fd.get("postWorkoutNote")),
    meals,
  });
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

/** Add a note to the client's latest finished session. */
export async function addNoteAction(fd: FormData): Promise<Result> {
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const r = await addNoteOp(db, trainer.id, Number(fd.get("memberId")), str(fd.get("note")));
  if (r.ok) revalidatePath("/trainer", "layout");
  return r;
}
