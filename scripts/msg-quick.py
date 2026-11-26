"""One-off: message pop-up in QuickView + MessageRow trigger."""
import os
os.chdir(os.path.join(os.path.dirname(__file__), ".."))
p = "src/app/owner/_lib/QuickView.tsx"
s = open(p, encoding="utf8").read()

def rep(a, b):
    global s
    if a not in s:
        print("NO MATCH", a[:70])
    s = s.replace(a, b, 1)

rep('import { listQuick, memberQuick, monthQuick, type ListKind, type ListQuick, type MemberQuick, type MonthQuick } from "./quick-actions";',
    'import { listQuick, memberQuick, messageQuick, monthQuick, resendMessage, type ListKind, type ListQuick, type MemberQuick, type MessageQuick, type MonthQuick } from "./quick-actions";\nimport { useToast } from "@/components/Toast";')
rep('''  | { kind: "list"; list: ListKind; page: number; q: string }
  | null;''', '''  | { kind: "list"; list: ListKind; page: number; q: string }
  | { kind: "message"; id: number }
  | null;''')
rep('''  const [list, setList] = useState<ListQuick | null>(null);''', '''  const [list, setList] = useState<ListQuick | null>(null);
  const [message, setMessage] = useState<MessageQuick | null>(null);''')
rep('''    setMember(null);
    setMonth(null);
    if (!t) return;
    start(async () => {
      if (t.kind === "member") setMember(await memberQuick(t.memberId, t.sessionId));
      else if (t.kind === "month") setMonth(await monthQuick(t.ym));''', '''    setMember(null);
    setMonth(null);
    setMessage(null);
    if (!t) return;
    start(async () => {
      if (t.kind === "member") setMember(await memberQuick(t.memberId, t.sessionId));
      else if (t.kind === "month") setMonth(await monthQuick(t.ym));
      else if (t.kind === "message") setMessage(await messageQuick(t.id));''')
rep('''            {target.kind !== "list" && loading && !member && !month && <div className="qv-loading">Loading…</div>}''',
    '''            {target.kind !== "list" && loading && !member && !month && !message && <div className="qv-loading">Loading…</div>}
            {target.kind === "message" && message && <MessageCard m={message} onMember={(id) => { setBack(target); load({ kind: "member", memberId: id }); }} />}''')
rep('''/* ---------- Triggers ---------- */''', '''const STATUS_TXT: Record<string, [string, string]> = { queued: ["Queued", "b-muted"], sent: ["Sent", "b-info"], delivered: ["Delivered", "b-paid"], read: ["Read", "b-paid"], failed: ["Failed", "b-over"] };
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

/* ---------- Triggers ---------- */''')
open(p, "w", encoding="utf8").write(s)

css = open("src/app/globals.css", encoding="utf8").read()
if ".msg-phone" not in css:
    css += """
/* Message pop-up */
.msg-phone { background: radial-gradient(circle at 1px 1px, rgb(255 255 255 / .04) 1px, transparent 0) 0 0 / 16px 16px, var(--ink-950); border-radius: 14px; padding: 16px; display: flex; }
.msg-bubble { max-width: 90%; background: var(--ink-800); border: 1px solid var(--ink-700); color: #E9EDF2; border-radius: 16px 16px 16px 5px; padding: 10px 12px 6px; display: flex; flex-direction: column; gap: 6px; font-size: 14px; line-height: 1.45; }
.msg-bubble p { white-space: pre-line; margin: 0; }
.msg-bubble small { align-self: flex-end; font: 500 10.5px var(--f-mono); color: #8B95A3; }
.msg-bubble.msg-in { margin-left: auto; background: #1C2614; border-color: #34481A; border-radius: 16px 16px 5px 16px; }
.msg-att { display: inline-flex; align-items: center; gap: 6px; background: var(--volt-400); color: var(--ink-950); font-weight: 600; font-size: 12.5px; border-radius: 9px; padding: 6px 10px; }
.msg-err { background: var(--danger-bg); color: var(--danger); border-radius: 10px; padding: 9px 12px; font-size: 13px; }
"""
    open("src/app/globals.css", "w", encoding="utf8").write(css)
print("done")
