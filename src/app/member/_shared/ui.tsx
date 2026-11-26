import { LogOut, Play } from "lucide-react";
import { logoutAction } from "@/app/login/actions";
import s from "./app.module.css";

/** Small logout button for the app header. */
export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <button type="submit" className={s.iconbtn} aria-label="Log out" title="Log out">
        <LogOut size={18} strokeWidth={1.75} />
      </button>
    </form>
  );
}

/** Days-left ring. share = days left / days in the billing cycle. */
export function FeeRing({ daysLeft, cycleDays }: { daysLeft: number; cycleDays: number }) {
  const C = 2 * Math.PI * 36;
  const overdue = daysLeft < 0;
  const share = overdue ? 1 : Math.min(Math.max(daysLeft / cycleDays, 0), 1);
  const color = overdue ? "#F87171" : daysLeft <= 7 ? "#FBBF24" : "#C5F82A";
  const n = Math.abs(daysLeft);
  return (
    <div className={s.ring} role="img" aria-label={overdue ? `${n} days overdue` : `${n} days left until next fee`}>
      <svg viewBox="0 0 84 84" aria-hidden="true">
        <circle cx="42" cy="42" r="36" fill="none" stroke="#30363D" strokeWidth="8" />
        <circle cx="42" cy="42" r="36" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={C.toFixed(2)} strokeDashoffset={(C * (1 - share)).toFixed(2)} />
      </svg>
      <div className={s.c}>
        <strong>{n}</strong>
        <small>{overdue ? "days late" : n === 1 ? "day left" : "days left"}</small>
      </div>
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className={s.empty}>
      <span className={s.ic}>{icon}</span>
      <b>{title}</b>
      {children && <span>{children}</span>}
    </div>
  );
}

/* ---------- Video cards (client app) ---------- */

const ARTS: Record<string, { c: string; motif: React.ReactNode }> = {
  chest: {
    c: "#C5F82A",
    motif: (<><rect x="52" y="47" width="56" height="6" rx="3" /><rect x="40" y="36" width="10" height="28" rx="3" /><rect x="110" y="36" width="10" height="28" rx="3" /><rect x="32" y="41" width="6" height="18" rx="2" /><rect x="122" y="41" width="6" height="18" rx="2" /></>),
  },
  legs: { c: "#2563EB", motif: (<><path d="M60 70 L80 40 L100 70" fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /><circle cx="80" cy="28" r="8" /></>) },
  cardio: { c: "#F59E0B", motif: <polyline points="30,52 58,52 68,34 80,70 92,44 100,52 130,52" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /> },
  mobility: { c: "#94A3B8", motif: (<><path d="M44 66 C 60 20, 100 20, 116 66" fill="none" strokeWidth="6" strokeLinecap="round" /><circle cx="80" cy="30" r="7" /></>) },
  advanced: { c: "#F87171", motif: (<><path d="M50 66 L80 30 L110 66" fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /><rect x="70" y="56" width="20" height="14" rx="3" /></>) },
};

function artFor(category: string) {
  const c = category.toLowerCase();
  if (c.includes("chest")) return ARTS.chest;
  if (c.includes("leg")) return ARTS.legs;
  if (c.includes("cardio")) return ARTS.cardio;
  if (c.includes("advanced")) return ARTS.advanced;
  return ARTS.mobility;
}

export function fmtDuration(sec: number) {
  const m = Math.floor(sec / 60);
  return `${m}:${String(sec % 60).padStart(2, "0")}`;
}

const LEVEL: Record<string, { label: string; cls: string }> = {
  beginner: { label: "Beginner", cls: s.lvBeg },
  intermediate: { label: "Intermediate", cls: s.lvInt },
  advanced: { label: "Advanced", cls: s.lvAdv },
};

export type VideoCardData = { id: number; title: string; url: string; level: string; durationSec: number; category: string };

export function VideoCard({ v, by }: { v: VideoCardData; by?: string }) {
  const a = artFor(v.category);
  const lv = LEVEL[v.level] ?? LEVEL.beginner;
  return (
    <a className={s.vc} href={v.url} target="_blank" rel="noopener noreferrer"
      aria-label={`${v.title}, ${fmtDuration(v.durationSec)}, ${lv.label}. Opens in a new tab`}>
      <span className={s.thumb}>
        <svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="140" cy="10" r="46" fill={a.c} opacity=".16" />
          <path d="M-10 100 L60 0 L72 0 L2 100 Z" fill={a.c} opacity=".08" />
          <g fill={a.c} stroke={a.c} opacity=".9" transform="translate(16 4) scale(.85)">{a.motif}</g>
        </svg>
        {by && <span className={s.by}>{by}</span>}
        <span className={s.play}><Play size={14} /></span>
        <span className={s.dur}>{fmtDuration(v.durationSec)}</span>
      </span>
      <b>{v.title}</b>
      <span className={s.vmeta}><i className={`${s.lv} ${lv.cls}`} />{lv.label}{v.category.toLowerCase() !== lv.label.toLowerCase() ? ` · ${v.category}` : ""}</span>
    </a>
  );
}
