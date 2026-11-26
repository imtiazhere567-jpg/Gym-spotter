import Link from "next/link";
import { AlertTriangle, ArrowLeft, Check, Info, Receipt } from "lucide-react";
import { addMonths, dayOf, fmtDay, fmtDayLong, fmtMoney } from "@/lib/dates";
import { feeState, loadMe, monthOfDay, METHOD_LABEL, paymentHistory, type AppRole } from "./data";
import Checkout from "./Checkout";
import { Empty } from "./ui";
import s from "./app.module.css";

/** Fees screen, shared by /member/fees and /client/fees. */
export default async function FeesView({ role, autoPay }: { role: AppRole; autoPay: boolean }) {
  const me = await loadMe(role);
  const { db, member, pkg, trainer, today } = me;
  const months = pkg?.months ?? 1;
  const fee = await feeState(db, member.id, months, today);
  const history = await paymentHistory(db, member.id);
  const per = months === 1 ? "month" : months === 3 ? "quarter" : months === 12 ? "year" : `${months} months`;
  const subtitle = [pkg?.name ?? "Package", member.type === "online" ? "online" : "offline",
    trainer ? (member.type === "online" ? `coached by ${trainer.first}` : member.hasPt ? `PT with ${trainer.first}` : null) : null]
    .filter(Boolean).join(" · ");

  const periodMonth = fee ? monthOfDay(fee.dueDate) : "";
  let hint = "";
  if (fee) {
    if (fee.kind === "overdue") hint = `Your fee was due on ${fmtDay(fee.dueDate)}. Please clear it so your membership stays active. You can also pay at the front desk.`;
    else if (fee.kind === "today") hint = `Your fee is due today. Pay here in a minute, or at the front desk.`;
    else if (fee.kind === "soon") hint = `Paying now covers ${periodMonth} (due ${fmtDay(fee.dueDate)}). We'll remind you on WhatsApp 3 days before. You can also pay at the front desk.`;
    else hint = `You're paid up until ${fmtDay(fee.dueDate)}. Paying early covers the period from ${fmtDay(fee.dueDate)} to ${fmtDay(addMonths(fee.dueDate, months))}.`;
  }

  return (
    <>
      <header className={s.head}>
        {role === "client" && (
          <Link href="/client" className={s.iconbtn} aria-label="Back to Home"><ArrowLeft size={18} /></Link>
        )}
        <div><h1>Fees</h1><p>Your package and receipts</p></div>
      </header>
      <main className="m-body">
        <section className="m-card" aria-labelledby="pkgTitle" style={{ gap: 14 }}>
          <div className="m-row" style={{ alignItems: "flex-start" }}>
            <div>
              <span className="label" id="pkgTitle">Current package</span>
              <div className={s.price} style={{ marginTop: 6 }}>{fmtMoney(member.feeAmount)} <small>/ {per}</small></div>
              <div className={s.small} style={{ marginTop: 4 }}>{subtitle}</div>
            </div>
            {fee && (
              <span className={`badge ${fee.badgeClass}`}>
                {fee.kind === "paid" ? <Check size={13} /> : fee.kind === "overdue" ? <AlertTriangle size={13} /> : null}
                {fee.badge}
              </span>
            )}
          </div>
          <div className={s.facts}>
            <div><span className="label">Next due</span><b>{fee ? fmtDayLong(fee.dueDate) : fmtDayLong(member.nextDueDate)}</b></div>
            <div><span className="label">Member since</span><b>{fmtDayLong(member.joiningDate)}</b></div>
          </div>
          {fee ? (
            <>
              <Checkout role={role} amount={fee.amount} amountLabel={fmtMoney(fee.amount)}
                forLabel={`${pkg?.name ?? "Fee"} · ${periodMonth}`} autoOpen={autoPay} />
              <div className={s.hint}><Info size={15} /><span>{hint}</span></div>
            </>
          ) : (
            <div className={s.hint}><Info size={15} /><span>Nothing to pay right now. Your next fee will show here when it opens.</span></div>
          )}
        </section>

        <section className="m-card" aria-labelledby="histTitle">
          <div className={s.cardH}>
            <h2 id="histTitle">Payment history</h2><span className={s.sp} />
            <span className={s.small}>{history.length} payment{history.length === 1 ? "" : "s"}</span>
          </div>
          {history.length === 0 ? (
            <Empty icon={<Receipt size={22} />} title="No payments yet">Your receipts will appear here after your first payment.</Empty>
          ) : (
            <ul className={s.list}>
              {history.map((h) => {
                const method = h.method === "online" && h.providerRef?.startsWith("DEMO-") ? "Online · demo checkout" : METHOD_LABEL[h.method ?? ""] ?? "Paid";
                const paidDay = h.paidAt ? fmtDayLong(dayOf(h.paidAt)) : "";
                return (
                  <li key={h.id}>
                    <span className={s.ic}><Receipt size={18} /></span>
                    <div className={s.what}>
                      <b>{monthOfDay(h.periodStart)} fee</b>
                      {h.invoiceNo && <span className={s.inv}>{h.invoiceNo}</span>}
                      <span>{paidDay} · {method}</span>
                    </div>
                    <div className={s.right}>
                      <b>{fmtMoney(h.amount)}</b>
                      {h.invoiceId ? <Link className="link" href={`/invoice/${h.invoiceId}`}>View receipt</Link> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
