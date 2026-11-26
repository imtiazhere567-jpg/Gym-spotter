/* Tests the trainer-app ops against an in-memory PGlite with the demo seed.
   Run: npx tsx --conditions=react-server scripts/trainer-check.ts */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { and, eq, gte, lt } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";
import { at, DEMO_START_ISO } from "../src/lib/dates";
import {
  addNoteOp, copyLastWeekOp, markSessionOp, reviewOp, saveDayOp, saveDietOp, setVideosOp,
} from "../src/app/trainer/_lib/ops";

const s = schema;
let fails = 0;
const check = (name: string, cond: unknown, extra?: unknown) => {
  console.log(cond ? "PASS" : "FAIL", name, extra ?? "");
  if (!cond) fails++;
};

(async () => {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "src/db/migrations" });
  await seed(db as never);
  const D = db as never;
  const now = new Date(DEMO_START_ISO);

  const usmanU = (await db.query.users.findFirst({ where: eq(s.users.email, "ryan@spotter.demo") }))!;
  const usman = (await db.query.trainers.findFirst({ where: eq(s.trainers.userId, usmanU.id) }))!;
  const saraU = (await db.query.users.findFirst({ where: eq(s.users.email, "sarah@spotter.demo") }))!;
  const sara = (await db.query.trainers.findFirst({ where: eq(s.trainers.userId, saraU.id) }))!;
  const memberByName = async (name: string) => {
    const u = (await db.query.users.findFirst({ where: eq(s.users.name, name) }))!;
    return (await db.query.members.findFirst({ where: eq(s.members.userId, u.id) }))!;
  };
  const ali = await memberByName("Alex Turner");
  const zainab = await memberByName("Zara Allen");
  const hina = await memberByName("Emma Wilson");

  // Mark done → diet follow-up
  const [aliToday] = await db.select({ id: s.ptSessions.id }).from(s.ptSessions)
    .innerJoin(s.ptSchedules, eq(s.ptSchedules.id, s.ptSessions.scheduleId))
    .where(and(eq(s.ptSchedules.memberId, ali.id), gte(s.ptSessions.scheduledAt, at("2026-11-25")), lt(s.ptSessions.scheduledAt, at("2026-11-26"))));
  let r = await markSessionOp(D, sara.id, aliToday.id, "done", now);
  check("other trainer cannot mark Alex's session", !r.ok, r.message);
  r = await markSessionOp(D, usman.id, aliToday.id, "done", now);
  check("mark done toast", r.message === "Diet follow-up sent to Alex Turner on WhatsApp", r.message);
  const n = await db.query.notifications.findFirst({ where: eq(s.notifications.dedupeKey, `diet_post:${aliToday.id}`) });
  check("diet_post delivered with plan note", n?.status === "delivered" && n.body.includes("protein shake"), n?.body);
  r = await markSessionOp(D, usman.id, aliToday.id, "done", now);
  check("second mark done is deduped", r.ok && r.message.includes("already"), r.message);

  // Diet save (replace meals)
  r = await saveDietOp(D, usman.id, ali.id, {
    title: "Lean muscle · 2,700 kcal", kcalTarget: 2700, proteinTarget: 165, notes: "Water!", postWorkoutNote: "Shake + banana.",
    meals: [{ label: "Breakfast", timeOfDay: "08:00", description: "Eggs", kcal: 500, protein: 30 }, { label: "Dinner", timeOfDay: "21:00", description: "Chicken", kcal: 700, protein: 50 }],
  });
  const plan = await db.query.dietPlans.findFirst({ where: and(eq(s.dietPlans.memberId, ali.id), eq(s.dietPlans.active, true)) });
  const meals = await db.select().from(s.dietMeals).where(eq(s.dietMeals.dietPlanId, plan!.id));
  check("diet saved", r.ok && plan?.kcalTarget === 2700 && meals.length === 2, r.message);
  r = await saveDietOp(D, usman.id, hina.id, { title: "x", kcalTarget: null, proteinTarget: null, notes: null, postWorkoutNote: null, meals: [] });
  check("cannot edit another trainer's client diet", !r.ok, r.message);

  // Note on latest done session
  r = await addNoteOp(D, usman.id, ali.id, "Bench 70 kg x5");
  const noted = await db.query.ptSessions.findFirst({ where: eq(s.ptSessions.id, aliToday.id) });
  check("note added to latest done session", r.ok && noted?.notes === "Bench 70 kg x5", r.message);

  // Plans: save a day, copy last week, videos
  const week = "2026-11-30";
  r = await saveDayOp(D, usman.id, zainab.id, week, 1, "Lower body", [
    { id: null, exercise: "Goblet squat", sets: 3, reps: "12", videoId: null },
    { id: null, exercise: "Lunges", sets: 3, reps: "10", videoId: null },
  ]);
  const wp = await db.query.workoutPlans.findFirst({ where: and(eq(s.workoutPlans.memberId, zainab.id), eq(s.workoutPlans.weekStart, week)) });
  let items = await db.select().from(s.workoutItems).where(eq(s.workoutItems.workoutPlanId, wp!.id));
  check("day saved (plan created)", r.ok && items.length === 2, r.message);
  r = await copyLastWeekOp(D, usman.id, zainab.id, week);
  items = await db.select().from(s.workoutItems).where(eq(s.workoutItems.workoutPlanId, wp!.id));
  check("copy last week replaces items", r.ok && items.length === 8 && items.every((i) => !i.done), `${r.message} (${items.length})`);
  r = await copyLastWeekOp(D, usman.id, zainab.id, "2027-03-01");
  check("copy with empty last week fails nicely", !r.ok, r.message);

  const before = await db.select().from(s.videoAssignments).where(eq(s.videoAssignments.memberId, zainab.id));
  const vids = await db.select().from(s.videos);
  const keep = before[0].videoId;
  r = await setVideosOp(D, usman.id, zainab.id, [keep, vids[0].id, vids[1].id], now);
  const after = await db.select().from(s.videoAssignments).where(eq(s.videoAssignments.memberId, zainab.id));
  check("video assignments set exactly", r.ok && after.length === new Set([keep, vids[0].id, vids[1].id]).size, `${r.message} ${before.length}→${after.length}`);

  // Review
  const [pending] = await db.select().from(s.progressEntries).where(and(eq(s.progressEntries.memberId, zainab.id)));
  const unrev = (await db.select().from(s.progressEntries).where(eq(s.progressEntries.memberId, zainab.id))).find((e) => !e.reviewedAt)!;
  r = await reviewOp(D, usman.id, "Ryan Cooper", unrev.id, "Great week, Zara!", now);
  const reviewed = await db.query.progressEntries.findFirst({ where: eq(s.progressEntries.id, unrev.id) });
  const fb = (await db.select().from(s.notifications).where(eq(s.notifications.type, "progress_feedback")))[0];
  check("review saved + message", r.ok && !!reviewed?.reviewedAt && fb?.body === "Ryan reviewed your check-in: Great week, Zara!" && fb.status === "delivered", fb?.body);
  r = await reviewOp(D, sara.id, "Sarah Mitchell", pending.id, "hi", now);
  check("other trainer cannot review", !r.ok, r.message);

  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
