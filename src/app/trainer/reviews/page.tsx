import Link from "next/link";
import { and, asc, desc, inArray, isNotNull } from "drizzle-orm";
import { CheckCircle2, ImageOff, Send } from "lucide-react";
import { getDb } from "@/db";
import { progressEntries } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { dayOf, fmtDay, fmtDayWeek, timeOf } from "@/lib/dates";
import { initials } from "@/components/Logo";
import { getTrainerCtx, listClients } from "../_lib/data";
import Sparkline from "../_lib/Sparkline";
import { SubmitButton, ToastForm } from "../_lib/ToastForm";
import { reviewAction } from "./actions";
import s from "../_lib/trainer.module.css";

export const metadata = { title: "Reviews" };

const lb = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d).toFixed(1)} lb`;

export default async function TrainerReviews() {
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const now = await getNow(db);
  const today = dayOf(now);
  const clients = await listClients(db, trainer.id, today, now);
  const byId = new Map(clients.map((c) => [c.member.id, c]));
  const ids = clients.map((c) => c.member.id);
  const all = ids.length
    ? await db.select().from(progressEntries).where(inArray(progressEntries.memberId, ids)).orderBy(asc(progressEntries.weekStart), asc(progressEntries.createdAt))
    : [];
  const pending = all.filter((e) => !e.reviewedAt).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const reviewed = ids.length
    ? await db.select().from(progressEntries)
      .where(and(inArray(progressEntries.memberId, ids), isNotNull(progressEntries.reviewedAt)))
      .orderBy(desc(progressEntries.reviewedAt)).limit(6)
    : [];
  const history = (memberId: number) => all.filter((e) => e.memberId === memberId);
  const prevOf = (e: (typeof all)[number]) => {
    const h = history(e.memberId);
    const i = h.findIndex((x) => x.id === e.id);
    return i > 0 ? h[i - 1] : null;
  };

  return (
    <>
      <header className="m-top">
        <div className={s.head}><div><small>Progress check-ins</small><h1>Reviews</h1></div></div>
        {pending.length > 0 && <span className="badge b-pend">{pending.length} to review</span>}
      </header>
      <main className="m-body">
        {pending.length === 0 && (
          <section className="m-card"><div className={s.empty}><CheckCircle2 size={22} /><b>All caught up</b><span>New weekly check-ins from your online clients land here.</span></div></section>
        )}

        {pending.map((e) => {
          const c = byId.get(e.memberId)!;
          const first = c.name.split(" ")[0];
          const prev = prevOf(e);
          const h = history(e.memberId);
          const total = h.length > 1 ? e.weightKg - h[0].weightKg : null;
          return (
            <article key={e.id} className="m-card" aria-labelledby={`ck${e.id}`}>
              <div className={s.ckH}>
                <div className="av" aria-hidden="true">{initials(c.name)}</div>
                <div>
                  <Link href={`/trainer/clients/${c.member.id}?tab=progress`} style={{ color: "inherit", textDecoration: "none" }}><b id={`ck${e.id}`}>{c.name}</b></Link>
                  <span className={s.sub}>Week of {fmtDay(e.weekStart)} · sent {fmtDayWeek(dayOf(e.createdAt))} {timeOf(e.createdAt)}</span>
                </div>
                <span className={s.sp} />
                <span className="badge b-pend">New</span>
              </div>

              <div className={s.stats}>
                <div className={s.stat}><span>This week</span><strong className="num">{e.weightKg.toFixed(1)} lb</strong></div>
                <div className={`${s.stat} ${prev && e.weightKg <= prev.weightKg ? s.good : ""}`}><span>vs last week</span><strong className="num">{prev ? lb(e.weightKg - prev.weightKg) : "First"}</strong></div>
                <div className={`${s.stat} ${total != null && total <= 0 ? s.good : ""}`}><span>{h.length} {h.length === 1 ? "week" : "weeks"}</span><strong className="num">{total != null ? lb(total) : "–"}</strong></div>
              </div>

              <div className={s.photos}>
                {e.photoUrls.length ? e.photoUrls.slice(0, 4).map((u, i) => (
                  <div key={i} className={s.photo}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- photos may be data URLs */}
                    <img src={u} alt={`${first}'s progress photo ${i + 1}, week of ${fmtDay(e.weekStart)}`} />
                  </div>
                )) : (
                  <div className={s.photoEmpty}><ImageOff size={16} />No photos this week</div>
                )}
              </div>

              <div>
                <div className={s.secH}><span className="label">Weight · {h.length} {h.length === 1 ? "week" : "weeks"}</span><span className={s.sp} />
                  {c.member.goal && <span className="label" style={{ color: "var(--volt-400)" }}>{c.member.goal}</span>}</div>
                <Sparkline points={h.map((x) => ({ day: x.weekStart, kg: x.weightKg }))} />
              </div>

              {e.clientNote && <div className={s.quote}><small>{first} wrote</small>{e.clientNote}</div>}

              <ToastForm action={reviewAction} className={s.stack} aria-label={`Feedback for ${c.name}`}>
                <input type="hidden" name="entryId" value={e.id} />
                <label className="label" htmlFor={`fb${e.id}`}>Your feedback · sent to {first} on WhatsApp</label>
                <textarea id={`fb${e.id}`} name="feedback" required className={s.textarea}
                  placeholder={`Great week, ${first}! ${prev && e.weightKg < prev.weightKg ? `Down ${(prev.weightKg - e.weightKg).toFixed(1)} lb. ` : ""}Keep protein high.`} />
                <SubmitButton className="btn btn-p btn-block" pendingText="Sending…"><Send size={16} />Send feedback</SubmitButton>
              </ToastForm>
            </article>
          );
        })}

        <section className="m-card" aria-labelledby="pastH">
          <div className={s.secH}><h2 id="pastH">Recently reviewed</h2></div>
          {reviewed.length === 0 ? (
            <div className={s.empty}><span>Check-ins you review will be listed here.</span></div>
          ) : (
            <ul className={s.list}>
              {reviewed.map((e) => {
                const c = byId.get(e.memberId)!;
                const prev = prevOf(e);
                return (
                  <li key={e.id}>
                    <Link className={s.rowLink} href={`/trainer/clients/${c.member.id}?tab=progress`}>
                      <div className="av" aria-hidden="true">{initials(c.name)}</div>
                      <div style={{ minWidth: 0 }}>
                        <b>{c.name}</b>
                        <span className={s.sub}>Week of {fmtDay(e.weekStart)} · {e.weightKg.toFixed(1)} lb{prev ? ` (${lb(e.weightKg - prev.weightKg)})` : ""}</span>
                        {e.trainerFeedback && <span className={s.sub} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>“{e.trainerFeedback}”</span>}
                      </div>
                    </Link>
                    <span className="badge b-paid">Reviewed</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
