import MobileChoice from "@/components/MobileChoice";
import type { Metadata } from "next";
import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { Clapperboard, ExternalLink, Layers, Lock, Play, Timer, Users } from "lucide-react";
import { getDb } from "@/db";
import { videoAssignments, videoCategories, videos, workoutItems } from "@/db/schema";
import { requireRole } from "@/lib/session";
import Pager, { paginate } from "@/components/Pager";
import { KpiCard } from "../_lib/QuickView";
import { DeleteVideoButton } from "./VideoControls";
import AddVideoDrawer from "./AddVideoDrawer";
import VideoFilters from "./VideoFilters";
import s from "./videos.module.css";

export const metadata: Metadata = { title: "Video library" };
export const dynamic = "force-dynamic";

const LEVEL: Record<string, [string, string]> = { beginner: ["Beginner", "b-paid"], intermediate: ["Intermediate", "b-info"], advanced: ["Advanced", "b-over"] };
const fmtDur = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
// One thumbnail palette per category (cycled), all from the brand.
const ART = ["artA", "artB", "artC", "artD", "artE", "artF"] as const;

type SP = { cat?: string; q?: string; level?: string; use?: string; sort?: string; page?: string };

export default async function VideosPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireRole("owner");
  const sp = await searchParams;
  const db = await getDb();

  const [cats, vids, assigned, inPlans] = await Promise.all([
    db.select().from(videoCategories).orderBy(asc(videoCategories.id)),
    db.select().from(videos).orderBy(asc(videos.id)),
    db.select({ videoId: videoAssignments.videoId, n: sql<number>`count(*)::int` }).from(videoAssignments).groupBy(videoAssignments.videoId),
    db.select({ videoId: workoutItems.videoId, n: sql<number>`count(*)::int` }).from(workoutItems).where(sql`${workoutItems.videoId} is not null`).groupBy(workoutItems.videoId),
  ]);
  const assignedBy = new Map(assigned.map((a) => [a.videoId, a.n]));
  const plansBy = new Map(inPlans.map((a) => [a.videoId!, a.n]));
  const catBy = new Map(cats.map((c, i) => [c.id, { name: c.name, art: ART[i % ART.length] }]));
  const totalSec = vids.reduce((n, v) => n + v.durationSec, 0);

  // Filters
  const catId = Number(sp.cat) || 0;
  const q = (sp.q ?? "").trim().toLowerCase();
  const rows = vids
    .map((v) => ({ ...v, a: assignedBy.get(v.id) ?? 0, p: plansBy.get(v.id) ?? 0 }))
    .filter((v) => !catId || v.categoryId === catId)
    .filter((v) => !q || v.title.toLowerCase().includes(q) || (catBy.get(v.categoryId)?.name ?? "").toLowerCase().includes(q))
    .filter((v) => !sp.level || v.level === sp.level)
    .filter((v) => !sp.use || (sp.use === "assigned" ? v.a > 0 : sp.use === "workouts" ? v.p > 0 : v.a === 0 && v.p === 0));
  const sort = sp.sort ?? "newest";
  rows.sort((x, y) =>
    sort === "az" ? x.title.localeCompare(y.title)
    : sort === "longest" ? y.durationSec - x.durationSec
    : sort === "used" ? (y.a + y.p) - (x.a + x.p)
    : y.id - x.id);
  const PAGE = 12;
  const { page, rows: pageRows } = paginate(rows, sp.page, PAGE);

  const href = (over: Partial<SP>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ cat: sp.cat, q: sp.q, level: sp.level, use: sp.use, sort: sp.sort, page: undefined, ...over })) if (v) p.set(k, String(v));
    const str = p.toString();
    return `/owner/videos${str ? `?${str}` : ""}`;
  };
  const countIn = (id: number) => vids.filter((v) => v.categoryId === id).length;

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Video library</h1>
          <p>Coaching videos trainers assign to clients or add to weekly workouts.</p>
        </div>
        <span className="sp" />
        <AddVideoDrawer categories={cats.map((c) => ({ id: c.id, name: c.name }))} />
      </div>

      <section className={s.stats} aria-label="Library totals">
        <Link href="/owner/videos" scroll={false} className={`${s.stat} ${s.statHero}`}><Clapperboard size={18} /><b className="num">{vids.length}</b><span>videos</span><em>Show all</em></Link>
        <Link href={href({ sort: "longest" })} scroll={false} className={`${s.stat} ${sort === "longest" ? s.statOn : ""}`}><Timer size={18} /><b className="num">{Math.round(totalSec / 60)}</b><span>minutes of coaching</span><em>Longest first</em></Link>
        <KpiCard list="video_categories" className={s.stat} label="Video categories. Show the list"><Layers size={18} /><b className="num">{cats.length}</b><span>categories</span><em>View</em></KpiCard>
        <KpiCard list="video_assignments" className={s.stat} label="Videos assigned to clients. Show the list"><Users size={18} /><b className="num">{assigned.reduce((n, a) => n + a.n, 0)}</b><span>assignments to clients</span><em>View</em></KpiCard>
      </section>

      <section className="panel">
        <MobileChoice className={s.catsM} label="Category" value={catId ? String(catId) : ""} options={[{ value: "", label: "All categories", count: vids.length, href: href({ cat: undefined }) }, ...cats.map((c) => ({ value: String(c.id), label: c.name, count: countIn(c.id), href: href({ cat: String(c.id) }) }))]} />
        <nav className={`${s.cats} hide-m`} aria-label="Categories">
          <Link href={href({ cat: undefined })} className={`${s.cat} ${!catId ? s.catOn : ""}`} scroll={false}>All <span>{vids.length}</span></Link>
          {cats.map((c) => (
            <Link key={c.id} href={href({ cat: String(c.id) })} className={`${s.cat} ${catId === c.id ? s.catOn : ""}`} scroll={false}>
              <i className={`${s.swatch} ${s[catBy.get(c.id)!.art]}`} aria-hidden="true" />{c.name} <span>{countIn(c.id)}</span>
            </Link>
          ))}
        </nav>
        <VideoFilters q={sp.q ?? ""} level={sp.level ?? ""} use={sp.use ?? ""} sort={sort} base={{ cat: sp.cat ?? "" }} />

        <div className="panel-b">
          {pageRows.length === 0 ? (
            <div className={s.empty}><Clapperboard size={26} /><b>No videos match</b><span>{vids.length ? "Try another category, search or filter." : "Add your first video with “Add video”."}</span></div>
          ) : (
            <ul className={s.grid}>
              {pageRows.map((v) => {
                const cat = catBy.get(v.categoryId);
                const inUse = v.a > 0 || v.p > 0;
                return (
                  <li key={v.id} className={s.card}>
                    <a href={v.url} target="_blank" rel="noopener noreferrer" className={`${s.thumb} ${s[cat?.art ?? "artA"]}`} aria-label={`Watch ${v.title} (opens in a new tab)`}>
                      <span className={s.catTag}>{cat?.name}</span>
                      <span className={s.play}><Play size={20} fill="currentColor" /></span>
                      <span className={`${s.dur} num`}>{fmtDur(v.durationSec)}</span>
                    </a>
                    <div className={s.info}>
                      <h3 title={v.title}>{v.title}</h3>
                      <div className={s.meta}>
                        <span className={`badge ${LEVEL[v.level][1]}`}>{LEVEL[v.level][0]}</span>
                        <span>{v.a ? `${v.a} client${v.a === 1 ? "" : "s"}` : "Not assigned"}{v.p ? ` · ${v.p} workout${v.p === 1 ? "" : "s"}` : ""}</span>
                      </div>
                    </div>
                    <div className={s.actions}>
                      <a href={v.url} target="_blank" rel="noopener noreferrer" className="btn btn-s btn-sm"><ExternalLink size={13} />Watch</a>
                      {inUse ? <span className={s.lock} title="Assigned or in a workout, so it can't be deleted"><Lock size={12} />In use</span> : <DeleteVideoButton videoId={v.id} title={v.title} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {rows.length > 0 && <Pager page={page} pageSize={PAGE} total={rows.length} href={(n) => href({ page: n > 1 ? String(n) : undefined })} label={rows.length === vids.length ? "videos" : `videos (of ${vids.length})`} />}
      </section>
    </>
  );
}
