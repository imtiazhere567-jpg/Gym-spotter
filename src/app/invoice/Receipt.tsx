import { BadgeCheck, CalendarClock } from "lucide-react";
import { fmtDay, fmtDayLong, fmtMoney } from "@/lib/dates";
import type { ReceiptData } from "./data";
import styles from "./receipt.module.css";

export const METHOD: Record<string, string> = { cash: "Cash · front desk", card: "Card · front desk", bank: "Bank transfer", online: "Online payment" };

/** Desk-entered reference saved as "card:4242", "bank:TRX-1", "cash:0421" → readable text. */
export function payRef(method: string | null, providerRef: string | null): string | null {
  const m = providerRef?.match(/^(cash|card|bank):(.+)$/);
  if (!m) return null;
  return method === "card" ? `card ••${m[2].slice(-4)}` : method === "bank" ? `ref ${m[2]}` : `receipt ${m[2]}`;
}

/** "+17185550100" → "+1 (718) 555-0100" */
export function fmtPhone(p: string | null): string {
  if (!p) return "No WhatsApp number";
  const m = p.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `+1 (${m[1]}) ${m[2]}-${m[3]}` : p;
}

/** The paid receipt card. Used by /invoice/[id] (printable) and the /owner/fees preview. */
export default function Receipt({ r }: { r: ReceiptData }) {
  const first = r.memberName.split(" ")[0];
  return (
    <article className={styles.receipt} aria-label={`Receipt ${r.invoiceNo}`}>
      <div className={styles.head}>
        <div>
          {r.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <div className={styles.wm}><img src={r.logo} alt="Gym logo" width={28} height={28} style={{ objectFit: "contain", borderRadius: 7 }} /><b>{r.gymName}</b></div>
          ) : (
          <div className={styles.wm}>
            <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
              <rect width="64" height="64" rx="16" fill="#0E1116" />
              <path d="M16 30a16 16 0 0 1 32 0" fill="none" stroke="#C5F82A" strokeWidth="5" strokeLinecap="round" />
              <circle cx="32" cy="40" r="8" fill="#C5F82A" />
            </svg>
            <b>spotter</b><span className="pill">AI</span>
          </div>
          )}
          <div className={styles.gyminfo}>{r.gymName} · {r.gymAddress}</div>
        </div>
        <div className={styles.doc}>
          <small>Receipt</small>
          <strong>{r.invoiceNo}</strong>
          <small className={styles.issued}>Issued {fmtDayLong(r.issuedDay)}</small>
        </div>
      </div>
      <div className={styles.body}>
        <div className={styles.toRow}>
          <div className={styles.to}>
            <small>Billed to</small>
            <b>{r.memberName}</b>
            <span className="num">{fmtPhone(r.memberPhone)}</span>
          </div>
          <span className={styles.stamp}>PAID</span>
        </div>
        <div className={styles.grid}>
          <div><small>Package</small>{r.packageName}</div>
          <div><small>Period</small><span className="num">{fmtDay(r.periodStart)} – {fmtDayLong(r.periodEnd)}</span></div>
          <div><small>Paid on</small><span className="num">{r.paidDay ? fmtDayLong(r.paidDay) : "—"}</span></div>
          <div><small>Method</small>{r.method ? METHOD[r.method] : "—"}</div>
        </div>
        <div className={styles.total}>
          <div><small>Amount paid</small><strong>{fmtMoney(r.amount)}</strong></div>
          <BadgeCheck size={26} aria-hidden="true" />
        </div>
        <div className={styles.next}>
          <CalendarClock size={18} aria-hidden="true" />
          <div>Next due date <b className="num">{fmtDayLong(r.nextDue)}</b> · we&apos;ll remind {first} 3 days before.</div>
        </div>
      </div>
      <div className={styles.foot}>Thanks for training with us. Questions? Reply to this WhatsApp chat or visit the front desk.</div>
    </article>
  );
}
