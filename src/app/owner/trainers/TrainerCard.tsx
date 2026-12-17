"use client";
import MobileChoice from "@/components/MobileChoice";
import { useEffect, useState } from "react";
import { CalendarDays, ChevronRight, Dumbbell, Mail, MonitorSmartphone, Phone, Sparkles, X } from "lucide-react";
import { initials } from "@/components/Logo";
import { useQuickView } from "../_lib/QuickView";
import s from "./trainers.module.css";

type Client = { memberId: number; name: string; line: string; extra: string; flag?: boolean };
export type TrainerDetail = {
  id: number; name: string; specialty: string; bio: string | null; email: string; phone: string;
  stats: { pt: number; online: number; today: number; week: number; attendance: number | null };
  next: { when: string; member: string } | null;
  ptClients: Client[]; onlineClients: Client[];
  week: { day: string; label: string; isToday: boolean; sessions: { id: number; memberId: number; member: string; time: string; focus: string | null; status: string }[] }[];
};

const STATUS: Record<string, [string, string]> = { done: ["Done", "b-paid"], missed: ["Missed", "b-over"], scheduled: ["Upcoming", "b-muted"] };

/** Premium trainer card. Clicking it opens a side panel with the trainer's clients and week. */
export default function TrainerCard({ t }: { t: TrainerDetail }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"pt" | "online" | "week">("pt");
  const quick = useQuickView();
  const load = Math.min(100, Math.round((t.stats.week / 20) * 100));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".qv")) setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" className={s.card} onClick={() => setOpen(true)} aria-label={`${t.name}: open clients and schedule`}>
        <div className={s.band}>
          <span className={s.av}>{initials(t.name)}</span>
          <div className={s.who}>
            <h2>{t.name}</h2>
            <span className={s.spec}><Sparkles size={12} />{t.specialty}</span>
          </div>
          {t.stats.attendance !== null && <span className={s.att} title="Attendance, last 4 weeks"><b className="num">{t.stats.attendance}%</b><small>attendance</small></span>}
        </div>
        <div className={s.body}>
          {t.bio && <p className={s.bio}>{t.bio}</p>}
          <dl className={s.stats}>
            <div><dt><Dumbbell size={13} />PT clients</dt><dd className="num">{t.stats.pt}</dd></div>
            <div><dt><MonitorSmartphone size={13} />Online</dt><dd className="num">{t.stats.online}</dd></div>
            <div><dt><CalendarDays size={13} />Today</dt><dd className="num">{t.stats.today}</dd></div>
          </dl>
          <div className={s.loadRow}>
            <span>This week <b className="num">{t.stats.week}</b> sessions</span>
            <span className={s.loadBar} aria-hidden="true"><i style={{ width: `${load}%` }} /></span>
          </div>
          <div className={s.next}>
            {t.next ? <><span className={s.dot} />Next: <b>{t.next.when}</b> with {t.next.member}</> : <>No more sessions this week</>}
          </div>
        </div>
        <div className={s.foot}>
          <span><Phone size={13} />{t.phone}</span>
          <span className={s.view}>View clients <ChevronRight size={15} /></span>
        </div>
      </button>

      {open && (
        <>
          <div className={s.scrim} onClick={() => setOpen(false)} />
          <aside className={s.drawer} role="dialog" aria-modal="true" aria-labelledby={`tr-${t.id}`}>
            <header className={s.dHead}>
              <span className={s.av}>{initials(t.name)}</span>
              <div className={s.who}>
                <h2 id={`tr-${t.id}`}>{t.name}</h2>
                <span className={s.spec}><Sparkles size={12} />{t.specialty}</span>
              </div>
              <button type="button" className={s.x} onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
            </header>
            <div className={s.dStats}>
              <div><b className="num">{t.stats.pt}</b><span>PT clients</span></div>
              <div><b className="num">{t.stats.online}</b><span>Online clients</span></div>
              <div><b className="num">{t.stats.week}</b><span>Sessions this week</span></div>
              <div><b className="num">{t.stats.attendance === null ? "—" : `${t.stats.attendance}%`}</b><span>Attendance</span></div>
            </div>
            <div className={s.dContact}>
              <span><Phone size={14} />{t.phone}</span>
              <span><Mail size={14} />{t.email}</span>
            </div>
            <MobileChoice label="Trainer details" value={tab} onChange={(v) => setTab(v as typeof tab)} options={[{ value: "pt", label: "PT clients", count: t.ptClients.length }, { value: "online", label: "Online clients", count: t.onlineClients.length }, { value: "week", label: "This week" }]} />
            <nav className={`${s.tabs} hide-m`} role="tablist" aria-label="Trainer details">
              {([["pt", `PT clients (${t.ptClients.length})`], ["online", `Online clients (${t.onlineClients.length})`], ["week", "This week"]] as const).map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? s.tabOn : ""} onClick={() => setTab(k)}>{l}</button>
              ))}
            </nav>
            <div className={s.dBody}>
              {tab !== "week" && (() => {
                const rows = tab === "pt" ? t.ptClients : t.onlineClients;
                if (!rows.length) return <p className={s.empty}>{tab === "pt" ? "No PT clients yet." : "No online clients yet."}</p>;
                return (
                  <ul className={s.clients}>
                    {rows.map((c) => (
                      <li key={c.memberId}>
                        <button type="button" onClick={() => quick({ kind: "member", memberId: c.memberId })}>
                          <span className="av">{initials(c.name)}</span>
                          <span className={s.cMain}><b>{c.name}</b><small>{c.line}</small></span>
                          {c.extra && <span className={`badge ${c.flag ? "b-pend" : "b-muted"}`}>{c.extra}</span>}
                          <ChevronRight size={16} className={s.chev} />
                        </button>
                      </li>
                    ))}
                  </ul>
                );
              })()}
              {tab === "week" && (
                <div className={s.weekList}>
                  {t.week.map((d) => (
                    <div key={d.day} className={`${s.wDay} ${d.isToday ? s.wToday : ""}`}>
                      <div className={s.wHead}><b>{d.label}</b>{d.isToday && <span className="badge b-volt">Today</span>}<span className="muted">{d.sessions.length ? `${d.sessions.length} session${d.sessions.length === 1 ? "" : "s"}` : "Rest day"}</span></div>
                      {d.sessions.map((x) => (
                        <button key={x.id} type="button" className={s.wSess} onClick={() => quick({ kind: "member", memberId: x.memberId, sessionId: x.id })}>
                          <span className="num">{x.time}</span>
                          <b>{x.member}</b>
                          <small>{x.focus ?? ""}</small>
                          <span className={`badge ${STATUS[x.status]?.[1] ?? "b-muted"}`}>{STATUS[x.status]?.[0] ?? x.status}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
}
