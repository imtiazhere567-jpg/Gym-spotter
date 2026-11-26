"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Layers, Monitor, Package, User, Users, X } from "lucide-react";
import Dropdown from "@/components/Dropdown";

/** Month / plan / member-type filters for the payments table. They apply as soon as you pick (no Apply button). */
export default function FeeFilters({ month, pkg, type, months, plans, base }: {
  month: string; pkg: string; type: string;
  months: { value: string; label: string }[]; plans: string[];
  base: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (over: Record<string, string>) => {
    const p = new URLSearchParams();
    const merged = { ...base, month, pkg, type, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const qs = p.toString();
    start(() => router.push(`/owner/fees${qs ? `?${qs}` : ""}#payments`, { scroll: false }));
  };
  const any = month || pkg || type;
  return (
    <div className={`filters${pending ? " is-busy" : ""}`} aria-label="Filter payments" aria-busy={pending}>
      <Dropdown label="Month" value={month} onChange={(v) => go({ month: v })} options={[
        { value: "", label: "Any month", hint: "Open fees + last 60 days", icon: <CalendarDays size={16} /> },
        ...months.map((m) => ({ value: m.value, label: m.label, icon: <CalendarDays size={16} /> })),
      ]} />
      <Dropdown label="Plan" value={pkg} onChange={(v) => go({ pkg: v })} options={[
        { value: "", label: "All plans", icon: <Layers size={16} /> },
        ...plans.map((p) => ({ value: p, label: p, icon: <Package size={16} /> })),
      ]} />
      <Dropdown label="Members" value={type} onChange={(v) => go({ type: v })} options={[
        { value: "", label: "All members", hint: "In-gym and online", icon: <Users size={16} /> },
        { value: "offline", label: "In-gym", hint: "Trains at the gym", icon: <User size={16} /> },
        { value: "online", label: "Online coaching", hint: "Trains from home", icon: <Monitor size={16} /> },
      ]} />
      {any && <button type="button" className="btn btn-s btn-sm" onClick={() => go({ month: "", pkg: "", type: "" })}><X size={14} />Clear filters</button>}
    </div>
  );
}
