"use client";
import { useActionState, useCallback, useEffect, useState, useTransition } from "react";
import {
  CalendarDays, Check, CheckCircle2, Copy, CreditCard, KeyRound, Mail, MessageCircle, MessageSquareText, Plug, Send,
  ShieldCheck, Unplug, Webhook, X,
} from "lucide-react";
import Dropdown from "@/components/Dropdown";
import { useConfirm } from "@/components/Confirm";
import { useToast } from "@/components/Toast";
import type { EmailIntegration, SecretInfo, SmsIntegration, StripeIntegration, WhatsAppIntegration } from "@/lib/settings";
import {
  connectEmailAction, connectSmsAction, connectStripeAction, connectWhatsAppAction, disconnectAction, sendTestAction,
  type AppKey, type ConnectState,
} from "./actions";
import a from "../members/add-member.module.css";
import s from "../settings/settings.module.css";

type Props = {
  whatsapp: WhatsAppIntegration; sms: SmsIntegration; email: EmailIntegration; stripe: StripeIntegration;
  origin: string; newVerifyToken: string; ownerPhone: string;
};

const since = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }) : "");

function Status({ on, soon }: { on?: boolean; soon?: boolean }) {
  if (soon) return <span className="badge b-info">Coming soon</span>;
  return on ? <span className="badge b-paid"><CheckCircle2 size={12} />Connected (demo)</span> : <span className="badge b-muted">Not connected</span>;
}

export default function ConnectApps(p: Props) {
  const [open, setOpen] = useState<AppKey | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const btn = (k: AppKey, on: boolean, primary = false) => (
    <button type="button" className={`btn ${on ? "btn-s" : primary ? "btn-p" : "btn-ink"}`} onClick={() => setOpen(k)} aria-haspopup="dialog">
      {on ? <><KeyRound size={16} />Manage</> : <><Plug size={16} />Connect</>}
    </button>
  );

  return (
    <>
      <div className={s.apps}>
        {/* WhatsApp: primary */}
        <article className={`${s.app} ${s.appPrimary}`}>
          <div className={s.appMain}>
            <div className={s.appTop}>
              <span className={s.appIc} aria-hidden="true"><MessageCircle size={24} /></span>
              <div><h2>WhatsApp Business</h2><small>Main channel · Meta Cloud API or Twilio</small></div>
              <Status on={p.whatsapp.connected} />
            </div>
            <p>Send fee reminders, invoices, session reminders and diet plans from your own business number. Members reply in the same chat.</p>
            {p.whatsapp.connected && (
              <div className={s.appMeta}>
                <span>Number <b>{p.whatsapp.waNumber}</b></span>
                <span>Provider <b>{p.whatsapp.provider === "meta" ? "Meta Cloud API" : "Twilio"}</b>{p.whatsapp.connectedAt && <> · since {since(p.whatsapp.connectedAt)}</>}</span>
              </div>
            )}
            <div className={s.appActions}>{btn("whatsapp", p.whatsapp.connected, true)}</div>
          </div>
          <ul className={s.uses} aria-label="What WhatsApp sends">
            <li><Check size={15} />3-day, due-day and overdue fee reminders</li>
            <li><Check size={15} />Invoices with a pay-online link and receipts</li>
            <li><Check size={15} />PT session reminders and trainer day plans</li>
            <li><Check size={15} />Diet plans, meal reminders and follow-ups</li>
            <li><Check size={15} />Your 9 AM owner summary</li>
          </ul>
        </article>

        <article className={s.app}>
          <div className={s.appTop}>
            <span className={s.appIc} aria-hidden="true"><MessageSquareText size={22} /></span>
            <div><h2>SMS</h2><small>Twilio</small></div>
            <Status on={p.sms.connected} />
          </div>
          <p>Backup text message when a member isn&apos;t on WhatsApp or a WhatsApp message fails.</p>
          {p.sms.connected && <div className={s.appMeta}><span>From <b>{p.sms.fromNumber}</b></span></div>}
          <div className={s.appActions}>{btn("sms", p.sms.connected)}</div>
        </article>

        <article className={s.app}>
          <div className={s.appTop}>
            <span className={s.appIc} aria-hidden="true"><Mail size={22} /></span>
            <div><h2>Email</h2><small>Resend</small></div>
            <Status on={p.email.connected} />
          </div>
          <p>Email invoices and receipts, and reach members who have no phone number on file.</p>
          {p.email.connected && <div className={s.appMeta}><span>From <b>{p.email.fromEmail}</b></span></div>}
          <div className={s.appActions}>{btn("email", p.email.connected)}</div>
        </article>

        <article className={s.app}>
          <div className={s.appTop}>
            <span className={s.appIc} aria-hidden="true"><CreditCard size={22} /></span>
            <div><h2>Payments</h2><small>Stripe</small></div>
            <Status on={p.stripe.connected} />
          </div>
          <p>Take card, Apple Pay and Google Pay on every invoice link. Paid fees are marked automatically.</p>
          {p.stripe.connected && <div className={s.appMeta}><span>Key <b>{p.stripe.publishableKey.slice(0, 12)}…</b></span></div>}
          <div className={s.appActions}>{btn("stripe", p.stripe.connected)}</div>
        </article>

        <article className={`${s.app} ${s.soon}`}>
          <div className={s.appTop}>
            <span className={s.appIc} aria-hidden="true"><CalendarDays size={22} /></span>
            <div><h2>Google Calendar</h2><small>Calendar sync</small></div>
            <Status soon />
          </div>
          <p>Put PT sessions straight into each trainer&apos;s calendar. We&apos;re working on it.</p>
          <div className={s.appActions}><button type="button" className="btn btn-s" disabled>Coming soon</button></div>
        </article>
      </div>

      {open === "whatsapp" && <WhatsAppDrawer {...p} onClose={close} />}
      {open === "sms" && <SmsDrawer v={p.sms} onClose={close} />}
      {open === "email" && <EmailDrawer v={p.email} onClose={close} />}
      {open === "stripe" && <StripeDrawer v={p.stripe} onClose={close} />}
    </>
  );
}

