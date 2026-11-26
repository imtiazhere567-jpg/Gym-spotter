"use client";
import { useTransition } from "react";
import { BadgeCheck, Send } from "lucide-react";
import { useToast } from "@/components/Toast";
import { markPaidAction, remindAction, remindAllAction, type ActionResult } from "./fee-actions";

/* Small client buttons around the owner fee server actions. They show the result in a toast;
   the server action revalidates, so the page re-renders with fresh data. */

function useRun() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      try {
        toast((await fn()).message);
      } catch {
        toast("Something went wrong. Please try again.");
      }
    });
  return { pending, run };
}

type Size = "sm" | "md";
const cls = (base: string, size: Size) => `btn ${base}${size === "sm" ? " btn-sm" : ""}`;

export function MarkPaidButton({ paymentId, name, size = "sm" }: { paymentId: number; name: string; size?: Size }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className={cls("btn-p", size)} disabled={pending} aria-label={`Mark ${name}'s fee as paid`} onClick={() => run(() => markPaidAction(paymentId))}>
      {size === "md" && <BadgeCheck size={17} />}
      {pending ? "Saving…" : "Mark as Paid"}
    </button>
  );
}

export function RemindButton({ paymentId, name, size = "sm", label = "Remind", variant = "btn-s" }: { paymentId: number; name: string; size?: Size; label?: string; variant?: string }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className={cls(variant, size)} disabled={pending} aria-label={`Send ${name} a fee reminder`} onClick={() => run(() => remindAction(paymentId))}>
      {size === "md" && <Send size={16} />}
      {pending ? "Sending…" : label}
    </button>
  );
}

export function RemindAllButton({ paymentIds, label = "Remind all" }: { paymentIds: number[]; label?: string }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className="btn btn-ink btn-sm" disabled={pending || paymentIds.length === 0} onClick={() => run(() => remindAllAction(paymentIds))}>
      <Send size={14} />
      {pending ? "Sending…" : label}
    </button>
  );
}
