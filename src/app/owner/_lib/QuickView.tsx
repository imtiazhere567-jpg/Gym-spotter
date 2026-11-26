"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, ChevronLeft, ChevronRight, Dumbbell, ExternalLink, FileText, Mail, MessageCircle, Phone, Search, Smartphone, X } from "lucide-react";
import { initials } from "@/components/Logo";
import { MarkPaidButton, RemindButton } from "./FeeButtons";
import { listQuick, memberQuick, messageQuick, monthQuick, resendMessage, type ListKind, type ListQuick, type MemberQuick, type MessageQuick, type MonthQuick } from "./quick-actions";
import { useToast } from "@/components/Toast";

/* Owner pop-ups: KPI lists (paginated), member quick view (rows / PT sessions / list rows) and month summary (chart bars).
   QuickViewProvider sits in the owner layout; triggers below open it. */

type Target =
  | { kind: "member"; memberId: number; sessionId?: number }
  | { kind: "month"; ym: string }
  | { kind: "list"; list: ListKind; page: number; q: string }
  | { kind: "message"; id: number }
  | null;
const Ctx = createContext<(t: Target) => void>(() => {});
export const useQuickView = () => useContext(Ctx);

export function QuickViewProvider({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<Target>(null);
  const [back, setBack] = useState<Target>(null);
  const [member, setMember] = useState<MemberQuick | null>(null);
  const [month, setMonth] = useState<MonthQuick | null>(null);
  const [list, setList] = useState<ListQuick | null>(null);
  const [message, setMessage] = useState<MessageQuick | null>(null);
  const [loading, start] = useTransition();
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  const load = useCallback((t: Target) => {
    setTarget(t);
    setMember(null);
    setMonth(null);
    setMessage(null);
    if (!t) return;
    start(async () => {
      if (t.kind === "member") setMember(await memberQuick(t.memberId, t.sessionId));
      else if (t.kind === "month") setMonth(await monthQuick(t.ym));
      else if (t.kind === "message") setMessage(await messageQuick(t.id));
      else setList(await listQuick(t.list, t.page, t.q));
    });
  }, []);
  const open = useCallback((t: Target) => {
    lastFocus.current = document.activeElement as HTMLElement | null;
    setBack(null);
    setList(null);
    load(t);
  }, [load]);
  const close = useCallback(() => { setTarget(null); setBack(null); lastFocus.current?.focus?.(); }, []);
  const goList = (page: number, q: string) => target?.kind === "list" && load({ ...target, page, q });
  const fromList = (memberId: number) => { setBack(target); load({ kind: "member", memberId }); };
  const goBack = () => { const b = back; setBack(null); load(b); };

  useEffect(() => {
    if (!target) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target, close]);

  // Refresh the open member card after an action (Mark as Paid / Remind) re-renders the page.
  const refresh = () => target?.kind === "member" && start(async () => setMember(await memberQuick(target.memberId, target.sessionId)));

  return (
    <Ctx.Provider value={open}>
      {children}
      {target && (
        <>
          <div className="scrim" onClick={close} />
          <div className="qv" role="dialog" aria-modal="true" aria-labelledby="qv-title">
            <button ref={closeRef} type="button" className="qv-close" onClick={close} aria-label="Close"><X size={18} /></button>
            {back && <button type="button" className="qv-back" onClick={goBack}><ArrowLeft size={15} />Back to list</button>}
            {target.kind === "list" && (list ? <ListCard l={list} busy={loading} q={target.q} onPage={(p) => goList(p, target.q)} onSearch={(q) => goList(1, q)} onRow={fromList} /> : <div className="qv-loading">Loading…</div>)}
            {target.kind !== "list" && loading && !member && !month && !message && <div className="qv-loading">Loading…</div>}
            {target.kind === "message" && message && <MessageCard m={message} onMember={(id) => { setBack(target); load({ kind: "member", memberId: id }); }} />}
            {target.kind === "member" && member && <MemberCard m={member} onAction={refresh} />}
            {target.kind === "member" && !loading && !member && <div className="qv-loading">This member no longer exists.</div>}
            {target.kind === "month" && month && <MonthCard m={month} />}
          </div>
        </>
      )}
    </Ctx.Provider>
  );
}

function MemberCard({ m, onAction }: { m: MemberQuick; onAction: () => void }) {
  return (
    <div className="qv-body" onClickCapture={(e) => { if ((e.target as HTMLElement).closest("button.btn")) setTimeout(onAction, 900); }}>
      <div className="qv-head">
        <div className="av av-lg">{initials(m.name)}</div>
        <div style={{ minWidth: 0 }}>
          <h2 id="qv-title">{m.name}</h2>
          <div className="qv-badges">
            <span className={`badge ${m.type === "online" ? "b-info" : "b-muted"}`}>{m.type === "online" ? "Online client" : "Offline member"}</span>
            {m.trainer && m.schedule && <span className="badge b-volt">PT</span>}
            <span className={`badge ${m.fee_state.badge}`}>{m.fee_state.label}</span>
            {m.status === "frozen" && <span className="badge b-muted">Frozen</span>}
          </div>
        </div>
      </div>

      {m.session && (
        <div className="qv-session">
          <CalendarClock size={16} />
          <div><b>{m.session.when}</b><span>with {m.session.trainer}{m.session.focus ? ` · ${m.session.focus}` : ""} · {m.session.status === "done" ? "Done" : m.session.status === "missed" ? "Missed" : "Upcoming"}</span></div>
        </div>
      )}

      <dl className="qv-grid">
        <div><dt>Plan</dt><dd>{m.packageName} · {m.fee}</dd></div>
        <div><dt>Member since</dt><dd>{m.joined}</dd></div>
        <div><dt>Next fee</dt><dd>{m.due ? `${m.due} · ${m.dueAmount}` : "—"}</dd></div>
        <div><dt>Last payment</dt><dd>{m.lastPaid ?? "None yet"}{m.lastInvoice ? ` · ${m.lastInvoice.no}` : ""}</dd></div>
        <div><dt>Total paid</dt><dd>{m.paidTotal}</dd></div>
        <div><dt>{m.schedule ? "Personal trainer" : "Coach"}</dt><dd>{m.trainer ? `${m.trainer}${m.schedule ? ` · ${m.schedule}` : ""}` : "—"}</dd></div>
        {m.diet && <div><dt>Diet plan</dt><dd>{m.diet}</dd></div>}
        {m.goal && <div><dt>Goal</dt><dd>{m.goal}</dd></div>}
      </dl>

      <div className="qv-contact">
        {m.phone && <span><Phone size={14} />{m.phone}</span>}
        <span><Mail size={14} />{m.email}</span>
      </div>

      {m.messages.length > 0 && (
        <div className="qv-msgs">
          <span className="label">Latest messages</span>
          {m.messages.map((x) => (
            <div key={x.id} className="qv-msg"><MessageCircle size={14} /><div><small>{x.when} · {x.channel === "whatsapp" ? "WhatsApp" : x.channel.toUpperCase()}{x.status === "failed" ? " · failed" : ""}</small><p>{x.body}</p></div></div>
          ))}
        </div>
      )}

      <div className="qv-actions">
        {m.openPaymentId && <RemindButton paymentId={m.openPaymentId} name={m.name} />}
        {m.openPaymentId && <MarkPaidButton paymentId={m.openPaymentId} name={m.name} />}
        {m.lastInvoice && <Link className="btn btn-s btn-sm" href={`/invoice/${m.lastInvoice.id}`} target="_blank"><FileText size={14} />Last receipt</Link>}
        <Link className="btn btn-s btn-sm" href={`/phone?m=${m.memberId}`}><Smartphone size={14} />Phone</Link>
        <Link className="btn btn-ink btn-sm" href={`/owner/members/${m.memberId}`}><ExternalLink size={14} />Full profile</Link>
      </div>
    </div>
  );
}

function MonthCard({ m }: { m: MonthQuick }) {
  return (
    <div className="qv-body">
      <div className="qv-head">
        <div className="qv-ic"><Dumbbell size={20} /></div>
        <div><span className="label">Fees collected</span><h2 id="qv-title">{m.label}</h2></div>
      </div>
      <div className="qv-stats">
        <div><span>Collected</span><b className="num">{m.total}</b></div>
        <div><span>Payments</span><b className="num">{m.count}</b></div>
        <div><span>Average</span><b className="num">{m.avg}</b></div>
      </div>
      {m.count === 0 ? (
        <p className="muted">No payments were collected in {m.label}.</p>
      ) : (
        <>
          <span className="label">By payment method</span>
          <div className="qv-bars">
            {m.byMethod.map((x) => (
              <div key={x.label}><span>{x.label}</span><i><em style={{ width: `${x.pct}%` }} /></i><b className="num">{x.amount}</b></div>
            ))}
          </div>
          <span className="label">By plan</span>
          <div className="qv-chips">{m.byPackage.map((x) => <span key={x.label} className="chip">{x.label} · {x.count} · {x.amount}</span>)}</div>
          <span className="label">Latest payments</span>
          <ul className="qv-list">
            {m.recent.map((r, i) => (
              <li key={i}><Link href={`/owner/members/${r.memberId}`}>{r.name}</Link><span>{r.day}{r.invoiceNo ? ` · ${r.invoiceNo}` : ""}</span><b className="num">{r.amount}</b></li>
            ))}
          </ul>
        </>
      )}
      <div className="qv-actions">
        <Link className="btn btn-ink btn-sm" href={`/owner/fees?tab=paid&month=${m.ym}`}><ExternalLink size={14} />All {m.count} payments</Link>
      </div>
    </div>
  );
}

function ListCard({ l, busy, q, onPage, onSearch, onRow }: { l: ListQuick; busy: boolean; q: string; onPage: (p: number) => void; onSearch: (q: string) => void; onRow: (memberId: number) => void }) {
  const [text, setText] = useState(q);
  // Search as you type (short debounce).
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => onSearch(text), 300);
    return () => clearTimeout(t);
  }, [text, q, onSearch]);
  const from = l.total === 0 ? 0 : (l.page - 1) * l.pageSize + 1;
  const to = Math.min(l.total, l.page * l.pageSize);
  const nums = Array.from({ length: l.pages }, (_, i) => i + 1).filter((n) => n === 1 || n === l.pages || Math.abs(n - l.page) <= 1);
  return (
    <div className="qv-body">
      <div className="qv-head" style={{ alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <h2 id="qv-title">{l.title}</h2>
          <p className="muted" style={{ fontSize: 13, marginTop: 2 }}>{l.summary}</p>
        </div>
      </div>
      <label className="qv-search" htmlFor="qv-q">
        <Search size={15} aria-hidden="true" />
        <span className="sr-only">Search by name</span>
        <input id="qv-q" type="search" placeholder="Search by name…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      </label>
      <ul className={`qv-rows ${busy ? "is-busy" : ""}`}>
        {l.rows.length === 0 && <li className="qv-none">{text ? `No one matches “${text}”.` : "Nothing here right now."}</li>}
        {l.rows.map((r, i) => (
          <li key={`${r.memberId}-${i}`}>
            <button type="button" onClick={() => r.memberId && onRow(r.memberId)} disabled={!r.memberId} title={r.memberId ? undefined : "Not a member"}>
              <span className="av">{initials(r.name)}</span>
              <span className="qv-rmain"><b>{r.name}</b><small>{r.line}</small></span>
              {r.badge && <span className={`badge ${r.badge.cls}`}>{r.badge.label}</span>}
              {r.amount && <b className="num qv-amt">{r.amount}</b>}
            </button>
          </li>
        ))}
      </ul>
      <div className="pager" style={{ padding: "4px 0 0", borderTop: 0 }}>
        <span className="pager-info">Showing {from}–{to} of {l.total}</span>
        {l.pages > 1 && (
          <nav className="pager-nav" aria-label="Pages">
            <button type="button" className={l.page === 1 ? "off" : ""} disabled={l.page === 1} onClick={() => onPage(l.page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
            {nums.map((n, i) => (
              <span key={n} style={{ display: "contents" }}>
                {i > 0 && n - nums[i - 1] > 1 && <span className="gap">…</span>}
                <button type="button" className={n === l.page ? "on" : ""} aria-current={n === l.page ? "page" : undefined} onClick={() => onPage(n)}>{n}</button>
              </span>
            ))}
            <button type="button" className={l.page === l.pages ? "off" : ""} disabled={l.page === l.pages} onClick={() => onPage(l.page + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
          </nav>
        )}
      </div>
      <div className="qv-actions">
        <span className="muted" style={{ fontSize: 12, flex: 1, alignSelf: "center" }}>Click a name for details</span>
        <Link className="btn btn-s btn-sm" href={l.fullHref}><ExternalLink size={14} />Open full page</Link>
      </div>
    </div>
  );
}

/** A dashboard KPI card that opens its list in a pop-up. */
export function KpiCard({ list, className, label, children }: { list: ListKind; className?: string; label: string; children: React.ReactNode }) {
  const open = useQuickView();
  return (
    <button type="button" className={`kpi kpi-btn ${className ?? ""}`} aria-label={label} onClick={() => open({ kind: "list", list, page: 1, q: "" })}>
      {children}
    </button>
  );
}

/** A text button (looks like a link) that opens a list pop-up, e.g. "View all". */
export function ListLink({ list, children }: { list: ListKind; children: React.ReactNode }) {
  const open = useQuickView();
  return <button type="button" className="link" onClick={() => open({ kind: "list", list, page: 1, q: "" })}>{children}</button>;
}

/** A block (e.g. a message) that opens the member pop-up, or a list pop-up when it isn't about a member. */
export function QuickBox({ memberId, sessionId, list, children, className, style, label }: { memberId?: number; sessionId?: number; list?: ListKind; children: React.ReactNode; className?: string; style?: React.CSSProperties; label?: string }) {
  const open = useQuickView();
  const go = () => (memberId ? open({ kind: "member", memberId, sessionId }) : list ? open({ kind: "list", list, page: 1, q: "" }) : undefined);
  return (
    <div className={`clickable-box ${className ?? ""}`} style={style} aria-label={label} role="button" tabIndex={0} onClick={(e) => { if (!isControl(e.target)) go(); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }}>
      {children}
    </div>
  );
}

const STATUS_TXT: Record<string, [string, string]> = { queued: ["Queued", "b-muted"], sent: ["Sent", "b-info"], delivered: ["Delivered", "b-paid"], read: ["Read", "b-paid"], failed: ["Failed", "b-over"] };
const ROLE_TXT: Record<string, string> = { owner: "Owner", trainer: "Trainer", member: "Member", client: "Online client" };

function MessageCard({ m, onMember }: { m: MessageQuick; onMember: (memberId: number) => void }) {
  const toast = useToast();
  const [busy, start] = useTransition();
  const st = STATUS_TXT[m.status] ?? [m.status, "b-muted"];
  const channel = m.channel === "whatsapp" ? "WhatsApp" : m.channel.toUpperCase();
  return (
    <div className="qv-body">
      <div className="qv-head">
        <div className="av av-lg">{initials(m.recipient.name)}</div>
        <div style={{ minWidth: 0 }}>
          <span className="label">{m.direction === "in" ? "Reply from" : "Message to"}</span>
          <h2 id="qv-title">{m.recipient.name}</h2>
          <div className="qv-badges">
            <span className="badge b-muted">{ROLE_TXT[m.recipient.role] ?? m.recipient.role}</span>
            <span className="badge b-info">{channel}</span>
            <span className={`badge ${st[1]}`}>{st[0]}</span>
          </div>
        </div>
      </div>
      <div className="msg-phone">
        <div className={`msg-bubble ${m.direction === "in" ? "msg-in" : ""}`}>
          <p>{m.body}</p>
          {m.invoice && <span className="msg-att"><FileText size={14} />{m.invoice.no}.pdf</span>}
          {m.link && <span className="msg-att">{m.link.kind === "invoice" ? <FileText size={14} /> : <Smartphone size={14} />}{m.link.label}</span>}
          <small>{m.sent ?? m.scheduled}</small>
        </div>
      </div>
      {m.error && <div className="msg-err"><b>Not delivered:</b> {m.error}</div>}
      <dl className="qv-grid">
        <div><dt>Scheduled</dt><dd>{m.scheduled}</dd></div>
        <div><dt>{m.status === "failed" ? "Failed" : "Sent"}</dt><dd>{m.sent ?? "Not yet"}</dd></div>
        <div><dt>Type</dt><dd>{m.type.replace(/_/g, " ")}</dd></div>
        <div><dt>WhatsApp number</dt><dd>{m.recipient.phone ?? "—"}</dd></div>
      </dl>
      <div className="qv-actions">
        {m.direction === "out" && <button type="button" className="btn btn-s btn-sm" disabled={busy} onClick={() => start(async () => toast((await resendMessage(m.id)).message))}>{busy ? "Sending…" : "Resend"}</button>}
        <Link className="btn btn-s btn-sm" href={`/owner/simulator?chat=${m.recipient.userId}`}><Smartphone size={14} />Open chat</Link>
        {m.recipient.memberId && <button type="button" className="btn btn-ink btn-sm" onClick={() => onMember(m.recipient.memberId!)}><ExternalLink size={14} />Member details</button>}
      </div>
    </div>
  );
}

/** A message-log row that opens the message pop-up. */
export function MessageRow({ id, children, className }: { id: number; children: React.ReactNode; className?: string }) {
  const open = useQuickView();
  return (
    <tr className={`clickable ${className ?? ""}`} tabIndex={0} aria-label="Show message details"
      onClick={(e) => { if (!isControl(e.target)) open({ kind: "message", id }); }}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); open({ kind: "message", id }); } }}>
      {children}
    </tr>
  );
}

/* ---------- Triggers ---------- */

const isControl = (el: EventTarget | null) => !!(el as HTMLElement | null)?.closest?.("a, button, input, select, textarea, label, form");

/** A table row that opens the member quick view (clicks on buttons/links inside it still work normally). */
export function QuickRow({ memberId, children, className }: { memberId: number; children: React.ReactNode; className?: string }) {
  const open = useQuickView();
  return (
    <tr className={`clickable ${className ?? ""}`} tabIndex={0} aria-label="Show member details"
      onClick={(e) => { if (!isControl(e.target)) open({ kind: "member", memberId }); }}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); open({ kind: "member", memberId }); } }}>
      {children}
    </tr>
  );
}

/** A list item (e.g. a PT session) that opens the member quick view, optionally with session details. */
export function QuickItem({ memberId, sessionId, children, className }: { memberId: number; sessionId?: number; children: React.ReactNode; className?: string }) {
  const open = useQuickView();
  return (
    <li className={`clickable ${className ?? ""}`} tabIndex={0} role="button" aria-label="Show details"
      onClick={(e) => { if (!isControl(e.target)) open({ kind: "member", memberId, sessionId }); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open({ kind: "member", memberId, sessionId }); } }}>
      {children}
    </li>
  );
}

/** An SVG chart bar group that opens the month summary. */
export function MonthBar({ ym, label, children }: { ym: string; label: string; children: React.ReactNode }) {
  const open = useQuickView();
  return (
    <g className="bar-click" role="button" tabIndex={0} aria-label={`Details for ${label}`}
      onClick={() => open({ kind: "month", ym })}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open({ kind: "month", ym }); } }}>
      {children}
    </g>
  );
}
