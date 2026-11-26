"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CreditCard, Lock, ShieldCheck, Smartphone, Wallet, X } from "lucide-react";
import { useToast } from "@/components/Toast";
import { payNowAction } from "./actions";
import s from "./app.module.css";

const METHODS = [
  { id: "card", label: "Card", Icon: CreditCard, field: "4242 4242 4242 4242 · 12/28" },
  { id: "applepay", label: "Apple Pay", Icon: Smartphone, field: "Demo wallet · no real charge" },
  { id: "googlepay", label: "Google Pay", Icon: Wallet, field: "Demo wallet · no real charge" },
] as const;
type Method = (typeof METHODS)[number]["id"];

/** "Pay now" button + demo checkout bottom sheet. Opens on load when autoOpen (the ?pay=1 link from WhatsApp). */
export default function Checkout({
  role, amount, amountLabel, forLabel, autoOpen = false, buttonText, className = "btn btn-p btn-block",
}: {
  role: "member" | "client";
  amount: number;
  amountLabel: string; // "$60"
  forLabel: string; // "Monthly fee · December"
  autoOpen?: boolean;
  buttonText?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [method, setMethod] = useState<Method>("card");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const path = usePathname();
  const opener = useRef<HTMLButtonElement>(null);
  const payBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) payBtn.current?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    setError(null);
    if (autoOpen) router.replace(path, { scroll: false });
    opener.current?.focus();
  }

  function pay() {
    setError(null);
    start(async () => {
      const res = await payNowAction({ role, method });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      toast(`Payment received · invoice ${res.invoiceNo} sent on WhatsApp. Next due ${res.nextDue}.`);
      router.replace(path, { scroll: false });
      router.refresh();
    });
  }

  const current = METHODS.find((m) => m.id === method)!;

  return (
    <>
      <button ref={opener} type="button" className={className} onClick={() => setOpen(true)} disabled={amount <= 0}>
        <CreditCard size={18} />
        {buttonText ?? `Pay now · ${amountLabel}`}
      </button>
      {open && (
        <>
          <div className={s.scrim} onClick={pending ? undefined : close} aria-hidden="true" />
          <div className={`sheet ${s.sheetAnim}`} role="dialog" aria-modal="true" aria-labelledby="coTitle"
            onKeyDown={(e) => { if (e.key === "Escape" && !pending) close(); }}>
            <span className={s.grab} aria-hidden="true" />
            <div className={s.sHead}>
              <h2 id="coTitle">Checkout</h2>
              <span className={s.demoTag}>DEMO</span>
              <span className={s.sp} />
              <button type="button" className={s.iconbtn} onClick={close} disabled={pending} aria-label="Close checkout"><X size={18} /></button>
            </div>
            <div className={s.summary}>
              <div>
                <span className="label">{forLabel}</span>
                <div className={s.small} style={{ marginTop: 4 }}>Spotter Fitness, Brooklyn</div>
              </div>
              <strong>{amountLabel}</strong>
            </div>
            <div>
              <span className="label" id="coMethods">Pay with</span>
              <div className={s.methods} role="radiogroup" aria-labelledby="coMethods">
                {METHODS.map(({ id, label, Icon }) => (
                  <button key={id} type="button" role="radio" aria-checked={method === id} onClick={() => setMethod(id)}>
                    <Icon size={18} />
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className={s.cardfield} aria-label="Demo payment details">{current.field}</div>
            {error && <p className="error" role="alert">{error}</p>}
            <button ref={payBtn} type="button" className={`btn btn-p btn-block ${s.payBtn}`} onClick={pay} disabled={pending}>
              <Lock size={16} />
              {pending ? "Processing…" : `Pay ${amountLabel}`}
            </button>
            <div className={s.hint}>
              <ShieldCheck size={15} />
              <span>Demo checkout. No real money moves. Your fee is marked Paid and the receipt is sent on WhatsApp.</span>
            </div>
          </div>
        </>
      )}
    </>
  );
}
