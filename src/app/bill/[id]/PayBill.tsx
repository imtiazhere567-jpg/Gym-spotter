"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, CreditCard, Landmark, Smartphone, Store, Wallet } from "lucide-react";
import { useToast } from "@/components/Toast";
import { payBill } from "./actions";
import s from "./bill.module.css";

type MethodId = "card" | "applePay" | "googlePay" | "desk" | "bank";
export type Bank = { accountName: string; bankName: string; accountNumber: string; routingNumber: string; note: string };

const ALL: { id: MethodId; label: string; Icon: typeof CreditCard }[] = [
  { id: "card", label: "Card", Icon: CreditCard },
  { id: "applePay", label: "Apple Pay", Icon: Smartphone },
  { id: "googlePay", label: "Google Pay", Icon: Wallet },
  { id: "desk", label: "Pay at desk", Icon: Store },
  { id: "bank", label: "Bank transfer", Icon: Landmark },
];

/** Payment options on the invoice link: only the methods the gym turned on in Settings → Payments. */
export default function PayBill({ paymentId, amountLabel, staff, methods, bank, reference, claimed }: {
  paymentId: number; amountLabel: string; staff: boolean; methods: MethodId[]; bank: Bank | null; reference: string; claimed: string | null;
}) {
  const list = ALL.filter((m) => methods.includes(m.id));
  const [method, setMethod] = useState<MethodId>(claimed ? "bank" : list[0]?.id ?? "card");
  const [ref, setRef] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const go = (kind: "online" | "desk" | "bank") =>
    start(async () => {
      const r = await payBill(paymentId, kind, ref);
      toast(r.message);
      router.refresh();
    });
  const copy = async (label: string, text: string) => {
    try { await navigator.clipboard.writeText(text); toast(`${label} copied`); } catch { toast(`${label}: ${text}`); }
  };

  if (!list.length) return <p className={s.small}>Online payment isn&apos;t available. Please pay at the front desk.</p>;

  return (
    <div className={s.pay}>
      <div className={s.methods} role="radiogroup" aria-label="Payment method" style={{ gridTemplateColumns: `repeat(${Math.min(list.length, 3)}, 1fr)` }}>
        {list.map(({ id, label, Icon }) => (
          <button key={id} type="button" role="radio" aria-checked={method === id} className={`${s.method} ${method === id ? s.on : ""}`} onClick={() => setMethod(id)}>
            <Icon size={16} />{label}
          </button>
        ))}
      </div>

      {method === "desk" && (
        <>
          <p className={s.deskNote}>Pay {amountLabel} in cash or card at the front desk and show this invoice.{staff ? " Front desk: confirm the payment below once it's received." : " Staff will confirm it and you'll get a thank-you message."}</p>
          <button type="button" className="btn btn-ink btn-block" onClick={() => go("desk")} disabled={pending}>{pending ? "Working…" : staff ? `Confirm: paid ${amountLabel} at the desk` : "I'll pay at the front desk"}</button>
        </>
      )}

      {method === "bank" && bank && (
        <>
          <div className={s.bank}>
            <div className={s.bankHead}><Landmark size={16} /><b>Transfer {amountLabel} to</b></div>
            {([["Account name", bank.accountName], ["Bank", bank.bankName], ["Account number", bank.accountNumber], ...(bank.routingNumber ? [["Routing number", bank.routingNumber]] : []), ["Reference", reference]] as [string, string][]).map(([k, v]) => (
              <div key={k} className={s.bankRow}>
                <span>{k}</span><b className="num">{v}</b>
                <button type="button" className={s.copy} onClick={() => copy(k, v)} aria-label={`Copy ${k.toLowerCase()}`}><Copy size={14} /></button>
              </div>
            ))}
            {bank.note && <p className={s.bankNote}>{bank.note}</p>}
          </div>
          {claimed ? (
            <div className={s.claimed}><Check size={16} /><span><b>Transfer reported{claimed !== "-" ? ` · ref ${claimed}` : ""}.</b> The gym will confirm it once it arrives.</span></div>
          ) : (
            <label className="field"><span style={{ fontSize: 12.5, fontWeight: 600 }}>Your transfer reference <span style={{ color: "var(--muted)", fontWeight: 400 }}>(optional)</span></span>
              <input className="input" value={ref} onChange={(e) => setRef(e.target.value.slice(0, 40))} placeholder="e.g. last 4 digits or confirmation code" />
            </label>
          )}
          {staff ? (
            <button type="button" className="btn btn-ink btn-block" onClick={() => go("bank")} disabled={pending}>{pending ? "Working…" : `Confirm: ${amountLabel} received by bank transfer`}</button>
          ) : !claimed && (
            <button type="button" className="btn btn-p btn-block" onClick={() => go("bank")} disabled={pending}>{pending ? "Sending…" : "I've sent the transfer"}</button>
          )}
        </>
      )}

      {(method === "card" || method === "applePay" || method === "googlePay") && (
        <button type="button" className="btn btn-p btn-block" onClick={() => go("online")} disabled={pending}>{pending ? "Paying…" : `Pay ${amountLabel}`}</button>
      )}
    </div>
  );
}
