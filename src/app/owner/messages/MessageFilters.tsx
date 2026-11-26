"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckCheck, Inbox, Layers, MessageCircle, Search, Send, X } from "lucide-react";
import Dropdown from "@/components/Dropdown";

type Opt = { value: string; label: string };

/** Message log filters: search as you type, the rest apply on pick. */
export default function MessageFilters({ q, type, channel, status, when, dir, types, channels, statuses }: {
  q: string; type: string; channel: string; status: string; when: string; dir: string; types: Opt[]; channels: Opt[]; statuses: Opt[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(q);
  const go = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: text, type, channel, status, when, dir, ...over })) if (v) p.set(k, v);
    const s = p.toString();
    start(() => router.push(`/owner/messages${s ? `?${s}` : ""}`, { scroll: false }));
  };
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => go({ q: text }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const any = q || type || channel || status || when || dir;

  return (
    <div className={`filters${pending ? " is-busy" : ""}`} aria-label="Filter messages">
      <label className="filter-search" htmlFor="mq">
        <Search size={15} aria-hidden="true" /><span className="sr-only">Search recipient</span>
        <input id="mq" type="search" placeholder="Search recipient…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      </label>
      <Dropdown label="When" value={when} onChange={(v) => go({ when: v })} options={[
        { value: "", label: "Any time", icon: <CalendarClock size={16} /> },
        { value: "today", label: "Today", icon: <CalendarClock size={16} /> },
        { value: "7d", label: "Last 7 days", icon: <CalendarClock size={16} /> },
      ]} />
      <Dropdown label="Type" value={type} onChange={(v) => go({ type: v })} options={[{ value: "", label: "All types", icon: <Layers size={16} /> }, ...types.map((t) => ({ ...t, icon: <MessageCircle size={16} /> }))]} />
      <Dropdown label="Channel" value={channel} onChange={(v) => go({ channel: v })} options={[{ value: "", label: "All channels", icon: <Send size={16} /> }, ...channels.map((c) => ({ ...c, icon: <Send size={16} /> }))]} />
      <Dropdown label="Status" value={status} onChange={(v) => go({ status: v })} options={[{ value: "", label: "Any status", icon: <CheckCheck size={16} /> }, ...statuses.map((c) => ({ ...c, icon: <CheckCheck size={16} /> }))]} />
      <Dropdown label="Direction" value={dir} onChange={(v) => go({ dir: v })} options={[
        { value: "", label: "Sent and replies", icon: <Inbox size={16} /> },
        { value: "out", label: "Sent by the gym", icon: <Send size={16} /> },
        { value: "in", label: "Replies from members", icon: <MessageCircle size={16} /> },
      ]} />
      {any && <button type="button" className="btn btn-s btn-sm" onClick={() => { setText(""); go({ q: "", type: "", channel: "", status: "", when: "", dir: "" }); }}><X size={14} />Clear</button>}
    </div>
  );
}
