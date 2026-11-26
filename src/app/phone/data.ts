import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { invoices, members, notifications, packages, payments, trainers, users } from "@/db/schema";
import { dayOf, diffDays, fmtDayLong, fmtDayWeek, fmtMoney, fmtTime, timeOf } from "@/lib/dates";
import type { PhoneLink, PhoneMsg } from "../owner/simulator/journey/JourneyPhone";

export type Person = { userId: number; name: string; kind: "pt" | "member" | "client" | "trainer"; hint: string };

/** Everyone whose phone can be previewed, grouped by kind. */
export async function listPeople(db: DB): Promise<Person[]> {
  const ms = await db.select({ userId: users.id, name: users.name, type: members.type, hasPt: members.hasPt, pkg: packages.name })
    .from(members).innerJoin(users, eq(users.id, members.userId)).innerJoin(packages, eq(packages.id, members.packageId)).orderBy(asc(users.name));
  const ts = await db.select({ userId: users.id, name: users.name, specialty: trainers.specialty }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).orderBy(asc(users.name));
  return [
    ...ms.filter((m) => m.type === "offline" && m.hasPt).map((m) => ({ userId: m.userId, name: m.name, kind: "pt" as const, hint: `PT member · ${m.pkg}` })),
    ...ms.filter((m) => m.type === "offline" && !m.hasPt).map((m) => ({ userId: m.userId, name: m.name, kind: "member" as const, hint: `Member · ${m.pkg}` })),
    ...ms.filter((m) => m.type === "online").map((m) => ({ userId: m.userId, name: m.name, kind: "client" as const, hint: `Online client · ${m.pkg}` })),
    ...ts.map((t) => ({ userId: t.userId, name: t.name, kind: "trainer" as const, hint: `Trainer · ${t.specialty}` })),
  ];
}

/** The person's WhatsApp thread with the gym, shaped for the phone. */
export async function phoneMessages(db: DB, userId: number): Promise<PhoneMsg[]> {
  const rows = await db.select().from(notifications)
    .where(and(eq(notifications.recipientUserId, userId), ne(notifications.status, "queued"), ne(notifications.status, "failed")))
    .orderBy(sql`coalesce(${notifications.sentAt}, ${notifications.scheduledFor})`, asc(notifications.id));
  const metaOf = (r: (typeof rows)[number]) => (r.meta ?? {}) as Record<string, unknown>;
  const invIds = rows.map((r) => Number(metaOf(r).invoiceId)).filter(Boolean);
  const invRows = invIds.length ? await db.select({ id: invoices.id, no: invoices.invoiceNo, amount: payments.amount }).from(invoices).innerJoin(payments, eq(payments.id, invoices.paymentId)).where(inArray(invoices.id, invIds)) : [];
  const payIds = rows.map((r) => Number(metaOf(r).paymentId)).filter(Boolean);
  const payRows = payIds.length ? await db.select({ id: payments.id, status: payments.status }).from(payments).where(inArray(payments.id, payIds)) : [];
  const payStatus = new Map(payRows.map((p) => [p.id, p.status]));
  return rows.map((r) => {
    const at = r.sentAt ?? r.scheduledFor;
    const meta = metaOf(r);
    const inv = invRows.find((x) => x.id === Number(meta.invoiceId));
    const link = (meta.link as PhoneLink | undefined) ?? null;
    return {
      id: r.id, body: r.body, time: fmtTime(timeOf(at)), day: fmtDayWeek(dayOf(at)), direction: r.direction,
      invoice: inv ? { id: inv.id, no: inv.no, amount: fmtMoney(inv.amount) } : null,
      link, linkPaid: link?.kind === "invoice" && payStatus.get(Number(meta.paymentId)) === "paid", push: meta.push === true,
    };
  });
}

export type Profile = { name: string; phone: string | null; role: string; facts: [string, string][]; status: { label: string; cls: string } | null; memberId: number | null };

/** Short facts shown beside the phone. */
export async function profileOf(db: DB, userId: number, today: string): Promise<Profile | null> {
  const u = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!u) return null;
  if (u.role === "trainer") {
    const t = await db.query.trainers.findFirst({ where: eq(trainers.userId, u.id) });
    const [c] = await db.select({ pt: sql<number>`count(*) filter (where ${members.hasPt})::int`, online: sql<number>`count(*) filter (where ${members.type} = 'online')::int` })
      .from(members).where(eq(members.trainerId, t?.id ?? -1));
    return { name: u.name, phone: u.phone, role: "Trainer", memberId: null, status: null, facts: [["Specialty", t?.specialty ?? "—"], ["PT clients", String(c?.pt ?? 0)], ["Online clients", String(c?.online ?? 0)]] };
  }
  const m = await db.query.members.findFirst({ where: eq(members.userId, u.id) });
  if (!m) return { name: u.name, phone: u.phone, role: u.role, memberId: null, status: null, facts: [] };
  const pkg = await db.query.packages.findFirst({ where: eq(packages.id, m.packageId) });
  const open = await db.query.payments.findFirst({ where: and(eq(payments.memberId, m.id), inArray(payments.status, ["pending", "overdue"])), orderBy: (p, { asc: a }) => [a(p.dueDate)] });
  const [last] = await db.select({ at: payments.paidAt }).from(payments).where(and(eq(payments.memberId, m.id), eq(payments.status, "paid"))).orderBy(desc(payments.paidAt)).limit(1);
  const trainer = m.trainerId ? (await db.select({ name: users.name }).from(trainers).innerJoin(users, eq(users.id, trainers.userId)).where(eq(trainers.id, m.trainerId)))[0]?.name : null;
  const d = open ? diffDays(today, open.dueDate) : null;
  const status = !open ? { label: "Paid up", cls: "b-paid" }
    : open.status === "overdue" || (d !== null && d < 0) ? { label: `Overdue · ${Math.abs(d ?? 0)}d`, cls: "b-over" }
    : d === 0 ? { label: "Due today", cls: "b-pend" } : d !== null && d <= 7 ? { label: `Due in ${d}d`, cls: "b-pend" } : { label: "Paid", cls: "b-paid" };
  return {
    name: u.name, phone: u.phone, memberId: m.id, status,
    role: m.type === "online" ? "Online client" : m.hasPt ? "Member with personal trainer" : "Member",
    facts: [
      ["Plan", `${pkg?.name ?? "—"} · ${fmtMoney(m.feeAmount)}`],
      ["Next fee", open ? fmtDayLong(open.dueDate) : "—"],
      ["Last payment", last?.at ? fmtDayLong(dayOf(last.at)) : "None yet"],
      ...(trainer ? [[m.type === "online" ? "Coach" : "Personal trainer", trainer] as [string, string]] : []),
    ],
  };
}
