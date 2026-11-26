import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getDb } from "@/db";
import { getSession } from "@/lib/session";
import { ROLE_HOME } from "@/lib/auth";
import Receipt from "../Receipt";
import { loadReceipt } from "../data";
import PrintButton from "./PrintButton";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Receipt" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login");

  const db = await getDb();
  const r = await loadReceipt(db, Number(id));
  if (!r) {
    if (session.role !== "owner") redirect("/login");
    notFound();
  }
  // Owners (also while previewing with "View as") see every receipt; members and clients only their own.
  const isOwner = session.role === "owner";
  if (!isOwner && session.uid !== r.memberUserId) redirect("/login");

  const back = isOwner ? `/owner/fees?inv=${r.invoiceId}` : ROLE_HOME[session.role];

  return (
    <main className={styles.page}>
      <div className={styles.bar}>
        <Link href={back} className="btn btn-s btn-sm"><ArrowLeft size={15} aria-hidden="true" />Back</Link>
        <span className={styles.sp} />
        <PrintButton />
      </div>
      <div className={styles.card}>
        <Receipt r={r} />
      </div>
    </main>
  );
}
