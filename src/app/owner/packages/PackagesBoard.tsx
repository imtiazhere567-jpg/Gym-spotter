"use client";
import MobileChoice from "@/components/MobileChoice";
import { useMemo, useState } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, CalendarDays, Check, Dumbbell, Layers, MonitorSmartphone, Package, Pencil, Plus, Search, Users, Wallet, X } from "lucide-react";
import Dropdown from "@/components/Dropdown";
import { fmtMoney } from "@/lib/dates";
import { useQuickView } from "../_lib/QuickView";
import PackageDrawer, { type Pkg } from "./PackageDrawer";
import s from "./packages.module.css";

type Row = Pkg & { months: number; members: number };
const money = (n: number) => fmtMoney(n);
const PERIOD: Record<string, string> = { monthly: "month", quarterly: "3 months", yearly: "year" };
const FEATURES = {
  gym: ["Full gym floor access", "WhatsApp fee reminders + invoice link", "Personal training available"],
  online: ["Spotter app: videos & weekly plan", "Coach reviews weekly check-ins", "Diet and meal reminders"],
};

export default function PackagesBoard({ pkgs }: { pkgs: Row[] }) {
  const [type, setType] = useState<"" | "gym" | "online">("");
  const [dur, setDur] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("default");
  const [drawer, setDrawer] = useState<{ pkg: Pkg | null } | null>(null);
  const quick = useQuickView();

  const totalMembers = pkgs.reduce((n, p) => n + p.members, 0);
  const mrr = pkgs.reduce((n, p) => n + (p.members * p.price) / p.months, 0);
  const monthlyBase = (online: boolean) => pkgs.find((p) => p.isOnline === online && p.months === 1)?.price;

  const shown = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const list = pkgs.filter((p) => (!type || (type === "online" ? p.isOnline : !p.isOnline)) && (!dur || p.duration === dur) && (!ql || p.name.toLowerCase().includes(ql)));
    if (sort === "low") list.sort((a, b) => a.price / a.months - b.price / b.months);
    if (sort === "high") list.sort((a, b) => b.price / b.months - a.price / a.months);
    if (sort === "members") list.sort((a, b) => b.members - a.members);
    return list;
  }, [pkgs, type, dur, q, sort]);

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Packages</h1>
          <p>Membership plans members sign up for. Fees are billed per period, in advance.</p>
        </div>
        <span className="sp" />
        <button type="button" className="btn btn-p" onClick={() => setDrawer({ pkg: null })}><Plus size={17} />Add package</button>
      </div>

      <section className={s.stats} aria-label="Package totals">
        <button type="button" className={`${s.stat} ${s.hero}`} onClick={() => { setType(""); setDur(""); setQ(""); setSort("default"); }}><Package size={18} /><b className="num">{pkgs.length}</b><span>packages</span><em>Show all</em></button>
        <button type="button" className={s.stat} onClick={() => quick({ kind: "list", list: "members", page: 1, q: "" })}><Users size={18} /><b className="num">{totalMembers}</b><span>members signed up</span><em>View</em></button>
        <button type="button" className={s.stat} onClick={() => quick({ kind: "list", list: "collected", page: 1, q: "" })}><Wallet size={18} /><b className="num">{money(mrr)}</b><span>monthly revenue (est.)</span><em>Payments</em></button>
        <button type="button" className={`${s.stat} ${type === "online" ? s.statOn : ""}`} onClick={() => setType(type === "online" ? "" : "online")}><MonitorSmartphone size={18} /><b className="num">{pkgs.filter((p) => p.isOnline).reduce((n, p) => n + p.members, 0)}</b><span>on online plans</span><em>Filter</em></button>
      </section>

      <section className="panel">
        <div className={s.toolbar}>
          <MobileChoice className={s.segM} label="Package type" value={type} onChange={(v) => setType(v as typeof type)} options={([["", "All packages"], ["gym", "In-gym"], ["online", "Online"]] as const).map(([k, l]) => ({ value: k, label: l, count: k === "" ? pkgs.length : pkgs.filter((p) => (k === "online" ? p.isOnline : !p.isOnline)).length }))} />
          <div className={`${s.seg} hide-m`} role="tablist" aria-label="Package type">
            {([["", "All", Layers], ["gym", "In-gym", Dumbbell], ["online", "Online", MonitorSmartphone]] as const).map(([k, l, Icon]) => (
              <button key={k} type="button" role="tab" aria-selected={type === k} className={type === k ? s.segOn : ""} onClick={() => setType(k)}>
                <Icon size={15} />{l}<span>{k === "" ? pkgs.length : pkgs.filter((p) => (k === "online" ? p.isOnline : !p.isOnline)).length}</span>
              </button>
            ))}
          </div>
          <label className="filter-search" htmlFor="pq">
            <Search size={15} aria-hidden="true" /><span className="sr-only">Search packages</span>
            <input id="pq" type="search" placeholder="Search packages…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
          </label>
          <Dropdown label="Duration" value={dur} onChange={setDur} options={[
            { value: "", label: "Any duration", icon: <CalendarDays size={16} /> },
            { value: "monthly", label: "Monthly", hint: "1 month", icon: <CalendarDays size={16} /> },
            { value: "quarterly", label: "Quarterly", hint: "3 months", icon: <CalendarDays size={16} /> },
            { value: "yearly", label: "Yearly", hint: "12 months", icon: <CalendarDays size={16} /> },
          ]} />
          <Dropdown label="Sort" value={sort} onChange={setSort} options={[
            { value: "default", label: "Default order", icon: <Layers size={16} /> },
            { value: "low", label: "Cheapest per month", icon: <ArrowUpNarrowWide size={16} /> },
            { value: "high", label: "Priciest per month", icon: <ArrowDownWideNarrow size={16} /> },
            { value: "members", label: "Most members", icon: <Users size={16} /> },
          ]} />
          {(type || dur || q || sort !== "default") && <button type="button" className="btn btn-s btn-sm" onClick={() => { setType(""); setDur(""); setQ(""); setSort("default"); }}><X size={14} />Clear</button>}
        </div>

        <div className="panel-b">
          {shown.length === 0 ? (
            <div className={s.empty}><Package size={26} /><b>No packages match</b><span>{pkgs.length ? "Try another filter." : "Add your first package, e.g. Monthly at $60."}</span></div>
          ) : (
            <ul className={s.grid}>
              {shown.map((p) => {
                const perMonth = p.price / p.months;
                const base = monthlyBase(p.isOnline);
                const save = base && p.months > 1 ? Math.round((1 - perMonth / base) * 100) : 0;
                const share = totalMembers ? Math.round((p.members / totalMembers) * 100) : 0;
                const popular = p.members > 0 && p.members === Math.max(...pkgs.map((x) => x.members));
                return (
                  <li key={p.id} className={`${s.card} ${popular ? s.popular : ""}`}>
                    {popular && <span className={s.ribbon}>Most popular</span>}
                    <div className={s.cHead}>
                      <span className={`${s.type} ${p.isOnline ? s.typeOnline : ""}`}>{p.isOnline ? <MonitorSmartphone size={13} /> : <Dumbbell size={13} />}{p.isOnline ? "Online coaching" : "In-gym"}</span>
                      <h2>{p.name}</h2>
                      <div className={s.price}><b className="num">{money(p.price)}</b><span>/ {PERIOD[p.duration]}</span></div>
                      <div className={s.perMonth}>
                        {p.months > 1 ? <>{money(perMonth)} per month{save > 0 && <em>Save {save}%</em>}</> : <>Billed every month</>}
                      </div>
                    </div>
                    <ul className={s.features}>
                      {FEATURES[p.isOnline ? "online" : "gym"].map((f) => <li key={f}><Check size={14} />{f}</li>)}
                    </ul>
                    <button type="button" className={s.members} onClick={() => quick({ kind: "list", list: `package:${p.id}`, page: 1, q: "" })} disabled={!p.members}>
                      <span><Users size={14} /><b className="num">{p.members}</b> member{p.members === 1 ? "" : "s"}</span>
                      <span className={s.share} aria-hidden="true"><i style={{ width: `${share}%` }} /></span>
                      <span className="num">{share}%</span>
                    </button>
                    <div className={s.cFoot}>
                      <button type="button" className="btn btn-s btn-sm" onClick={() => setDrawer({ pkg: { id: p.id, name: p.name, duration: p.duration, price: p.price, isOnline: p.isOnline } })}><Pencil size={13} />Edit</button>
                      <button type="button" className="btn btn-ink btn-sm" onClick={() => quick({ kind: "list", list: `package:${p.id}`, page: 1, q: "" })} disabled={!p.members}>View members</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {drawer && <PackageDrawer pkg={drawer.pkg} onClose={() => setDrawer(null)} />}
    </>
  );
}
