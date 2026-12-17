import MobileChoice from "@/components/MobileChoice";
import Link from "next/link";
import { Search, SearchX } from "lucide-react";
import { getDb } from "@/db";
import { getToday } from "@/lib/clock";
import { fmtDay, fmtMoney } from "@/lib/dates";
import { refreshFeeStatuses } from "@/lib/fees";
import { requireRole } from "@/lib/session";
import { initials } from "@/components/Logo";
import { diffDays } from "@/lib/dates";
import { feeState, listMembers, listTrainers, packagesWithCounts, type MemberRow } from "../_lib/queries";
import { FeeBadge, TypeBadge, fmtPhone } from "../_lib/ui";
import s from "../_lib/owner.module.css";
import AddMemberDrawer from "./AddMemberDrawer";
import { QuickRow } from "../_lib/QuickView";
import Pager, { paginate } from "@/components/Pager";

export const dynamic = "force-dynamic";

/** Joined in the last 30 days (demo clock). */
const isNew = (m: { joiningDate: string }, today: string) => { const d = diffDays(m.joiningDate, today); return d >= 0 && d <= 30; };
export const metadata = { title: "Members" };

const FILTERS = ["all", "new", "offline", "online", "pt", "overdue"] as const;
type Filter = (typeof FILTERS)[number];
const LABEL: Record<Filter, string> = { all: "All", new: "New", offline: "In-gym", online: "Online", pt: "PT", overdue: "Overdue" };

