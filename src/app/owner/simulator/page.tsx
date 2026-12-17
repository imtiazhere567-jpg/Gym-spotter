import Link from "next/link";
import { cookies } from "next/headers";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import {
  AlertCircle, ArrowLeft, BatteryFull, CalendarClock, Check, CheckCheck, Clock3, CreditCard, ExternalLink, FileText,
  Lock, MapPin, MessageCircle, Signal, Smartphone, ThumbsUp, User, Wifi,
} from "lucide-react";
import { getDb } from "@/db";
import { invoices, members, notifications, payments, ptSchedules, ptSessions, trainers, users } from "@/db/schema";
import { getNow } from "@/lib/clock";
import { VIEW_AS_COOKIE } from "@/lib/acting";
import { addDays, dayOf, fmtDayWeek, fmtMoney, fmtTime, timeOf } from "@/lib/dates";
import { requireRole } from "@/lib/session";
import { LogoMark, initials } from "@/components/Logo";
import { CHANNEL_LABELS, ROLE_LABELS, STATUS_LABELS, fmtMoment, typeLabel } from "../messages/labels";
import { payNowAction, quickReplyAction, viewAsAction } from "./actions";
import AutoRefresh from "./AutoRefresh";
import TestForm from "./TestForm";
import Select from "@/components/Select";
import styles from "./simulator.module.css";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const AREA: Record<string, string> = { trainer: "/trainer", member: "/member", client: "/client" };
const GYM_ADDRESS = "Spotter Fitness, Atlantic Ave";

