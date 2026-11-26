import { Mail, MessageCircle, MessageSquare, Clock } from "lucide-react";
import type { FeeState } from "./queries";

/* Small presentational pieces shared by owner pages. Server-safe (no hooks). */

export function FeeBadge({ state, frozen }: { state: FeeState; frozen?: boolean }) {
  if (frozen) return <span className="badge b-muted">Frozen</span>;
  switch (state.kind) {
    case "overdue": return <span className="badge b-over">Overdue · {state.days}d</span>;
    case "today": return <span className="badge b-pend">Due today</span>;
    case "soon": return <span className="badge b-pend">Due in {state.days} day{state.days === 1 ? "" : "s"}</span>;
    case "paid": return <span className="badge b-paid">Paid</span>;
    default: return <span className="badge b-muted">No open fee</span>;
  }
}

export function TypeBadge({ type }: { type: "offline" | "online" }) {
  return type === "online" ? <span className="badge b-info">Online</span> : <span className="badge b-muted">Offline</span>;
}

/** Channel icon tile: WhatsApp (volt), SMS (blue), email (grey), scheduled (amber). */
export function ChannelIcon({ channel, queued, className }: { channel: string; queued?: boolean; className: (k: string) => string }) {
  if (queued) return <span className={className("sched")}><Clock size={16} /></span>;
  if (channel === "sms") return <span className={className("sms")}><MessageSquare size={16} /></span>;
  if (channel === "email") return <span className={className("mail")}><Mail size={16} /></span>;
  return <span className={className("wa")}><MessageCircle size={16} /></span>;
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    queued: ["b-pend", "Scheduled"],
    sent: ["b-info", "Sent"],
    delivered: ["b-paid", "Delivered"],
    read: ["b-paid", "Read"],
    failed: ["b-over", "Failed"],
  };
  const [c, l] = map[status] ?? ["b-muted", status];
  return <span className={`badge ${c}`}>{l}</span>;
}

export function ChannelLabel({ channel }: { channel: string }) {
  return <>{channel === "sms" ? "SMS" : channel === "email" ? "Email" : "WhatsApp"}</>;
}

/** "+1 (718) 555-0100" from "+17185550100". */
export function fmtPhone(phone: string | null): string {
  if (!phone) return "No number";
  const m = phone.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `+1 (${m[1]}) ${m[2]}-${m[3]}` : phone;
}