// ---------- shared drawer ----------
/** Controlled text field props (React resets uncontrolled fields after every form action, even on an error). */
function useField(initial: string) {
  const [value, setValue] = useState(initial);
  return { value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValue(e.target.value) };
}

function useConnect(action: (prev: ConnectState, f: FormData) => Promise<ConnectState>, onClose: () => void) {
  const [state, formAction, pending] = useActionState<ConnectState, FormData>(action, {});
  const toast = useToast();
  useEffect(() => {
    if (state.ok && state.message) { toast(state.message); onClose(); }
  }, [state, toast, onClose]);
  return { state, formAction, pending };
}

function Drawer({
  app, icon, title, sub, connected, onClose, action, pending, error, children, note,
}: {
  app: AppKey; icon: React.ReactNode; title: string; sub: string; connected: boolean; onClose: () => void;
  action: (f: FormData) => void; pending: boolean; error?: string; children: React.ReactNode; note: string;
}) {
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, start] = useTransition();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const disconnect = async () => {
    const ok = await confirm({ title: `Disconnect ${title}?`, message: "Saved keys are forgotten. Messages and payments fall back to the demo until you connect again.", confirmLabel: "Disconnect", danger: true });
    if (!ok) return;
    start(async () => {
      const r = await disconnectAction(app);
      toast(r.message ?? r.error ?? "Done");
      onClose();
    });
  };
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className={a.drawer} role="dialog" aria-modal="true" aria-labelledby={`cx-${app}`}>
        <form action={action} className={a.form}>
          <header className={a.head}>
            <span className={`${a.avatar} ${connected ? a.avatarOn : ""}`} aria-hidden="true">{icon}</span>
            <div className={a.headText}>
              <h2 id={`cx-${app}`}>{title}</h2>
              <p>{sub}</p>
            </div>
            <button type="button" className={a.x} onClick={onClose} aria-label="Close"><X size={18} /></button>
          </header>
          <div className={a.body}>
            {error && <div className={a.formErr} role="alert">{error}</div>}
            {connected && <div className={s.connected}><CheckCircle2 size={18} /><span>Connected (demo)</span></div>}
            {children}
          </div>
          <footer className={a.foot}>
            {connected
              ? <button type="button" className="btn btn-s" onClick={disconnect} disabled={busy} style={{ marginRight: "auto" }}><Unplug size={16} />{busy ? "Disconnecting…" : "Disconnect"}</button>
              : <span className={a.hint} style={{ marginRight: "auto" }}>{note}</span>}
            <button type="button" className="btn btn-s" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-p" disabled={pending}><Check size={17} />{pending ? "Saving…" : connected ? "Save" : "Connect"}</button>
          </footer>
        </form>
      </aside>
    </>
  );
}

function SecretField({ name, label, info, placeholder, hint }: { name: string; label: string; info: SecretInfo; placeholder: string; hint?: string }) {
  const f = useField("");
  return (
    <label className="field"><span>{label}</span>
      <input name={name} type="password" className="input" {...f} autoComplete="new-password" spellCheck={false}
        placeholder={info.set ? `••••••••${info.last4} · leave blank to keep` : placeholder} />
      {info.set
        ? <span className={s.secretSet}><ShieldCheck size={13} />Saved, ending in {info.last4}. Only the last 4 characters are kept.</span>
        : <span className={a.hint}>{hint ?? "Stored masked: only the last 4 characters are kept."}</span>}
    </label>
  );
}

