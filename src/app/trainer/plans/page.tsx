import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { ChevronLeft, ChevronRight, Copy, Users } from "lucide-react";
import { getDb } from "@/db";
import { videoAssignments, videoCategories, videos, workoutItems, workoutPlans } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { addDays, dayOf, fmtDay, mondayOf, weekday } from "@/lib/dates";
import { initials } from "@/components/Logo";
import { getTrainerCtx, listClients } from "../_lib/data";
import { SubmitButton, ToastForm } from "../_lib/ToastForm";
import ClientPicker from "./ClientPicker";
import DayEditor, { type DayItem } from "./DayEditor";
import VideoSheet from "./VideoSheet";
import { copyLastWeekAction } from "./actions";
import s from "../_lib/trainer.module.css";

export const metadata = { title: "Plans" };

export default async function TrainerPlans({ searchParams }: { searchParams: Promise<{ member?: string; week?: string }> }) {
  const sp = await searchParams;
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const now = await getNow(db);
  const today = dayOf(now);
  const thisWeek = mondayOf(today);
  const week = sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) && !Number.isNaN(Date.parse(sp.week)) ? mondayOf(sp.week) : thisWeek;

  const clients = await listClients(db, trainer.id, today, now);
  // Online clients first: they live on weekly plans.
  const ordered = [...clients].sort((a, b) => (a.member.type === b.member.type ? a.name.localeCompare(b.name) : a.member.type === "online" ? -1 : 1));
  const client = ordered.find((c) => c.member.id === Number(sp.member)) ?? ordered[0];

  if (!client) {
    return (
      <>
        <header className="m-top"><div className={s.head}><div><small>Workouts and videos</small><h1>Weekly plan</h1></div></div></header>
        <main className="m-body"><div className="m-card"><div className={s.empty}><Users size={22} /><b>No clients yet</b><span>Plans appear once the owner assigns members to you.</span></div></div></main>
      </>
    );
  }
  const memberId = client.member.id;
  const firstName = client.name.split(" ")[0];

  const plan = await db.query.workoutPlans.findFirst({ where: and(eq(workoutPlans.memberId, memberId), eq(workoutPlans.weekStart, week)) });
  const items = plan
    ? await db.select().from(workoutItems).where(eq(workoutItems.workoutPlanId, plan.id)).orderBy(asc(workoutItems.dayOfWeek), asc(workoutItems.sort))
    : [];
  const lib = await db
    .select({ id: videos.id, title: videos.title, level: videos.level, durationSec: videos.durationSec, category: videoCategories.name })
    .from(videos).innerJoin(videoCategories, eq(videoCategories.id, videos.categoryId))
    .orderBy(asc(videoCategories.id), asc(videos.id));
  const assigned = (await db.select({ videoId: videoAssignments.videoId }).from(videoAssignments).where(eq(videoAssignments.memberId, memberId))).map((a) => a.videoId);

  const todayDow = week === thisWeek ? ((weekday(today) + 6) % 7) + 1 : 0;
  const rel = week === thisWeek ? "this week" : week === addDays(thisWeek, 7) ? "next week" : week === addDays(thisWeek, -7) ? "last week" : "";
  const href = (w: string) => `/trainer/plans?member=${memberId}&week=${w}`;

  return (
    <>
      <header className="m-top"><div className={s.head}><div><small>Workouts and videos</small><h1>Weekly plan</h1></div></div></header>
      <main className="m-body">
        <div className={s.picker}>
          <div className="av" aria-hidden="true">{initials(client.name)}</div>
          <ClientPicker week={week} value={memberId}
            options={ordered.map((c) => ({ id: c.member.id, label: `${c.name} · ${c.member.type === "online" ? "Online" : "PT"}` }))} />
        </div>

        <div className={s.weeksel}>
          <Link href={href(addDays(week, -7))} aria-label="Previous week" scroll={false}><ChevronLeft size={18} /></Link>
          <output aria-live="polite">Week of {fmtDay(week)}<small>{fmtDay(week)} – {fmtDay(addDays(week, 6))} {week.slice(0, 4)}{rel ? ` · ${rel}` : ""}</small></output>
          <Link href={href(addDays(week, 7))} aria-label="Next week" scroll={false}><ChevronRight size={18} /></Link>
        </div>

        <div className={s.toolbar}>
          <ToastForm action={copyLastWeekAction} aria-label="Copy last week">
            <input type="hidden" name="memberId" value={memberId} />
            <input type="hidden" name="week" value={week} />
            <SubmitButton className="btn btn-s btn-block" pendingText="Copying…"><Copy size={16} />Copy last week</SubmitButton>
          </ToastForm>
          <VideoSheet memberId={memberId} firstName={firstName} videos={lib} assigned={assigned} />
        </div>
        {items.length === 0 && (
          <p className="m-muted" style={{ fontSize: 12.5, margin: 0 }}>Nothing planned for this week yet. Tap the pencil on a day to add exercises, or copy last week.</p>
        )}
        {items.length > 0 && <p className="m-muted" style={{ fontSize: 12, margin: 0 }}>Copying last week replaces everything planned for this week.</p>}

        <ul className={s.wk}>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => {
            const its = items.filter((i) => i.dayOfWeek === d);
            const dayItems: DayItem[] = its.map((i) => ({ id: i.id, exercise: i.exercise, sets: i.sets, reps: i.reps, videoId: i.videoId, done: i.done }));
            const title = its[0]?.dayTitle ?? null;
            return (
              <DayEditor key={`${memberId}-${week}-${d}-${its.map((i) => i.id).join(".")}-${title ?? ""}`}
                memberId={memberId} week={week} day={d} isToday={d === todayDow} title={title} items={dayItems}
                videos={lib.map((v) => ({ id: v.id, title: v.title, category: v.category }))} />
            );
          })}
        </ul>
      </main>
    </>
  );
}
