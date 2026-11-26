/* Display labels for notification types, channels and statuses (shared by the message log and the simulator). */
import { dayOf, fmtDayWeek, timeOf } from "@/lib/dates";

export const TYPE_LABELS: Record<string, [label: string, badge: string]> = {
  fee_3day: ["Fee · 3 days", "b-pend"],
  fee_due: ["Due today", "b-pend"],
  fee_overdue: ["Overdue", "b-over"],
  invoice: ["Invoice", "b-paid"],
  expiry: ["Package ending", "b-pend"],
  pt_1h: ["PT reminder", "b-info"],
  trainer_session: ["Trainer reminder", "b-info"],
  trainer_day: ["Day plan", "b-muted"],
  diet_post: ["Diet follow-up", "b-muted"],
  diet_meal: ["Meal reminder", "b-muted"],
  owner_summary: ["Owner summary", "b-volt"],
  test: ["Test", "b-muted"],
  reply: ["Reply", "b-info"],
  fee_manual: ["Manual reminder", "b-pend"],
  fee_before: ["Fee reminder", "b-pend"],
  bank_claim: ["Bank transfer", "b-info"],
  welcome: ["Welcome", "b-volt"],
  diet_plan: ["Diet plan", "b-muted"],
  pt_stopped: ["PT stopped", "b-over"],
  progress_feedback: ["Feedback", "b-info"],
  checkin: ["Check-in", "b-info"],
};

export const typeLabel = (t: string) => TYPE_LABELS[t] ?? [t, "b-muted"];

export const CHANNEL_LABELS: Record<string, [string, string]> = {
  whatsapp: ["WhatsApp", "b-paid"],
  sms: ["SMS", "b-info"],
  email: ["Email", "b-muted"],
};

export const STATUS_LABELS: Record<string, [string, string]> = {
  queued: ["Queued", "b-muted"],
  sent: ["Sent", "b-info"],
  delivered: ["Delivered", "b-paid"],
  read: ["Read", "b-paid"],
  failed: ["Failed", "b-over"],
};

export const ROLE_LABELS: Record<string, string> = { owner: "Owner", trainer: "Trainer", member: "Member", client: "Online client" };

/** "Wed 25 Nov · 09:00" */
export function fmtMoment(d: Date): string {
  return `${fmtDayWeek(dayOf(d))} · ${timeOf(d)}`;
}
