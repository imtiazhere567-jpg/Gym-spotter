import Link from "next/link";
import { Clapperboard } from "lucide-react";
import { initials } from "@/components/Logo";
import { loadMe } from "@/app/member/_shared/data";
import { allVideos, assignedVideos, categories } from "@/app/member/_shared/videos";
import { Empty, VideoCard } from "@/app/member/_shared/ui";
import s from "@/app/member/_shared/app.module.css";

export const metadata = { title: "Videos" };

export default async function ClientVideos({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const { cat } = await searchParams;
  const { db, member, trainer } = await loadMe("client");
  const cats = await categories(db);
  const catId = Number(cat);
  const active = cats.find((c) => c.id === catId) ?? null;
  const matches = (v: { categoryId: number }) => !active || v.categoryId === active.id;

  const assignedAll = await assignedVideos(db, member.id);
  const assigned = assignedAll.filter(matches);
  const assignedIds = new Set(assignedAll.map((v) => v.id));
  const all = (await allVideos(db)).filter(matches).filter((v) => !assignedIds.has(v.id));
  const coachName = assignedAll[0]?.coach ?? trainer?.name ?? "your coach";
  const coachFirst = coachName.split(" ")[0];
  const note = assignedAll.find((v) => v.note)?.note;

  return (
    <>
      <header className={s.head}>
        <div><h1>Video library</h1><p>Form guides and follow-along sessions</p></div>
      </header>
      <main className="m-body">
        <nav className={s.chipRow} aria-label="Filter videos by category">
          <Link href="/client/videos" aria-current={!active ? "true" : undefined}>All</Link>
          {cats.map((c) => (
            <Link key={c.id} href={`/client/videos?cat=${c.id}`} aria-current={active?.id === c.id ? "true" : undefined}>{c.name}</Link>
          ))}
        </nav>

        {assigned.length > 0 && (
          <section className={s.assigned} aria-labelledby="asTitle">
            <div className={s.assignedNote}>
              <span className={`${s.av} ${s.avSm}`} aria-hidden="true">{initials(coachName)}</span>
              <div>
                <b id="asTitle">Assigned by {coachFirst}</b><br />
                {note ?? `Picked for your plan this week. ${assigned.length} video${assigned.length === 1 ? "" : "s"}.`}
              </div>
            </div>
            <div className={s.vgrid}>
              {assigned.map((v) => <VideoCard key={v.id} v={v} />)}
            </div>
          </section>
        )}

        <section aria-labelledby="allTitle" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className={s.cardH}>
            <h2 id="allTitle">{active ? active.name : "All videos"}</h2><span className={s.sp} />
            <span className={`${s.small} num`}>{all.length} video{all.length === 1 ? "" : "s"}</span>
          </div>
          {all.length === 0 ? (
            <div className="m-card">
              <Empty icon={<Clapperboard size={22} />} title={assigned.length ? "That's everything in this category" : "No videos here yet"}>
                {assigned.length ? `${coachFirst}'s picks above are all there is for now.` : "Try another category, or check back soon."}
              </Empty>
            </div>
          ) : (
            <div className={s.vgrid}>
              {all.map((v) => <VideoCard key={v.id} v={v} />)}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