export default async function SimulatorPage({ searchParams }: { searchParams: SP }) {
  await requireRole("owner");
  const sp = await searchParams;
  const chatId = Number(one(sp.chat)) || 0;
  const appId = Number(one(sp.app)) || 0;
  const screen = one(sp.screen);

  const db = await getDb();
  const now = await getNow(db);
  const today = dayOf(now);
  const N = notifications;
  const msgTime = sql<Date>`coalesce(${N.sentAt}, ${N.scheduledFor})`;

  // ---------- Chat list: one thread per recipient with visible messages ----------
  const visible = ne(N.status, "queued");
  const stats = await db
    .select({ userId: N.recipientUserId, total: sql<number>`count(*)::int`, unread: sql<number>`count(*) filter (where ${N.status} = 'delivered' and ${N.direction} = 'out')::int` })
    .from(N).where(visible).groupBy(N.recipientUserId);
  const lastRows = await db
    .selectDistinctOn([N.recipientUserId], { userId: N.recipientUserId, body: N.body, direction: N.direction, status: N.status, at: msgTime })
    .from(N).where(visible)
    .orderBy(N.recipientUserId, desc(msgTime), desc(N.id));
  const statBy = new Map(stats.map((s) => [s.userId, s]));
  const people = await db.select({ id: users.id, name: users.name, role: users.role, phone: users.phone }).from(users).orderBy(asc(users.name));
  const personBy = new Map(people.map((p) => [p.id, p]));
  const threads = lastRows
    .map((l) => ({ ...l, at: new Date(l.at), person: personBy.get(l.userId)!, unread: statBy.get(l.userId)?.unread ?? 0 }))
    .filter((t) => t.person)
    .sort((a, b) => b.at.getTime() - a.at.getTime());

  const chat = chatId ? personBy.get(chatId) : undefined;

  // ---------- Thread ----------
  type Msg = typeof N.$inferSelect;
  let thread: Msg[] = [];
  const invoiceInfo = new Map<number, { no: string; amount: number }>();
  const paymentStatus = new Map<number, string>();
  const sessionInfo = new Map<number, { trainer: string; time: string; day: string; focus: string | null }>();
  if (chat) {
    thread = (await db.select().from(N).where(and(eq(N.recipientUserId, chat.id), visible)).orderBy(desc(msgTime), desc(N.id)).limit(120)).reverse();
    const metaNums = (k: string) => [...new Set(thread.map((m) => Number((m.meta as Record<string, unknown> | null)?.[k])).filter((n) => n > 0))];
    const invIds = metaNums("invoiceId");
    if (invIds.length) {
      const rows = await db.select({ id: invoices.id, no: invoices.invoiceNo, amount: payments.amount }).from(invoices)
        .innerJoin(payments, eq(payments.id, invoices.paymentId)).where(inArray(invoices.id, invIds));
      for (const r of rows) invoiceInfo.set(r.id, { no: r.no, amount: r.amount });
    }
    const payIds = metaNums("paymentId");
    if (payIds.length) {
      const rows = await db.select({ id: payments.id, status: payments.status }).from(payments).where(inArray(payments.id, payIds));
      for (const r of rows) paymentStatus.set(r.id, r.status);
    }
    const sessIds = [...new Set(thread.filter((m) => m.type === "pt_1h").map((m) => Number((m.meta as Record<string, unknown> | null)?.sessionId)).filter((n) => n > 0))];
    if (sessIds.length) {
      const rows = await db.select({ id: ptSessions.id, at: ptSessions.scheduledAt, focus: ptSessions.focus, trainer: users.name }).from(ptSessions)
        .innerJoin(ptSchedules, eq(ptSchedules.id, ptSessions.scheduleId))
        .innerJoin(trainers, eq(trainers.id, ptSchedules.trainerId))
        .innerJoin(users, eq(users.id, trainers.userId))
        .where(inArray(ptSessions.id, sessIds));
      for (const r of rows) sessionInfo.set(r.id, { trainer: r.trainer, time: timeOf(r.at), day: dayOf(r.at), focus: r.focus });
    }
  }

  // ---------- Side log ----------
  const log = await db
    .select({ id: N.id, at: msgTime, type: N.type, channel: N.channel, status: N.status, direction: N.direction, name: users.name, role: users.role, userId: users.id })
    .from(N).innerJoin(users, eq(users.id, N.recipientUserId))
    .where(chat ? eq(N.recipientUserId, chat.id) : undefined)
    .orderBy(desc(msgTime), desc(N.id)).limit(14);

  // ---------- App simulator ----------
  const ptMembers = await db.select({ id: users.id }).from(members).innerJoin(users, eq(users.id, members.userId))
    .where(and(eq(members.hasPt, true), eq(members.type, "offline")));
  const ptSet = new Set(ptMembers.map((m) => m.id));
  const appGroups: [string, typeof people][] = [
    ["Trainers", people.filter((p) => p.role === "trainer")],
    ["PT members", people.filter((p) => p.role === "member" && ptSet.has(p.id))],
    ["Other members", people.filter((p) => p.role === "member" && !ptSet.has(p.id))],
    ["Online clients", people.filter((p) => p.role === "client")],
  ];
  const quick = ["alex@spotter.demo", "emma@spotter.demo", "ryan@spotter.demo"];
  const quickPeople = (await db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.email, quick)))
    .map((q) => personBy.get(q.id)!).filter(Boolean);
  const jar = await cookies();
  const viewAsId = Number(jar.get(VIEW_AS_COOKIE)?.value) || 0;
  const appUser = appId ? personBy.get(appId) : undefined;
  const appArea = appUser ? AREA[appUser.role] : undefined;
  const appReady = !!appUser && !!appArea && viewAsId === appUser.id;
  const appSrc = appArea ? (screen === "fees" ? `${appArea}/fees` : appArea) : "";

  const qs = (o: { chat?: number; app?: number }) => {
    const u = new URLSearchParams();
    if (o.chat) u.set("chat", String(o.chat));
    if (o.app) u.set("app", String(o.app));
    const s = u.toString();
    return `/owner/simulator${s ? `?${s}` : ""}`;
  };

  const dayLabel = (d: string) => (d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : fmtDayWeek(d));
  const roleClass = (role: string) => (role === "trainer" ? styles.trainer : role === "owner" ? styles.owner : "");

  return (
    <>
      <AutoRefresh ms={4000} />
      <div className="pagehead">
        <div>
          <h1>Simulator</h1>
          <p>Every message the reminder engine sends, exactly as members, trainers and you see it. Demo only: nothing here leaves this screen.</p>
        </div>
        <span className="sp" />
        <Link href="/owner/messages" className="btn btn-s"><MessageCircle size={16} />Full message log</Link>
        <Link href="/phone" className="btn btn-p"><Smartphone size={16} />Mobile simulator (/phone)</Link>
      </div>

      <section className={`${styles.sim} ${appUser ? styles.withApp : ""}`}>
        {/* ---------- Chat phone ---------- */}
        <div className={styles.phoneCol}>
          <span className={styles.caption}><span className={styles.dot} />Spotter Fitness · business chats</span>
          <div className={styles.phone}>
            <div className={styles.screen}>
              <div className={styles.statusbar} aria-hidden="true">
                <span className="num">{timeOf(now)}</span>
                <span className={styles.sbIcons}><Signal size={15} /><Wifi size={15} /><BatteryFull size={15} /></span>
              </div>

              {!chat ? (
                <section className={styles.view} aria-label="Chat list">
                  <div className={styles.clHead}>
                    <LogoMark size={36} />
                    <div><h2>Spotter Fitness</h2><small>Business chats · demo</small></div>
                  </div>
                  {threads.length === 0 ? (
                    <div className={styles.phoneEmpty}>
                      <MessageCircle size={28} aria-hidden="true" />
                      <b>No chats yet</b>
                      <span>Run the scheduler or send a test message and chats will appear here.</span>
                    </div>
                  ) : (
                    <ul className={styles.chatlist}>
                      {threads.map((t) => (
                        <li key={t.userId}>
                          <Link href={qs({ chat: t.userId, app: appId })} className={styles.chatItem}>
                            <span className={`${styles.cav} ${roleClass(t.person.role)}`}>{initials(t.person.name)}</span>
                            <span className={styles.ciMain}>
                              <span className={styles.ciName}>{t.person.name}<span className={styles.ciRole}>{ROLE_LABELS[t.person.role]}</span></span>
                              <span className={styles.ciPrev}>
                                {t.direction === "out" && <Tick status={t.status} />}
                                <span>{t.direction === "in" ? "You: " : ""}{t.body}</span>
                              </span>
                            </span>
                            <span className={`${styles.ciSide} ${t.unread ? styles.hasUnread : ""}`}>
                              <time className="num">{dayOf(t.at) === today ? timeOf(t.at) : dayLabel(dayOf(t.at))}</time>
                              {t.unread > 0 && <span className={styles.unread} aria-label={`${t.unread} unread`}>{t.unread}</span>}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : (
                <section className={styles.view} aria-label={`Chat with ${chat.name}`}>
                  <div className={styles.thHead}>
                    <Link href={qs({ app: appId })} className={styles.iconBtn} aria-label="Back to chats"><ArrowLeft size={18} /></Link>
                    <span className={`${styles.cav} ${styles.sm} ${roleClass(chat.role)}`}>{initials(chat.name)}</span>
                    <div><b>{chat.name}</b><small>{ROLE_LABELS[chat.role]}{chat.phone ? ` · ${chat.phone}` : " · no WhatsApp number"}</small></div>
                  </div>
                  <div className={styles.thBody} aria-live="polite">
                    <div className={styles.thInner}>
                      {thread.length === 0 && <div className={styles.dayTag}>No messages yet</div>}
                      {thread.map((m, i) => {
                        const at = m.sentAt ?? m.scheduledFor;
                        const d = dayOf(at);
                        const prev = thread[i - 1];
                        const newDay = !prev || dayOf(prev.sentAt ?? prev.scheduledFor) !== d;
                        const meta = (m.meta ?? {}) as Record<string, unknown>;
                        const inv = invoiceInfo.get(Number(meta.invoiceId));
                        const payId = Number(meta.paymentId);
                        const payOpen = payId ? paymentStatus.get(payId) !== "paid" : true;
                        const sess = m.type === "pt_1h" ? sessionInfo.get(Number(meta.sessionId)) : undefined;
                        const fallback = typeof meta.fallback === "string" ? meta.fallback : null;
                        return (
                          <div key={m.id} className={styles.msgWrap}>
                            {newDay && <div className={styles.dayTag}>{dayLabel(d)}</div>}
                            {fallback && <div className={styles.sys}><AlertCircle size={14} />{fallback}</div>}
                            <div className={`${styles.bub} ${m.direction === "in" ? styles.in : styles.out} ${m.status === "failed" ? styles.failed : ""}`}>
                              {m.direction === "out" && m.channel !== "whatsapp" && (
                                <span className={styles.via}>via {CHANNEL_LABELS[m.channel]?.[0] ?? m.channel}</span>
                              )}
                              <p>{m.body}</p>
                              {inv && typeof meta.invoiceId === "number" && (
                                <Link href={`/invoice/${meta.invoiceId}`} target="_blank" className={styles.doc}>
                                  <span className={styles.fi}><FileText size={18} /></span>
                                  <span><b>{inv.no}.pdf</b><small>Receipt · tap to open</small></span>
                                  <span className={styles.amt}>{fmtMoney(inv.amount)}</span>
                                </Link>
                              )}
                              {sess && (
                                <div className={styles.sess}>
                                  <div><User size={14} />{sess.trainer}{sess.focus ? ` · ${sess.focus}` : ""}</div>
                                  <div><Clock3 size={14} />{dayLabel(sess.day)}, {fmtTime(sess.time)}</div>
                                  <div><MapPin size={14} />{GYM_ADDRESS}</div>
                                </div>
                              )}
                              {meta.cta === "pay" && m.direction === "out" && m.status !== "failed" && (
                                payOpen ? (
                                  <form action={payNowAction}>
                                    <input type="hidden" name="userId" value={chat.id} />
                                    <button type="submit" className={styles.pay}><CreditCard size={16} />Pay now</button>
                                  </form>
                                ) : (
                                  <span className={styles.paid}><Check size={14} />Paid</span>
                                )
                              )}
                              <span className={styles.meta}>
                                <span className="num">{timeOf(at)}</span>
                                {m.direction === "out" && <Tick status={m.status} />}
                              </span>
                              {m.status === "failed" && m.error && <span className={styles.err}>{m.error}</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  {chat.role !== "owner" ? (
                    <div className={styles.qr}>
                      <small>Tap to reply as {chat.name.split(" ")[0]}</small>
                      <div className={styles.qrChips}>
                        {([["paid", "Paid", Check], ["reschedule", "Reschedule", CalendarClock], ["thanks", "Thanks", ThumbsUp]] as const).map(([kind, label, Icon]) => (
                          <form key={kind} action={quickReplyAction}>
                            <input type="hidden" name="userId" value={chat.id} />
                            <input type="hidden" name="kind" value={kind} />
                            <button type="submit" className={styles.qrChip}><Icon size={15} />{label}</button>
                          </form>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className={styles.composer}><span>Messages are sent by Spotter AI</span><Lock size={16} /></div>
                  )}
                </section>
              )}
              <span className={styles.homebar} aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* ---------- App phone ---------- */}
        {appUser && (
          <div className={styles.phoneCol}>
            <span className={styles.caption}><span className={styles.dot} />{appUser.name}&apos;s app · {ROLE_LABELS[appUser.role]}</span>
            <div className={styles.phone}>
              <div className={`${styles.screen} ${styles.appScreen}`}>
                {appReady ? (
                  <iframe key={`${appUser.id}-${screen}`} src={appSrc} title={`${appUser.name}'s app`} className={styles.frame} />
                ) : (
                  <div className={styles.phoneEmpty}>
                    <Smartphone size={28} aria-hidden="true" />
                    <b>Load {appUser.name.split(" ")[0]}&apos;s app</b>
                    <form action={viewAsAction}>
                      <input type="hidden" name="userId" value={appUser.id} />
                      <input type="hidden" name="chat" value={chatId || ""} />
                      <button type="submit" className={styles.pay}>Open preview</button>
                    </form>
                  </div>
                )}
              </div>
            </div>
            <div className={styles.appLinks}>
              {appReady && appArea && <Link href={appSrc} className="btn btn-s btn-sm"><ExternalLink size={14} />Open full screen</Link>}
              <Link href={qs({ chat: chatId })} className="btn btn-s btn-sm">Close app</Link>
            </div>
          </div>
        )}

        {/* ---------- Side column ---------- */}
        <div className={styles.sideCol}>
          <section className="panel">
            <div className="panel-h">
              <h2>Open the app as…</h2>
              <span className="meta">See exactly what they see</span>
            </div>
            <div className="panel-b">
              <div className={`${styles.quick} hide-m`}>
                {quickPeople.map((p) => (
                  <form key={p.id} action={viewAsAction}>
                    <input type="hidden" name="userId" value={p.id} />
                    <input type="hidden" name="chat" value={chatId || ""} />
                    <button type="submit" className={`chip ${appUser?.id === p.id ? "on" : ""}`}>{p.name} · {ROLE_LABELS[p.role]}</button>
                  </form>
                ))}
              </div>
              <form action={viewAsAction} className={styles.viewAs}>
                <input type="hidden" name="chat" value={chatId || ""} />
                <div className="field">
                  <span>Person</span>
                  <Select name="userId" label="Person" placeholder="Choose a trainer, member or client" searchable defaultValue={appUser ? String(appUser.id) : ""}
                    options={appGroups.flatMap(([label, list]) => list.map((p) => ({ value: String(p.id), label: p.name, hint: String(label) })))} />
                </div>
                <div className={styles.viewAsBtns}>
                  <button type="submit" name="mode" value="preview" className="btn btn-ink"><Smartphone size={16} />Preview here</button>
                  <button type="submit" name="mode" value="open" className="btn btn-s"><ExternalLink size={16} />Open their app</button>
                </div>
              </form>
              <p className={styles.tip}>
                <b>Presenter tip:</b> keep the chat phone and the app phone side by side. Tap <i>Pay now</i> on a fee reminder, pay in the app, and the receipt lands in the chat a few seconds later.
              </p>
            </div>
          </section>

          <section className="panel">
            <div className="panel-h">
              <h2>{chat ? `Messages to ${chat.name.split(" ")[0]}` : "Recent messages"}</h2>
              <span className="sp" />
              <span className="badge b-volt">WhatsApp first → SMS → email</span>
            </div>
            {log.length === 0 ? (
              <div className="empty">No messages yet. Run the scheduler or send a test below.</div>
            ) : (
              <div className={`panel-b tablewrap ${styles.logWrap}`}>
                <table className="tbl">
                  <thead><tr><th>Time</th><th>Recipient</th><th>Type</th><th>Channel</th><th>Status</th></tr></thead>
                  <tbody>
                    {log.map((r) => {
                      const [tl, tb] = typeLabel(r.type);
                      const [cl, cb] = CHANNEL_LABELS[r.channel] ?? [r.channel, "b-muted"];
                      const [sl, sb] = STATUS_LABELS[r.status] ?? [r.status, "b-muted"];
                      return (
                        <tr key={r.id}>
                          <td data-label="Time" className={styles.logTime}>{fmtMoment(new Date(r.at))}</td>
                          <td data-label="Recipient"><Link href={qs({ chat: r.userId, app: appId })} className={styles.logWho}><b>{r.name}</b><span>{ROLE_LABELS[r.role]}{r.direction === "in" ? " · reply" : ""}</span></Link></td>
                          <td data-label="Type"><span className={`badge ${tb}`}>{tl}</span></td>
                          <td data-label="Channel"><span className={`badge ${cb}`}>{cl}</span></td>
                          <td data-label="Status"><span className={`badge ${sb}`}>{sl}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <TestForm key={chat?.id ?? 0} people={people.map(({ id, name, role }) => ({ id, name, role }))} defaultUserId={chat?.id} />
        </div>
      </section>
    </>
  );
}

function Tick({ status }: { status: string }) {
  if (status === "failed") return <AlertCircle size={14} className={styles.tickFailed} aria-label="Failed" />;
  if (status === "read") return <CheckCheck size={14} className={styles.tickRead} aria-label="Read" />;
  if (status === "delivered") return <CheckCheck size={14} aria-label="Delivered" />;
  if (status === "sent") return <Check size={14} aria-label="Sent" />;
  return <Clock3 size={13} aria-label="Queued" />;
}
