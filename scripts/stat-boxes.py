"""One-off: clickable stat boxes on Video library + Packages."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), ".."))

def edit(p, pairs):
    s = open(p, encoding="utf8").read()
    for a, b in pairs:
        if a not in s:
            print("NO MATCH", p, a[:70])
        s = s.replace(a, b, 1)
    open(p, "w", encoding="utf8").write(s)

# List kinds for videos
edit("src/app/owner/_lib/quick-actions.ts", [
    ('| `package:${number}`;', '| `package:${number}` | "video_assignments" | "video_categories";'),
    ('''  if (kind.startsWith("package:")) {''', '''  if (kind === "video_assignments" || kind === "video_categories") {
    const { videoAssignments, videoCategories, videos } = await import("@/db/schema");
    if (kind === "video_categories") {
      const cats = await db.select().from(videoCategories).orderBy(videoCategories.id);
      const vids = await db.select({ categoryId: videos.categoryId, sec: videos.durationSec }).from(videos);
      title = "Video categories";
      summary = `${cats.length} categories · ${vids.length} videos`;
      fullHref = "/owner/videos";
      rows = cats.map((c) => {
        const list = vids.filter((v) => v.categoryId === c.id);
        return { memberId: 0, name: c.name, line: `${Math.round(list.reduce((n, v) => n + v.sec, 0) / 60)} minutes of coaching`, badge: { label: `${list.length} video${list.length === 1 ? "" : "s"}`, cls: "b-volt" }, amount: null };
      });
    } else {
      const coachU = (await import("drizzle-orm/pg-core")).alias(users, "coach_u");
      const list = await db.select({ memberId: members.id, name: users.name, title: videos.title, at: videoAssignments.assignedAt, coach: coachU.name })
        .from(videoAssignments).innerJoin(members, eq(members.id, videoAssignments.memberId)).innerJoin(users, eq(users.id, members.userId))
        .innerJoin(videos, eq(videos.id, videoAssignments.videoId)).innerJoin(trainers, eq(trainers.id, videoAssignments.trainerId)).innerJoin(coachU, eq(coachU.id, trainers.userId))
        .orderBy(desc(videoAssignments.assignedAt));
      title = "Videos assigned to clients";
      summary = `${list.length} assignment${list.length === 1 ? "" : "s"} to ${new Set(list.map((x) => x.memberId)).size} clients`;
      fullHref = "/owner/videos?use=assigned";
      rows = list.map((x) => ({ memberId: x.memberId, name: x.name, line: `${x.title} · by ${x.coach.split(" ")[0]} · ${fmtDay(dayOf(x.at))}`, badge: null, amount: null }));
    }
  } else if (kind.startsWith("package:")) {'''),
])

# Video stats → links / pop-ups
edit("src/app/owner/videos/page.tsx", [
    ('import Pager, { paginate } from "@/components/Pager";', 'import Pager, { paginate } from "@/components/Pager";\nimport { KpiCard } from "../_lib/QuickView";'),
    ('''        <div className={s.statHero}><Clapperboard size={18} /><b className="num">{vids.length}</b><span>videos</span></div>
        <div><Timer size={18} /><b className="num">{Math.round(totalSec / 60)}</b><span>minutes of coaching</span></div>
        <div><Layers size={18} /><b className="num">{cats.length}</b><span>categories</span></div>
        <div><Users size={18} /><b className="num">{assigned.reduce((n, a) => n + a.n, 0)}</b><span>assignments to clients</span></div>''',
     '''        <Link href="/owner/videos" scroll={false} className={`${s.stat} ${s.statHero}`}><Clapperboard size={18} /><b className="num">{vids.length}</b><span>videos</span><em>Show all</em></Link>
        <Link href={href({ sort: "longest" })} scroll={false} className={`${s.stat} ${sort === "longest" ? s.statOn : ""}`}><Timer size={18} /><b className="num">{Math.round(totalSec / 60)}</b><span>minutes of coaching</span><em>Longest first</em></Link>
        <KpiCard list="video_categories" className={s.stat} label="Video categories. Show the list"><Layers size={18} /><b className="num">{cats.length}</b><span>categories</span><em>View</em></KpiCard>
        <KpiCard list="video_assignments" className={s.stat} label="Videos assigned to clients. Show the list"><Users size={18} /><b className="num">{assigned.reduce((n, a) => n + a.n, 0)}</b><span>assignments to clients</span><em>View</em></KpiCard>'''),
])
css = open("src/app/owner/videos/videos.module.css", encoding="utf8").read()
css = css.replace(".stats > div {", ".stats > div, .stat {").replace(".stats > div svg {", ".stats > div svg, .stat svg {")
css += """
/* Clickable stat boxes */
.stat { position: relative; text-decoration: none; color: inherit; cursor: pointer; transition: border-color .15s, transform .15s; }
.stat:hover { border-color: var(--volt-700); transform: translateY(-1px); }
.stat em { margin-left: auto; font-style: normal; font-size: 11.5px; font-weight: 600; color: var(--volt-700); opacity: 0; transition: opacity .15s; }
.stat:hover em, .stat:focus-visible em, .statOn em { opacity: 1; }
.statOn { border-color: var(--volt-700) !important; box-shadow: 0 0 0 3px var(--volt-50); }
.stats .statHero em { color: var(--volt-400); }
/* KpiCard renders a .kpi button: reset its card look to match the strip */
.stats :global(.kpi.kpi-btn) { flex-direction: row; align-items: center; gap: 10px; padding: 14px 16px; border-radius: 14px; }
"""
open("src/app/owner/videos/videos.module.css", "w", encoding="utf8").write(css)

# Packages stats → filters / pop-ups
edit("src/app/owner/packages/PackagesBoard.tsx", [
    ('''        <div className={s.hero}><Package size={18} /><b className="num">{pkgs.length}</b><span>packages</span></div>
        <div><Users size={18} /><b className="num">{totalMembers}</b><span>members signed up</span></div>
        <div><Wallet size={18} /><b className="num">{money(mrr)}</b><span>monthly revenue (est.)</span></div>
        <div><MonitorSmartphone size={18} /><b className="num">{pkgs.filter((p) => p.isOnline).reduce((n, p) => n + p.members, 0)}</b><span>on online plans</span></div>''',
     '''        <button type="button" className={`${s.stat} ${s.hero}`} onClick={() => { setType(""); setDur(""); setQ(""); setSort("default"); }}><Package size={18} /><b className="num">{pkgs.length}</b><span>packages</span><em>Show all</em></button>
        <button type="button" className={s.stat} onClick={() => quick({ kind: "list", list: "members", page: 1, q: "" })}><Users size={18} /><b className="num">{totalMembers}</b><span>members signed up</span><em>View</em></button>
        <button type="button" className={s.stat} onClick={() => quick({ kind: "list", list: "collected", page: 1, q: "" })}><Wallet size={18} /><b className="num">{money(mrr)}</b><span>monthly revenue (est.)</span><em>Payments</em></button>
        <button type="button" className={`${s.stat} ${type === "online" ? s.statOn : ""}`} onClick={() => setType(type === "online" ? "" : "online")}><MonitorSmartphone size={18} /><b className="num">{pkgs.filter((p) => p.isOnline).reduce((n, p) => n + p.members, 0)}</b><span>on online plans</span><em>Filter</em></button>'''),
])
css = open("src/app/owner/packages/packages.module.css", encoding="utf8").read()
css = css.replace(".stats > div {", ".stats > div, .stat {").replace(".stats > div svg {", ".stats > div svg, .stat svg {")
css += """
.stat { font: inherit; text-align: left; color: inherit; cursor: pointer; transition: border-color .15s, transform .15s; }
.stat:hover { border-color: var(--volt-700); transform: translateY(-1px); }
.stat em { margin-left: auto; font-style: normal; font-size: 11.5px; font-weight: 600; color: var(--volt-700); opacity: 0; transition: opacity .15s; }
.stat:hover em, .stat:focus-visible em, .statOn em { opacity: 1; }
.statOn { border-color: var(--volt-700) !important; box-shadow: 0 0 0 3px var(--volt-50); }
.stats .hero em { color: var(--volt-400); }
"""
open("src/app/owner/packages/packages.module.css", "w", encoding="utf8").write(css)
print("done")
