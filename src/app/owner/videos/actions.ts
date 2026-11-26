"use server";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { videoAssignments, videoCategories, videos, workoutItems } from "@/db/schema";
import { requireRole } from "@/lib/session";

export type VideoFormState = { ok?: boolean; message?: string; error?: string; nonce?: number };

const LEVELS = ["beginner", "intermediate", "advanced"] as const;

/** "8:12" → 492, "12" → 720 (minutes). Null if invalid. */
function parseDuration(s: string): number | null {
  const t = s.trim();
  const m = t.match(/^(\d{1,3}):([0-5]\d)$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  if (/^\d{1,3}$/.test(t)) return Number(t) * 60;
  return null;
}

export async function addVideoAction(_: VideoFormState, form: FormData): Promise<VideoFormState> {
  await requireRole("owner");
  const catRaw = String(form.get("categoryId") ?? "");
  const newCat = String(form.get("newCategory") ?? "").trim().slice(0, 40);
  const title = String(form.get("title") ?? "").trim().slice(0, 120);
  const url = String(form.get("url") ?? "").trim();
  const level = String(form.get("level") ?? "");
  const durationSec = parseDuration(String(form.get("duration") ?? ""));

  if (!title) return { error: "Give the video a title." };
  try {
    const u = new URL(url);
    if (!["http:", "https:"].includes(u.protocol)) throw new Error();
  } catch {
    return { error: "Paste a full link that starts with https://" };
  }
  if (!LEVELS.includes(level as (typeof LEVELS)[number])) return { error: "Pick a level." };
  if (!durationSec || durationSec < 10) return { error: "Enter the length as minutes:seconds, for example 8:30." };

  const db = await getDb();
  let categoryId: number;
  if (catRaw === "new") {
    if (!newCat) return { error: "Type a name for the new category." };
    const existing = await db.query.videoCategories.findFirst({ where: sql`lower(${videoCategories.name}) = ${newCat.toLowerCase()}` });
    categoryId = existing ? existing.id : (await db.insert(videoCategories).values({ name: newCat }).returning())[0].id;
  } else {
    const cat = await db.query.videoCategories.findFirst({ where: eq(videoCategories.id, Number(catRaw)) });
    if (!cat) return { error: "Pick a category." };
    categoryId = cat.id;
  }

  await db.insert(videos).values({ categoryId, title, url, level: level as (typeof LEVELS)[number], durationSec });
  revalidatePath("/owner/videos");
  return { ok: true, nonce: Date.now(), message: `"${title}" added to the library` };
}

export async function deleteVideoAction(videoId: number): Promise<{ ok: boolean; message: string }> {
  await requireRole("owner");
  const db = await getDb();
  const v = await db.query.videos.findFirst({ where: eq(videos.id, videoId) });
  if (!v) return { ok: false, message: "That video is already gone." };
  const [a] = await db.select({ n: sql<number>`count(*)::int` }).from(videoAssignments).where(eq(videoAssignments.videoId, videoId));
  const [w] = await db.select({ n: sql<number>`count(*)::int` }).from(workoutItems).where(eq(workoutItems.videoId, videoId));
  if (a.n > 0 || w.n > 0) return { ok: false, message: "This video is assigned to clients or used in a workout plan, so it can't be deleted." };
  await db.delete(videos).where(eq(videos.id, videoId));
  revalidatePath("/owner/videos");
  return { ok: true, message: `"${v.title}" deleted` };
}
