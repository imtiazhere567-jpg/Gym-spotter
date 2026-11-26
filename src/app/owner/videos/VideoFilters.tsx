"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownAZ, BarChart3, Clock, Dumbbell, Flame, Layers, Search, Sparkles, Users, X } from "lucide-react";
import Dropdown from "@/components/Dropdown";

/** Search + level / usage / sort for the video library. Applies instantly. */
export default function VideoFilters({ q, level, use, sort, base }: { q: string; level: string; use: string; sort: string; base: Record<string, string> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(q);
  const go = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...base, q: text, level, use, sort: sort === "newest" ? "" : sort, ...over })) if (v) p.set(k, v);
    const s = p.toString();
    start(() => router.push(`/owner/videos${s ? `?${s}` : ""}`, { scroll: false }));
  };
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => go({ q: text }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <div className={`filters${pending ? " is-busy" : ""}`} aria-label="Filter videos">
      <label className="filter-search" htmlFor="vq">
        <Search size={15} aria-hidden="true" />
        <span className="sr-only">Search videos</span>
        <input id="vq" type="search" placeholder="Search videos…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      </label>
      <Dropdown label="Level" value={level} onChange={(v) => go({ level: v })} options={[
        { value: "", label: "All levels", icon: <BarChart3 size={16} /> },
        { value: "beginner", label: "Beginner", icon: <Sparkles size={16} /> },
        { value: "intermediate", label: "Intermediate", icon: <Dumbbell size={16} /> },
        { value: "advanced", label: "Advanced", icon: <Flame size={16} /> },
      ]} />
      <Dropdown label="Usage" value={use} onChange={(v) => go({ use: v })} options={[
        { value: "", label: "Any usage", icon: <Layers size={16} /> },
        { value: "assigned", label: "Assigned to clients", icon: <Users size={16} /> },
        { value: "workouts", label: "In workouts", icon: <Dumbbell size={16} /> },
        { value: "unused", label: "Not used yet", icon: <X size={16} /> },
      ]} />
      <Dropdown label="Sort" value={sort} onChange={(v) => go({ sort: v === "newest" ? "" : v })} options={[
        { value: "newest", label: "Newest first", icon: <Clock size={16} /> },
        { value: "az", label: "Title A–Z", icon: <ArrowDownAZ size={16} /> },
        { value: "longest", label: "Longest first", icon: <Clock size={16} /> },
        { value: "used", label: "Most used", icon: <Users size={16} /> },
      ]} />
      {(q || level || use || sort !== "newest") && <button type="button" className="btn btn-s btn-sm" onClick={() => { setText(""); go({ q: "", level: "", use: "", sort: "" }); }}><X size={14} />Clear</button>}
    </div>
  );
}
