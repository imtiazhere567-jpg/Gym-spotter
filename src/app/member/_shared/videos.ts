import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { users, trainers, videoAssignments, videoCategories, videos } from "@/db/schema";

const cols = {
  id: videos.id, title: videos.title, url: videos.url, level: videos.level, durationSec: videos.durationSec,
  categoryId: videos.categoryId, category: videoCategories.name,
};

export async function allVideos(db: DB) {
  return db.select(cols).from(videos).innerJoin(videoCategories, eq(videoCategories.id, videos.categoryId)).orderBy(asc(videoCategories.id), asc(videos.id));
}

/** Videos assigned to this member, newest first, with the coach's name. */
export async function assignedVideos(db: DB, memberId: number) {
  return db
    .select({ ...cols, assignedAt: videoAssignments.assignedAt, note: videoAssignments.note, coach: users.name })
    .from(videoAssignments)
    .innerJoin(videos, eq(videos.id, videoAssignments.videoId))
    .innerJoin(videoCategories, eq(videoCategories.id, videos.categoryId))
    .innerJoin(trainers, eq(trainers.id, videoAssignments.trainerId))
    .innerJoin(users, eq(users.id, trainers.userId))
    .where(eq(videoAssignments.memberId, memberId))
    .orderBy(desc(videoAssignments.assignedAt), asc(videos.id));
}

export async function categories(db: DB) {
  return db.select().from(videoCategories).orderBy(asc(videoCategories.id));
}
