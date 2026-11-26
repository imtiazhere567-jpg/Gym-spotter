import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { CheckCircle2, FileText } from "lucide-react";
import { getDb } from "@/db";
import { invoices, members, packages, payments, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { dayOf, fmtDayLong, fmtMoney } from "@/lib/dates";
import { getSession } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { GymLogo, Wordmark } from "@/components/Logo";
import PayBill from "./PayBill";
import s from "./bill.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice" };

/** The invoice link from WhatsApp: shows the bill for one fee period and lets the member pay it. */
export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login");
  const db = await getDb();
  const p = await db.query.payments.findFirst({ where: eq(payments.id, Number(id)) });
  if (!p) notFound();
  const m = (await db.query.members.findFirst({ where: eq(members.id, p.memberId) }))!;
  if (session.role !== "owner" && session.uid !== m.userId) redirect("/login");
  const u = (await db.query.users.findFirst({ where: eq(users.id, m.userId) }))!;
  const pkg = await db.query.packages.findFirst({ where: eq(packages.id, m.packageId) });
  const inv = p.status === "paid" ? await db.query.invoices.findFirst({ where: eq(invoices.paymentId, p.id) }) : undefined;
  const gym = await db.query.gyms.findFirst();
  const cfg = await getSettings(db, ["payments", "branding"]);
  const today = dayOf(await getNow(db));
  const billNo = `BILL-${p.dueDate.slice(0, 4)}-${String(p.id).padStart(4, "0")}`;
  const late = p.status !== "paid" && p.dueDate < today;

  return (
    <main className={s.wrap}>
      <article className={s.bill} aria-labelledby="bill-title">
        <header className={s.head}>
          {cfg.branding.logo ? <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><GymLogo logo={cfg.branding.logo} size={32} /><b>{gym?.name ?? "Spotter Fitness"}</b></span> : <Wordmark dark={false} />}
          <span className={`badge ${p.status === "paid" ? "b-paid" : late ? "b-over" : "b-pend"}`}>{p.status === "paid" ? "Paid" : late ? "Overdue" : "Due"}</span>
        </header>
        <div className={s.title}>
          <span className={s.ic}><FileText size={20} /></span>
          <div>
            <h1 id="bill-title">Invoice {p.status === "paid" && inv ? inv.invoiceNo : billNo}</h1>
            <p>{gym?.name ?? "Spotter Fitness"} · {gym?.address ?? "Brooklyn, NY"}</p>
          </div>
        </div>

        <dl className={s.rows}>
          <div><dt>Billed to</dt><dd>{u.name}</dd></div>
          <div><dt>Plan</dt><dd>{pkg?.name ?? "Membership"}</dd></div>
          <div><dt>Period</dt><dd>{fmtDayLong(p.periodStart)} – {fmtDayLong(p.periodEnd)}</dd></div>
          <div><dt>Due date</dt><dd>{fmtDayLong(p.dueDate)}</dd></div>
        </dl>
        <div className={s.total}><span>Amount due</span><strong className="num">{fmtMoney(p.amount)}</strong></div>

        {p.status === "paid" ? (
          <div className={s.done}>
            <CheckCircle2 size={22} />
            <div>
              <b>Paid{p.paidAt ? ` on ${fmtDayLong(dayOf(p.paidAt))}` : ""}. Thank you!</b>
              <span>A thank-you message with your receipt was sent on WhatsApp.</span>
            </div>
            {inv && <a className="btn btn-s btn-sm" href={`/invoice/${inv.id}`}>Receipt</a>}
          </div>
        ) : (
          <PayBill paymentId={p.id} amountLabel={fmtMoney(p.amount)} staff={session.role === "owner"} reference={billNo}
            methods={[
              ...(cfg.payments.methods.card ? ["card" as const] : []), ...(cfg.payments.methods.applePay ? ["applePay" as const] : []),
              ...(cfg.payments.methods.googlePay ? ["googlePay" as const] : []), ...(cfg.payments.methods.cash ? ["desk" as const] : []),
              ...(cfg.payments.methods.bank ? ["bank" as const] : []),
            ]}
            bank={cfg.payments.methods.bank ? cfg.payments.bank : null}
            claimed={p.providerRef?.startsWith("bank-claim:") ? p.providerRef.slice(11) : null} />
        )}
        <p className={s.small}>Demo payment: no real money moves. Questions? Ask at the front desk.</p>
      </article>
    </main>
  );
}
