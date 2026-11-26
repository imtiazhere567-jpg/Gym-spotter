"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownAZ, ArrowDownWideNarrow, CalendarClock, Layers, Package, Search, X } from "lucide-react";
import Dropdown from "@/components/Dropdown";

/** Filters for "Fees needing action" on the dashboard: search as you type, plan and sort apply instantly. */
export default function DashFeeFilters({ tab, fq, fpkg, fsort, plans }: { tab: string; fq: string; fpkg: string; fsort: string; plans: string[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(fq);
  const go = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    const merged = { tab: tab === "overdue" ? "" : tab, fq: text, fpkg, fsort: fsort === "due" ? "" : fsort, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const qs = p.toString();
    start(() => router.push(`/owner${qs ? `?${qs}` : ""}#fees-title`, { scroll: false }));
  };
  useEffect(() => {
    if (text === fq) return;
    const t = setTimeout(() => go({ fq: text }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <div className={`filters${pending ? " is-busy" : ""}`} aria-label="Filter fees">
      <label className="filter-search" htmlFor="fq">
        <Search size={15} aria-hidden="true" />
        <span className="sr-only">Search member</span>
        <input id="fq" type="search" placeholder="Search member…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      </label>
      <Dropdown label="Plan" value={fpkg} onChange={(v) => go({ fpkg: v })} options={[
        { value: "", label: "All plans", icon: <Layers size={16} /> },
        ...plans.map((p) => ({ value: p, label: p, icon: <Package size={16} /> })),
      ]} />
      <Dropdown label="Sort" value={fsort} onChange={(v) => go({ fsort: v === "due" ? "" : v })} options={[
        { value: "due", label: "Oldest due first", icon: <CalendarClock size={16} /> },
        { value: "amount", label: "Highest amount", icon: <ArrowDownWideNarrow size={16} /> },
        { value: "name", label: "Name A–Z", icon: <ArrowDownAZ size={16} /> },
      ]} />
      {(fq || fpkg || fsort !== "due") && <button type="button" className="btn btn-s btn-sm" onClick={() => { setText(""); go({ fq: "", fpkg: "", fsort: "" }); }}><X size={14} />Clear</button>}
      <span className="muted" style={{ fontSize: 12, marginLeft: "auto" }}>Click a row for member details</span>
    </div>
  );
}