function CopyField({ label, value, id }: { label: string; value: string; id: string }) {
  const toast = useToast();
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); toast(`${label} copied`); }
    catch { (document.getElementById(id) as HTMLInputElement | null)?.select(); }
  };
  return (
    <div className="field">
      <label htmlFor={id} className={a.lbl}>{label}</label>
      <div className={s.copy}>
        <input id={id} readOnly value={value} onFocus={(e) => e.target.select()} />
        <button type="button" onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}><Copy size={14} />Copy</button>
      </div>
    </div>
  );
}

// ---------- WhatsApp ----------
const PROVIDERS = [
  { value: "meta" as const, label: "Meta WhatsApp Cloud API", hint: "Direct from Meta · recommended" },
  { value: "twilio" as const, label: "Twilio", hint: "WhatsApp through your Twilio account" },
];

function WhatsAppDrawer({ whatsapp: w, origin, newVerifyToken, ownerPhone, onClose }: Props & { onClose: () => void }) {
  const { state, formAction, pending } = useConnect(connectWhatsAppAction, onClose);
  const f_waNumber = useField(w.waNumber);
  const f_phoneNumberId = useField(w.phoneNumberId);
  const f_businessAccountId = useField(w.businessAccountId);
  const [provider, setProvider] = useState<"meta" | "twilio">(w.provider);
  const [testTo, setTestTo] = useState(w.waNumber || ownerPhone);
  const [sending, start] = useTransition();
  const toast = useToast();
  const verify = w.verifyToken || newVerifyToken;
  const meta = provider === "meta";
  const test = () => start(async () => {
    const r = await sendTestAction(testTo);
    toast(r.ok ? r.message! : r.error ?? "Couldn't send the test.");
  });

  return (
    <Drawer app="whatsapp" icon={<MessageCircle size={22} />} title="WhatsApp Business" connected={w.connected} onClose={onClose}
      sub={w.connected ? `Sending from ${w.waNumber}` : "Send every reminder from your own business number."}
      action={formAction} pending={pending} error={state.error} note="Takes about 10 minutes the first time.">
      <section className={a.sec} aria-labelledby="wa-s0">
        <h3 id="wa-s0"><span>?</span>How to connect</h3>
        <ol className={s.steps}>
          {meta ? <>
            <li><span><b>Create a Meta app</b><small>At developers.facebook.com, create a Business app and link your Meta Business account.</small></span></li>
            <li><span><b>Add the WhatsApp product</b><small>In the app, add WhatsApp, register your gym&apos;s number and create a permanent access token (System user).</small></span></li>
            <li><span><b>Paste the IDs and token here</b><small>Copy the Phone number ID and WhatsApp Business account ID. Then set the webhook below in Meta so replies reach Spotter.</small></span></li>
          </> : <>
            <li><span><b>Open your Twilio console</b><small>Go to Messaging → Senders → WhatsApp senders.</small></span></li>
            <li><span><b>Register your WhatsApp number</b><small>Connect your gym&apos;s number to a WhatsApp sender (Twilio walks you through Meta approval).</small></span></li>
            <li><span><b>Paste the number and auth token here</b><small>Use the webhook below as the sender&apos;s incoming-message URL.</small></span></li>
          </>}
        </ol>
      </section>

      <section className={a.sec} aria-labelledby="wa-s1">
        <h3 id="wa-s1"><span>1</span>Provider &amp; number</h3>
        <div className={`field ${s.ddFull}`}>
          <span className={a.lbl}>Provider</span>
          <input type="hidden" name="provider" value={provider} />
          <Dropdown label="Provider" value={provider} onChange={setProvider} options={PROVIDERS} size="md" block />
        </div>
        <div className={a.row2}>
          <label className="field"><span>WhatsApp number</span>
            <input name="waNumber" type="tel" className="input" required {...f_waNumber} placeholder="+1 718 555 0100" autoComplete="off" />
          </label>
          {meta && (
            <label className="field"><span>Phone number ID</span>
              <input name="phoneNumberId" className="input num" inputMode="numeric" {...f_phoneNumberId} placeholder="e.g. 109876543210987" autoComplete="off" />
            </label>
          )}
        </div>
        {meta && (
          <label className="field"><span>WhatsApp Business account ID</span>
            <input name="businessAccountId" className="input num" inputMode="numeric" {...f_businessAccountId} placeholder="e.g. 102938475610293" autoComplete="off" />
          </label>
        )}
      </section>

      <section className={a.sec} aria-labelledby="wa-s2">
        <h3 id="wa-s2"><span>2</span>Access</h3>
        <SecretField name="token" label={meta ? "Permanent access token" : "Twilio auth token"} info={w.token} placeholder={meta ? "EAAG…" : "Your Twilio auth token"} />
      </section>

      <section className={a.sec} aria-labelledby="wa-s3">
        <h3 id="wa-s3"><span>3</span>Webhook</h3>
        <CopyField id="wa-hook" label="Webhook URL" value={`${origin}/api/whatsapp/webhook`} />
        <input type="hidden" name="verifyToken" value={verify} />
        <CopyField id="wa-verify" label="Verify token" value={verify} />
        <span className={a.hint}><Webhook size={12} style={{ verticalAlign: -2 }} /> Paste both into the webhook settings at {meta ? "Meta" : "Twilio"} and subscribe to <b>messages</b>.</span>
      </section>

      <section className={a.sec} aria-labelledby="wa-s4">
        <h3 id="wa-s4"><span>4</span>Send a test message</h3>
        <div className={s.testRow}>
          <input type="tel" className="input" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="+1 718 555 0123" aria-label="Phone number for the test" />
          <button type="button" className="btn btn-ink" onClick={test} disabled={sending || !testTo.trim()}><Send size={16} />{sending ? "Sending…" : "Send test"}</button>
        </div>
        <span className={a.hint}>In demo mode the test goes to your own chat in the Simulator, not a real phone.</span>
      </section>
    </Drawer>
  );
}

