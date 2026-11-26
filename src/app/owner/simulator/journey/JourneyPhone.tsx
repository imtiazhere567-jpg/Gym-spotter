"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BatteryFull, CheckCheck, ExternalLink, FileText, Lock, MessageCircle, Signal, Smartphone, Wifi } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { viewAsMember } from "./actions";
import s from "./journey.module.css";

export type PhoneLink = { href: string; label: string; kind: "invoice" | "app" };
export type PhoneMsg = {
  id: number;
  body: string;
  time: string;
  day: string;
  direction: "out" | "in";
  invoice?: { id: number; no: string; amount: string } | null;
  link?: PhoneLink | null;
  linkPaid?: boolean;
  push?: boolean;
};

type View = { kind: "chat" } | { kind: "app"; src: string } | { kind: "web"; src: string; title: string };
type Banner = { id: number; from: "whatsapp" | "app"; text: string; open: View };

/** The member's own phone: WhatsApp chat with the gym, the Spotter app (PT members) and an in-phone browser for invoice links. */
export default function JourneyPhone({ userId, memberName, clock, hasApp, messages, appHome = "/member", appName = "Spotter" }: { userId: number; memberName: string; clock: string; hasApp: boolean; messages: PhoneMsg[]; appHome?: string; appName?: string }) {
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: "chat" });
  useEffect(() => { setView({ kind: "chat" }); }, [userId]);
  const [buzz, setBuzz] = useState(false);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [, start] = useTransition();
  const lastId = useRef<number | null>(null);
  const first = memberName.split(" ")[0];

  // The app screen shows this member (owner "View as").
  useEffect(() => { start(() => viewAsMember(userId)); }, [userId]);

  // Keep the phone live.
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 3500);
    return () => clearInterval(t);
  }, [router]);

  const newest = messages[messages.length - 1];
  useEffect(() => {
    if (!newest) return;
    const prev = lastId.current;
    lastId.current = newest.id;
    if (prev === null || newest.id <= prev) return;
    const fresh = messages.filter((m) => m.id > prev && m.direction === "out");
    if (!fresh.length) return;
    const list: Banner[] = [];
    for (const m of fresh.slice(-2)) {
      list.push({ id: m.id, from: "whatsapp", text: m.body, open: { kind: "chat" } });
      if (m.push && hasApp) list.push({ id: -m.id, from: "app", text: appText(m), open: { kind: "app", src: m.link?.kind === "app" && appHome === "/member" ? m.link.href : appHome } });
    }
    setBanners(list);
    setBuzz(true);
    try { navigator.vibrate?.([120, 80, 120]); } catch { /* not supported */ }
    const t1 = setTimeout(() => setBuzz(false), 700);
    const t2 = setTimeout(() => setBanners([]), 5000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [newest, messages, hasApp, appHome]);

  const openLink = (l: PhoneLink) =>
    setView(l.kind === "app" ? { kind: "app", src: l.href } : { kind: "web", src: l.href, title: "spotter.fit/invoice" });

  return (
    <div className={`${s.phone} ${buzz ? s.buzz : ""}`}>
      <div className={s.screen}>
        <div className={s.statusbar}>
          <span className="num">{clock.split("· ")[1] ?? ""}</span>
          <span className={s.sbIcons}><Signal size={14} /><Wifi size={14} /><BatteryFull size={16} /></span>
        </div>

        {banners.length > 0 && (
          <div className={s.banners}>
            {banners.map((b) => (
              <button key={b.id} type="button" className={s.banner} onClick={() => { setView(b.open); setBanners([]); }}>
                <span className={`${s.appIc} ${b.from === "app" ? s.appIcSpotter : s.appIcChat}`}>
                  {b.from === "app" ? <LogoMark size={30} /> : <MessageCircle size={18} />}
                </span>
                <span className={s.bannerMain}>
                  <span className={s.bannerTop}><b>{b.from === "app" ? "Spotter app" : "WhatsApp · Spotter Fitness"}</b><small>now</small></span>
                  <span className={s.bannerBody}>{b.text}</span>
                </span>
              </button>
            ))}
          </div>
        )}

        {view.kind === "chat" && (
          <>
            <div className={s.head}>
              <LogoMark size={36} />
              <div><b>Spotter Fitness</b><small>WhatsApp · business account</small></div>
            </div>
            <div className={s.body} aria-live="polite">
              <div className={s.inner}>
                {messages.length === 0 && <div className={s.dayTag}>No messages yet</div>}
                {messages.map((m, i) => (
                  <div key={m.id} className={s.wrap}>
                    {(i === 0 || messages[i - 1].day !== m.day) && <div className={s.dayTag}>{m.day}</div>}
                    <div className={`${s.bub} ${m.direction === "out" ? s.fromGym : s.fromMe}`}>
                      <p>{m.body}</p>
                      {m.invoice && (
                        <a href={`/invoice/${m.invoice.id}`} onClick={(e) => { e.preventDefault(); setView({ kind: "web", src: `/invoice/${m.invoice!.id}`, title: "spotter.fit/receipt" }); }} className={s.doc}>
                          <span className={s.fi}><FileText size={18} /></span>
                          <span><b>{m.invoice.no}.pdf</b><small>Receipt · tap to open</small></span>
                          <span className={s.amt}>{m.invoice.amount}</span>
                        </a>
                      )}
                      {m.link && (m.link.kind === "app" ? hasApp : true) && (
                        <button type="button" className={m.link.kind === "invoice" ? s.linkInvoice : s.linkApp} onClick={() => openLink(m.link!)}>
                          {m.link.kind === "invoice" ? <FileText size={16} /> : <Smartphone size={16} />}
                          <span>{m.linkPaid ? "Invoice · Paid ✓ · View" : m.link.label}</span>
                          <ExternalLink size={14} />
                        </button>
                      )}
                      <span className={s.meta}><span className="num">{m.time}</span>{m.direction === "in" && <CheckCheck size={14} />}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className={s.composer}><span>Message</span><Lock size={15} /></div>
          </>
        )}

        {view.kind !== "chat" && (
          <>
            <div className={s.webBar}>
              <button type="button" className={s.back} onClick={() => setView({ kind: "chat" })} aria-label="Back to WhatsApp"><ArrowLeft size={18} /></button>
              <span className={s.url}><Lock size={12} />{view.kind === "app" ? `Spotter app · ${first}` : view.title}</span>
            </div>
            <iframe key={view.src} src={view.src} title={view.kind === "app" ? "Spotter app" : "Invoice"} className={s.frame} />
          </>
        )}

        <div className={s.dock}>
          <button type="button" className={view.kind === "chat" ? s.dockOn : ""} onClick={() => setView({ kind: "chat" })}>
            <span className={`${s.appIc} ${s.appIcChat}`}><MessageCircle size={18} /></span>WhatsApp
          </button>
          {hasApp && (
            <button type="button" className={view.kind === "app" ? s.dockOn : ""} onClick={() => setView({ kind: "app", src: appHome })}>
              <span className={`${s.appIc} ${s.appIcSpotter}`}><LogoMark size={30} /></span>{appName}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function appText(m: PhoneMsg) {
  if (m.body.includes("diet plan")) return "New diet plan from your trainer. Tap to see your checklist.";
  if (m.body.startsWith("Session in 1 hour")) return m.body;
  if (m.body.startsWith("Welcome")) return "Welcome! Your trainer, sessions and diet plan are in the app.";
  if (m.body.includes("time:")) return m.body.replace(" Tick it off in your checklist.", "") + " Tap to tick it off.";
  return m.body;
}