function matches(f: Filter, m: MemberRow, today: string): boolean {
  switch (f) {
    case "new": return isNew(m, today);
    case "offline": return m.type === "offline";
    case "online": return m.type === "online";
    case "pt": return m.hasPt;
    case "overdue": return m.open?.status === "overdue";
    default: return true;
  }
}

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ q?: string; f?: string; add?: string; new?: string; page?: string }> }) {
  await requireRole("owner");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const f: Filter = (FILTERS as readonly string[]).includes(sp.f ?? "") ? (sp.f as Filter) : "all";
  const db = await getDb();
  const today = await getToday(db);
  await refreshFeeStatuses(db, today);

  const [all, pkgs, trainers] = await Promise.all([listMembers(db), packagesWithCounts(db), listTrainers(db)]);

  // New members (joined in the last 30 days) first, newest on top; everyone else by name.
  all.sort((a, b) => {
    const na = isNew(a, today), nb = isNew(b, today);
    if (na !== nb) return na ? -1 : 1;
    return na ? b.joiningDate.localeCompare(a.joiningDate) : a.name.localeCompare(b.name);
  });
  const ql = q.toLowerCase();
  const qDigits = q.replace(/\D/g, "").replace(/^0/, "");
  const searched = all.filter((m) =>
    !q || m.name.toLowerCase().includes(ql) || m.email.toLowerCase().includes(ql) || (qDigits.length >= 3 && (m.phone ?? "").replace(/\D/g, "").includes(qDigits)),
  );
  const fullList = searched.filter((m) => matches(f, m, today));
  const PAGE = 15;
  const { page, rows: list } = paginate(fullList, sp.page, PAGE);
  const counts = Object.fromEntries(FILTERS.map((k) => [k, searched.filter((m) => matches(k, m, today)).length])) as Record<Filter, number>;
  const offline = all.filter((m) => m.type === "offline").length;
  const newId = Number(sp.new) || null;

  const href = (next: { q?: string; f?: Filter; page?: number }) => {
    const p = new URLSearchParams();
    const nq = next.q ?? q;
    const nf = next.f ?? f;
    if (nq) p.set("q", nq);
    if (nf !== "all") p.set("f", nf);
    if (next.page && next.page > 1) p.set("page", String(next.page));
    const str = p.toString();
    return `/owner/members${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Members</h1>
          <p>{all.length} members · {offline} offline, {all.length - offline} online, {all.filter((m) => m.hasPt).length} on PT</p>
        </div>
        <span className="sp" />
        <form action="/owner/members" className={s.search} role="search">
          <Search size={17} aria-hidden="true" />
          <label htmlFor="members-q" className="sr-only">Search name, phone or email</label>
          <input id="members-q" name="q" type="search" defaultValue={q} placeholder="Search name or phone…" autoComplete="off" />
          {f !== "all" && <input type="hidden" name="f" value={f} />}
        </form>
        <AddMemberDrawer
          today={today}
          initialOpen={sp.add === "1"}
          packages={pkgs.map((p) => ({ id: p.id, name: p.name, months: p.months, price: p.price, isOnline: p.isOnline }))}
          trainers={trainers.map((t) => ({ id: t.id, name: t.name, specialty: t.specialty }))}
        />
      </div>

      <section className="panel" aria-labelledby="list-title">
        <div className="panel-h">
          <h2 id="list-title">{q ? `Results for “${q}”` : f === "all" ? "All members" : `${LABEL[f]} members`}</h2>
          {q && <Link className="link" href={href({ q: "" })}>Clear search</Link>}
          <span className="sp" />
          <MobileChoice label="Filter members" value={f} options={FILTERS.map((k) => ({ value: k, label: LABEL[k], count: counts[k], href: href({ f: k }) }))} />
          <nav className="chips hide-m" aria-label="Filter members">
            {FILTERS.map((k) => (
              <Link key={k} href={href({ f: k })} className={`chip${f === k ? " on" : ""}`} aria-current={f === k ? "page" : undefined}>
                {LABEL[k]} <span className={s.n}>{counts[k]}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="panel-b tablewrap">
          {fullList.length === 0 ? (
            <div className={s.empty}>
              <SearchX size={22} />
              <b>No members match</b>
              {all.length === 0 ? "Add your first member to get started." : "Try another name, number or filter."}
              {(q || f !== "all") && <Link className="link" href="/owner/members">Show all members</Link>}
            </div>
          ) : (
            <table className="tbl">
              <thead>
                <tr><th>Member</th><th>Type</th><th>Package</th><th>Joined</th><th>Next due</th><th>Fee status</th><th>PT trainer</th></tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <QuickRow key={m.id} memberId={m.id} className={m.id === newId ? s.rowNew : undefined}>
                    <td data-label="Member">
                      <div className="person">
                        <div className="av">{initials(m.name)}</div>
                        <div>
                          <b><Link className={s.personLink} href={`/owner/members/${m.id}`}>{m.name}</Link>{isNew(m, today) && <span className="badge b-volt" style={{ marginLeft: 6, verticalAlign: 1 }}>New</span>}</b>
                          <span className="num">{fmtPhone(m.phone)}</span>
                        </div>
                      </div>
                    </td>
                    <td data-label="Type"><TypeBadge type={m.type} /></td>
                    <td data-label="Package">{m.packageName}<span className={`${s.sub} num`}>{fmtMoney(m.feeAmount)}</span></td>
                    <td data-label="Joined" className="num">{fmtDay(m.joiningDate)}</td>
                    <td data-label="Next due" className="num">{fmtDay(m.open?.dueDate ?? m.nextDueDate)}</td>
                    <td data-label="Fee status"><FeeBadge state={feeState(m.open, today)} frozen={m.status === "frozen"} /></td>
                    <td data-label="PT trainer">
                      {m.hasPt && m.trainerName ? <b>{m.trainerName.split(" ")[0]}</b>
                        : m.trainerName ? <span className={s.sub}>Coach: {m.trainerName.split(" ")[0]}</span>
                        : <span className={s.sub}>—</span>}
                    </td>
                  </QuickRow>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <Pager page={page} pageSize={PAGE} total={fullList.length} href={(n) => href({ page: n })} label={fullList.length === all.length ? "members" : `members (of ${all.length})`} />
      </section>
    </>
  );
}
