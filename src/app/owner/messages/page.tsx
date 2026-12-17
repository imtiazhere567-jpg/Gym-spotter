import Link from "next/link";
import { and, desc, eq, gte, ilike, sql, type SQL } from "drizzle-orm";
import { AlertTriangle, CheckCheck, Inbox, MessageSquareReply, Send, Smartphone } from "lucide-react";
import { getDb } from "@/db";
import { notifications, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { addDays, at, dayOf } from "@/lib/dates";
import { requireRole } from "@/lib/session";
import { initials } from "@/components/Logo";
import Pager from "@/components/Pager";
import { MessageRow } from "../_lib/QuickView";
import { CHANNEL_LABELS, ROLE_LABELS, STATUS_LABELS, TYPE_LABELS, fmtMoment, typeLabel } from "./labels";
import MessageFilters from "./MessageFilters";
import styles from "./messages.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Messages" };

const PAGE_SIZE = 20;
type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function MessagesPage({ searchParams }: { searchParams: SP }) {
  await requireRole("owner");
  const sp = await searchParams;
  const type = one(sp.type), channel = one(sp.channel), status = one(sp.status), when = one(sp.when), dir = one(sp.dir);
  const q = one(sp.q).trim();
  const page = Math.max(1, Number(one(sp.page)) || 1);

  const db = await getDb();
  const now = await getNow(db);
  const today = dayOf(now);
  const where: SQL[] = [];
  if (type && TYPE_LABELS[type]) where.push(eq(notifications.type, type));
  if (channel && CHANNEL_LABELS[channel]) where.push(eq(notifications.channel, channel as "whatsapp"));
  if (status === "ok") where.push(sql`${notifications.status} in ('delivered','read')`);
  else if (status && STATUS_LABELS[status]) where.push(eq(notifications.status, status as "queued"));
  if (dir === "in" || dir === "out") where.push(eq(notifications.direction, dir));
  if (when === "today") where.push(gte(sql`coalesce(${notifications.sentAt}, ${notifications.scheduledFor})`, at(today)));
  if (when === "7d") where.push(gte(sql`coalesce(${notifications.sentAt}, ${notifications.scheduledFor})`, at(addDays(today, -6))));
  if (q) where.push(ilike(users.name, `%${q.replace(/[%_]/g, "")}%`));
  const cond = where.length ? and(...where) : undefined;

  const [{ n: total }] = await db.select({ n: sql<number>`count(*)::int` }).from(notifications).innerJoin(users, eq(users.id, notifications.recipientUserId)).where(cond);
  const [stats] = await db.select({
    all: sql<number>`count(*)::int`,
    today: sql<number>`count(*) filter (where coalesce(${notifications.sentAt}, ${notifications.scheduledFor}) >= ${at(today)})::int`,
    ok: sql<number>`count(*) filter (where ${notifications.status} in ('delivered','read'))::int`,
    failed: sql<number>`count(*) filter (where ${notifications.status} = 'failed')::int`,
    replies: sql<number>`count(*) filter (where ${notifications.direction} = 'in')::int`,
  }).from(notifications);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const cur = Math.min(page, pages);

  const rows = await db
    .select({
      id: notifications.id, type: notifications.type, channel: notifications.channel, direction: notifications.direction,
      status: notifications.status, body: notifications.body, error: notifications.error,
      scheduledFor: notifications.scheduledFor, sentAt: notifications.sentAt, userId: users.id, name: users.name, role: users.role,
    })
    .from(notifications).innerJoin(users, eq(users.id, notifications.recipientUserId)).where(cond)
    .orderBy(desc(sql`coalesce(${notifications.sentAt}, ${notifications.scheduledFor})`), desc(notifications.id))
    .limit(PAGE_SIZE).offset((cur - 1) * PAGE_SIZE);

  const params = { type, channel, status, when, dir, q };
  const href = (over: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, page: undefined, ...over })) if (v) u.set(k, v);
    const s = u.toString();
    return `/owner/messages${s ? `?${s}` : ""}`;
  };
  const filtered = !!(type || channel || status || q || when || dir);
  const statCard = (key: string, label: string, n: number, Icon: typeof Send, link: Record<string, string | undefined>, active: boolean, hero = false) => (
    <Link key={key} href={href({ type: undefined, channel: undefined, status: undefined, when: undefined, dir: undefined, ...link })} scroll={false}
      className={`${styles.stat} ${hero ? styles.statHero : ""} ${active ? styles.statOn : ""}`}>
      <Icon size={18} /><b className="num">{n}</b><span>{label}</span>
    </Link>
  );

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Messages</h1>
          <p>Every reminder, invoice and reply. WhatsApp first, then SMS, then email. Click a message for details.</p>
        </div>
        <span className="sp" />
        <Link href="/owner/simulator" className="btn btn-s"><Smartphone size={16} />Chat simulator</Link>
      </div>

      <section className={styles.stats} aria-label="Message totals">
        {statCard("all", "all messages", stats.all, Send, {}, !filtered, true)}
        {statCard("today", "today", stats.today, Inbox, { when: "today" }, when === "today" && !status && !dir)}
        {statCard("ok", "delivered or read", stats.ok, CheckCheck, { status: "ok" }, status === "ok")}
        {statCard("failed", "failed", stats.failed, AlertTriangle, { status: "failed" }, status === "failed")}
        {statCard("in", "replies from members", stats.replies, MessageSquareReply, { dir: "in" }, dir === "in")}
      </section>

      <section className="panel">
        <div className="panel-h"><h2>Message log</h2><span className="meta num">{filtered ? `${total} of ${stats.all} messages` : `${stats.all} messages`}</span></div>
        <MessageFilters {...params}
          types={Object.entries(TYPE_LABELS).map(([k, [l]]) => ({ value: k, label: l }))}
          channels={Object.entries(CHANNEL_LABELS).map(([k, [l]]) => ({ value: k, label: l }))}
          statuses={[{ value: "ok", label: "Delivered or read" }, ...Object.entries(STATUS_LABELS).map(([k, [l]]) => ({ value: k, label: l }))]} />

        {rows.length === 0 ? (
          <div className="empty">
            <Inbox size={28} aria-hidden="true" />
            <p><b>{filtered ? "No messages match these filters." : "No messages yet."}</b></p>
            <p>{filtered ? "Try another filter or clear them." : "Run the scheduler from the demo bar and reminders will show up here."}</p>
          </div>
        ) : (
          <div className="tablewrap">
            <table className={`tbl ${styles.tbl}`}>
              <thead><tr><th>When</th><th>Recipient</th><th>Message</th><th>Type</th><th>Channel</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const [tl, tb] = typeLabel(r.type);
                  const [cl, cb] = CHANNEL_LABELS[r.channel] ?? [r.channel, "b-muted"];
                  const [sl, sb] = STATUS_LABELS[r.status] ?? [r.status, "b-muted"];
                  return (
                    <MessageRow key={r.id} id={r.id} className={r.status === "failed" ? styles.rowFail : r.direction === "in" ? styles.rowIn : undefined}>
                      <td data-label="When" className={`num ${styles.time}`}>{fmtMoment(r.sentAt ?? r.scheduledFor)}</td>
                      <td data-label="Recipient">
                        <span className={`person ${styles.who}`}>
                          <span className="av">{initials(r.name)}</span>
                          <span><b>{r.name}</b><span>{ROLE_LABELS[r.role] ?? r.role}{r.direction === "in" ? " · replied" : ""}</span></span>
                        </span>
                      </td>
                      <td data-label="Message" className={styles.body}><span>{r.body}</span>{r.error && <small className={styles.err}>{r.error}</small>}</td>
                      <td data-label="Type"><span className={`badge ${tb}`}>{tl}</span></td>
                      <td data-label="Channel"><span className={`badge ${cb}`}>{cl}</span></td>
                      <td data-label="Status"><span className={`badge ${sb}`}>{sl}</span></td>
                    </MessageRow>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {total > 0 && <Pager page={cur} pageSize={PAGE_SIZE} total={total} href={(n) => href({ page: n > 1 ? String(n) : undefined })} label="messages" />}
      </section>
    </>
  );
}
