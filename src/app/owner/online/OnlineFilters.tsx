"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, ClipboardCheck, ClipboardList, Clock, Scale, Search, User, UserX, Users, Wallet, X } from "lucide-react";
import Dropdown from "@/components/Dropdown";

/** Search + filters for the online clients table. Everything applies instantly (URL params). */
export default function OnlineFilters({ q, coach, fee, plan, checkin, coaches }: { q: string; coach: string; fee: string; plan: string; checkin: string; coaches: string[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(q);
  const go = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: text, coach, fee, plan, checkin, ...over })) if (v) p.set(k, v);
    const s = p.toString();
    start(() => router.push(`/owner/online${s ? `?${s}` : ""}`, { scroll: false }));
  };
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => go({ q: text }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const any = q || coach || fee || plan || checkin;

  return (
    <div className={`filters${pending ? " is-busy" : ""}`} aria-label="Filter online clients">
      <label className="filter-search" htmlFor="oq">
        <Search size={15} aria-hidden="true" />
        <span className="sr-only">Search clients</span>
        <input id="oq" type="search" placeholder="Search name, email or goal…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      </label>
      <Dropdown label="Coach" value={coach} onChange={(v) => go({ coach: v })} options={[
        { value: "", label: "All coaches", icon: <Users size={16} /> },
        ...coaches.map((c) => ({ value: c, label: c, icon: <User size={16} /> })),
        { value: "none", label: "No coach", icon: <UserX size={16} /> },
      ]} />
      <Dropdown label="Fee" value={fee} onChange={(v) => go({ fee: v })} options={[
        { value: "", label: "Any fee status", icon: <Wallet size={16} /> },
        { value: "paid", label: "Paid up", icon: <CheckCircle2 size={16} /> },
        { value: "soon", label: "Due in 3 days", icon: <Clock size={16} /> },
        { value: "overdue", label: "Overdue", icon: <AlertTriangle size={16} /> },
      ]} />
      <Dropdown label="Plan" value={plan} onChange={(v) => go({ plan: v })} options={[
        { value: "", label: "Any plan status", icon: <ClipboardList size={16} /> },
        { value: "yes", label: "Plan ready", icon: <ClipboardCheck size={16} /> },
        { value: "no", label: "Needs a plan", icon: <ClipboardList size={16} /> },
      ]} />
      <Dropdown label="Check-in" value={checkin} onChange={(v) => go({ checkin: v })} options={[
        { value: "", label: "Any check-in", icon: <Scale size={16} /> },
        { value: "review", label: "Awaiting review", icon: <Clock size={16} /> },
        { value: "none", label: "No check-in yet", icon: <X size={16} /> },
      ]} />
      {any && <button type="button" className="btn btn-s btn-sm" onClick={() => { setText(""); go({ q: "", coach: "", fee: "", plan: "", checkin: "" }); }}><X size={14} />Clear</button>}
    </div>
  );
}
