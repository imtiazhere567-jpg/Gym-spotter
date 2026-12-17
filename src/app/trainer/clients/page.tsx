import MobileChoice from "@/components/MobileChoice";
import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";
import { getDb } from "@/db";
import { getNow } from "@/lib/clock";
import { dayOf, fmtDay } from "@/lib/dates";
import { initials } from "@/components/Logo";
import { fmtWhen, getTrainerCtx, listClients } from "../_lib/data";
import s from "../_lib/trainer.module.css";

export const metadata = { title: "Clients" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pt", label: "PT" },
  { key: "online", label: "Online" },
] as const;

export default async function TrainerClients({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f } = await searchParams;
  const filter = f === "pt" || f === "online" ? f : "all";
  const db = await getDb();
  const { trainer } = await getTrainerCtx(db);
  const now = await getNow(db);
  const today = dayOf(now);
  const all = await listClients(db, trainer.id, today, now);
  const list = all.filter((c) => (filter === "pt" ? c.member.hasPt : filter === "online" ? c.member.type === "online" : true));
  const count = (k: string) => (k === "pt" ? all.filter((c) => c.member.hasPt).length : k === "online" ? all.filter((c) => c.member.type === "online").length : all.length);

  return (
    <>
      <header className="m-top">
        <div className={s.head}><div><small>{all.length} {all.length === 1 ? "person" : "people"} you coach</small><h1>Clients</h1></div></div>
      </header>
      <main className="m-body">
        <MobileChoice label="Filter clients" value={filter} options={FILTERS.map((x) => ({ value: x.key, label: x.label, count: count(x.key), href: x.key === "all" ? "/trainer/clients" : `/trainer/clients?f=${x.key}` }))} />
        <nav className="chips hide-m" aria-label="Filter clients">
          {FILTERS.map((x) => (
            <Link key={x.key} href={x.key === "all" ? "/trainer/clients" : `/trainer/clients?f=${x.key}`}
              className={`chip ${filter === x.key ? "on" : ""}`} aria-current={filter === x.key ? "page" : undefined}>
              {x.label} · {count(x.key)}
            </Link>
          ))}
        </nav>

        <section className="m-card" aria-label="Client list">
          {list.length === 0 ? (
            <div className={s.empty}>
              <Users size={22} />
              <b>{filter === "online" ? "No online clients yet" : filter === "pt" ? "No PT clients yet" : "No clients yet"}</b>
              <span>When the owner assigns members to you, they will show up here.</span>
            </div>
          ) : (
            <ul className={s.list}>
              {list.map((c) => {
                const online = c.member.type === "online";
                const sub = online
                  ? c.lastCheckin ? `Last check-in ${fmtDay(dayOf(c.lastCheckin.createdAt))}` : "No check-ins yet"
                  : c.nextSession ? `Next PT ${fmtWhen(c.nextSession, today)}` : "No session booked";
                return (
                  <li key={c.member.id}>
                    <Link className={s.rowLink} href={`/trainer/clients/${c.member.id}`}>
                      <div className="av" aria-hidden="true">{initials(c.name)}</div>
                      <div style={{ minWidth: 0 }}>
                        <b>{c.name}</b>
                        <span className={s.sub}>{online ? "Online" : "PT"} · {c.pkgName}</span>
                        <span className={s.sub}>{sub}{c.toReview ? " · check-in to review" : ""}</span>
                      </div>
                      <span className={s.right}>
                        <span className={`badge ${c.fee.cls}`}>{c.fee.label}</span>
                        <ChevronRight size={16} className="m-muted" aria-hidden="true" />
                      </span>
                    </Link>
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
