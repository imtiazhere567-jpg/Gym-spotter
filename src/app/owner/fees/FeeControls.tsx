"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CreditCard, Globe, Landmark, Send } from "lucide-react";
import { useToast } from "@/components/Toast";
import Dropdown, { type DropdownOption } from "@/components/Dropdown";
import { markPaidAction, remindAction, remindAllOverdueAction, resendInvoiceAction, type ActionResult } from "./actions";

type Method = "cash" | "card" | "bank" | "online";
const METHOD_OPTIONS: DropdownOption<Method>[] = [
  { value: "cash", label: "Cash", hint: "Paid at the front desk", icon: <Banknote size={16} /> },
  { value: "card", label: "Card", hint: "Card machine at the desk", icon: <CreditCard size={16} /> },
  { value: "bank", label: "Bank", hint: "Bank transfer", icon: <Landmark size={16} /> },
  { value: "online", label: "Online", hint: "Card, Apple Pay or Google Pay", icon: <Globe size={16} /> },
];

function useRun() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const run = (fn: () => Promise<ActionResult>, after?: (r: ActionResult) => void) =>
    start(async () => {
      const r = await fn();
      toast(r.message);
      after?.(r);
    });
  return { pending, run };
}

/** Mark as Paid (with method) + Remind, for one open payment row. */
export function OpenRowActions({ paymentId, name, baseQuery }: { paymentId: number; name: string; baseQuery: string }) {
  const { pending, run } = useRun();
  const [method, setMethod] = useState<Method>("cash");
  const router = useRouter();
  return (
    <div className="actions">
      <Dropdown value={method} onChange={setMethod} options={METHOD_OPTIONS} label={`Payment method for ${name}`} disabled={pending} align="right" />
      <button
        type="button"
        className="btn btn-p btn-sm"
        disabled={pending}
        onClick={() =>
          run(() => markPaidAction(paymentId, method), (r) => {
            if (r.ok && r.invoiceId) {
              const q = new URLSearchParams(baseQuery);
              q.set("inv", String(r.invoiceId));
              router.push(`/owner/fees?${q.toString()}`, { scroll: false });
            }
          })
        }
      >
        Mark as Paid
      </button>
      <button type="button" className="btn btn-s btn-sm" disabled={pending} onClick={() => run(() => remindAction(paymentId))} aria-label={`Send a fee reminder to ${name}`}>
        <Send size={13} aria-hidden="true" />Remind
      </button>
    </div>
  );
}

export function RemindAllButton({ count }: { count: number }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className="btn btn-ink" disabled={pending || count === 0} onClick={() => run(remindAllOverdueAction)}>
      <Send size={16} aria-hidden="true" />Remind overdue{count ? ` (${count})` : ""}
    </button>
  );
}

export function ResendButton({ invoiceId }: { invoiceId: number }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className="btn btn-ink btn-sm" disabled={pending} onClick={() => run(() => resendInvoiceAction(invoiceId))}>
      <Send size={14} aria-hidden="true" />Resend on WhatsApp
    </button>
  );
}
