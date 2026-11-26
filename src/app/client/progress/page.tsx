import { LineChart } from "lucide-react";
import { initials } from "@/components/Logo";
import { dayOf, fmtDay, mondayOf } from "@/lib/dates";
import { loadMe } from "@/app/member/_shared/data";
import { progressList } from "@/app/member/_shared/workout";
import { Empty } from "@/app/member/_shared/ui";
import CheckInForm from "./CheckInForm";
import s from "@/app/member/_shared/app.module.css";

export const metadata = { title: "Progress" };

type Point = { weekStart: string; weightKg: number };

/** Weight trend line chart, drawn to scale. */
function WeightChart({ points }: { points: Point[] }) {
  const W = 300, H = 170, L = 34, R = 290, T = 22, B = 140;
  const ws = points.map((p) => p.weightKg);
  let lo = Math.floor(Math.min(...ws) - 0.3);
  let hi = Math.ceil(Math.max(...ws) + 0.3);
  if (hi - lo < 2) { lo -= 1; hi += 1; }
  const step = hi - lo > 8 ? 2 : 1;
  const y = (w: number) => B - ((w - lo) / (hi - lo)) * (B - T);
  const n = points.length;
  const x = (i: number) => (n === 1 ? (L + R) / 2 : L + 8 + (i * (R - L - 16)) / (n - 1));
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += step) ticks.push(v);
  const pts = points.map((p, i) => `${x(i).toFixed(1)},${y(p.weightKg).toFixed(1)}`);
  const area = n > 1 ? `M${pts[0]} L${pts.slice(1).join(" L")} L${x(n - 1).toFixed(1)},${B} L${x(0).toFixed(1)},${B} Z` : "";
  const labelEvery = n > 6 ? 2 : 1;
  const desc = points.map((p) => `${fmtDay(p.weekStart)} ${p.weightKg.toFixed(1)} lb`).join(", ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Weight per week: ${desc}`}>
      <defs>
        <linearGradient id="wArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C5F82A" stopOpacity=".22" />
          <stop offset="1" stopColor="#C5F82A" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g stroke="#30363D" strokeWidth="1">
        {ticks.map((t) => <line key={t} x1={L} x2={R} y1={y(t)} y2={y(t)} strokeDasharray={t === lo ? undefined : "3 4"} />)}
      </g>
      <g textAnchor="end">
        {ticks.map((t) => <text key={t} x={L - 6} y={y(t) + 3.5}>{t}</text>)}
      </g>
      {area && <path d={area} fill="url(#wArea)" />}
      {n > 1 && <polyline points={pts.join(" ")} fill="none" stroke="#C5F82A" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
      {points.map((p, i) => i === n - 1
        ? <circle key={i} cx={x(i)} cy={y(p.weightKg)} r="5.5" fill="#C5F82A" />
        : <circle key={i} cx={x(i)} cy={y(p.weightKg)} r="3.5" fill="#0E1116" stroke="#C5F82A" strokeWidth="2" />)}
      <g textAnchor="middle">
        {points.map((p, i) => (i % labelEvery === (n - 1) % labelEvery || i === n - 1) && (
          <text key={i} className={s.val} x={x(i)} y={y(p.weightKg) - 9}>{p.weightKg.toFixed(1)}</text>
        ))}
      </g>
      <g textAnchor="middle">
        {points.map((p, i) => (i % labelEvery === (n - 1) % labelEvery) && (
          <text key={i} x={x(i)} y={H - 12}>{fmtDay(p.weekStart)}</text>
        ))}
      </g>
      <text x={L - 6} y={12} textAnchor="end">lb</text>
    </svg>
  );
}

export default async function ClientProgress() {
  const { db, member, trainer, today } = await loadMe("client");
  const entries = await progressList(db, member.id);
  const thisWeek = mondayOf(today);
  const current = entries.find((e) => e.weekStart === thisWeek);
  const first = entries[0];
  const last = entries[entries.length - 1];
  const change = first && last ? Math.round((last.weightKg - first.weightKg) * 10) / 10 : 0;
  const fb = [...entries].reverse().find((e) => e.trainerFeedback);
  const coach = trainer?.first ?? "your coach";
  const recent = entries.slice(-10);
  const goal = member.goal ? member.goal.toLowerCase() : "weekly check-ins";

  return (
    <>
      <header className={s.head}>
        <div><h1>Progress</h1><p>{member.goal ? `Goal: ${goal} · weekly check-ins` : "Weekly check-ins"}</p></div>
      </header>
      <main className="m-body">
        {entries.length === 0 ? (
          <section className="m-card">
            <Empty icon={<LineChart size={22} />} title="No check-ins yet">Add your first check-in below. Your weight trend will start here.</Empty>
          </section>
        ) : (
          <>
            <div className={s.summaryRow}>
              <div className={s.stat}><small>Since {fmtDay(first.weekStart)}</small><strong className={s.v}>{change > 0 ? "+" : change < 0 ? "−" : ""}{Math.abs(change).toFixed(1)} lb</strong></div>
              <div className={s.stat}><small>Check-ins</small><strong>{entries.length}</strong></div>
              <div className={s.stat}><small>Latest</small><strong>{last.weightKg.toFixed(1)} lb</strong></div>
            </div>
            <p className={s.small}>Started at {first.weightKg.toFixed(1)} lb → now {last.weightKg.toFixed(1)} lb.</p>

            <section className={`m-card ${s.chart}`} aria-labelledby="chTitle">
              <div className={s.cardH}><h2 id="chTitle">Weight trend</h2><span className={s.sp} /><span className={s.small}>lb · weekly</span></div>
              <WeightChart points={recent} />
            </section>
          </>
        )}

        {fb ? (
          <section className="m-card" aria-labelledby="fbTitle" style={{ gap: 10 }}>
            <div className={s.from}>
              <span className={`${s.av} ${s.avSm}`} aria-hidden="true">{trainer ? initials(trainer.name) : "CO"}</span>
              <div>
                <b id="fbTitle">{trainer ? `${trainer.first} · latest feedback` : "Latest feedback"}</b>
                <span className={s.small}>On your {fmtDay(fb.weekStart)} check-in{fb.reviewedAt ? ` · ${fmtDay(dayOf(fb.reviewedAt))}` : ""}</span>
              </div>
            </div>
            <blockquote className={s.quote}>{fb.trainerFeedback}</blockquote>
          </section>
        ) : entries.length > 0 ? (
          <section className="m-card"><p className={s.small}>{trainer ? trainer.first : "Your coach"} hasn&apos;t replied yet. Feedback usually comes within a day.</p></section>
        ) : null}

        <section className="m-card" id="checkin" aria-labelledby="formTitle" style={{ gap: 12 }}>
          <div className={s.cardH}>
            <h2 id="formTitle">{current ? "This week's check-in" : "Add this week's check-in"}</h2><span className={s.sp} />
            {current ? <span className="badge b-paid">Sent · {current.weightKg.toFixed(1)} lb</span> : <span className="badge b-pend">Due</span>}
          </div>
          {current && <p className={s.small}>You already checked in this week. Sending again updates it.</p>}
          <CheckInForm coach={coach} placeholder={last ? last.weightKg.toFixed(1) : "70.0"} already={!!current} />
        </section>
      </main>
    </>
  );
}