// ---------- SMS / Email / Stripe ----------
function SmsDrawer({ v, onClose }: { v: SmsIntegration; onClose: () => void }) {
  const { state, formAction, pending } = useConnect(connectSmsAction, onClose);
  const f_accountSid = useField(v.accountSid);
  const f_fromNumber = useField(v.fromNumber);
  return (
    <Drawer app="sms" icon={<MessageSquareText size={22} />} title="SMS · Twilio" connected={v.connected} onClose={onClose}
      sub="Backup texts when WhatsApp can't reach a member." action={formAction} pending={pending} error={state.error} note="Find these on your Twilio console home.">
      <section className={a.sec} aria-labelledby="sms-s1">
        <h3 id="sms-s1"><span>1</span>Twilio account</h3>
        <label className="field"><span>Account SID</span>
          <input name="accountSid" className="input num" required {...f_accountSid} placeholder="AC…" autoComplete="off" spellCheck={false} />
        </label>
        <SecretField name="authToken" label="Auth token" info={v.authToken} placeholder="Your Twilio auth token" />
      </section>
      <section className={a.sec} aria-labelledby="sms-s2">
        <h3 id="sms-s2"><span>2</span>Sender</h3>
        <label className="field"><span>From number</span>
          <input name="fromNumber" type="tel" className="input" required {...f_fromNumber} placeholder="+1 718 555 0199" autoComplete="off" />
        </label>
      </section>
    </Drawer>
  );
}

function EmailDrawer({ v, onClose }: { v: EmailIntegration; onClose: () => void }) {
  const { state, formAction, pending } = useConnect(connectEmailAction, onClose);
  const f_fromEmail = useField(v.fromEmail);
  return (
    <Drawer app="email" icon={<Mail size={22} />} title="Email · Resend" connected={v.connected} onClose={onClose}
      sub="Invoices and receipts by email." action={formAction} pending={pending} error={state.error} note="Verify your domain in Resend first.">
      <section className={a.sec} aria-labelledby="em-s1">
        <h3 id="em-s1"><span>1</span>Resend</h3>
        <SecretField name="apiKey" label="API key" info={v.apiKey} placeholder="re_…" />
        <label className="field"><span>From email</span>
          <input name="fromEmail" type="email" className="input" required {...f_fromEmail} placeholder="hello@spotterfitness.com" autoComplete="off" />
          <span className={a.hint}>Must be on a domain you verified in Resend.</span>
        </label>
      </section>
    </Drawer>
  );
}

function StripeDrawer({ v, onClose }: { v: StripeIntegration; onClose: () => void }) {
  const { state, formAction, pending } = useConnect(connectStripeAction, onClose);
  const f_publishableKey = useField(v.publishableKey);
  return (
    <Drawer app="stripe" icon={<CreditCard size={22} />} title="Payments · Stripe" connected={v.connected} onClose={onClose}
      sub="Card, Apple Pay and Google Pay on invoice links." action={formAction} pending={pending} error={state.error} note="Use test keys while you try it out.">
      <section className={a.sec} aria-labelledby="st-s1">
        <h3 id="st-s1"><span>1</span>API keys</h3>
        <label className="field"><span>Publishable key</span>
          <input name="publishableKey" className="input num" required {...f_publishableKey} placeholder="pk_test_…" autoComplete="off" spellCheck={false} />
        </label>
        <SecretField name="secretKey" label="Secret key" info={v.secretKey} placeholder="sk_test_…" />
        <span className={a.hint}>Find both under Developers → API keys in your Stripe dashboard.</span>
      </section>
    </Drawer>
  );
}
