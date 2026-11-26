import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { BellRing, Info, LayoutDashboard, MessageCircle, Phone, Smartphone } from "lucide-react";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { DEMO_LOGIN, DEMO_MODE, getNow } from "@/lib/clock";
import { dayOf, fmtClock } from "@/lib/dates";
import { getSession } from "@/lib/session";
import { getLogo } from "@/lib/settings";
import { GymLogo, initials } from "@/components/Logo";
import DemoBar from "../owner/DemoBar";
import JourneyPhone from "../owner/simulator/journey/JourneyPhone";
import { listPeople, phoneMessages, profileOf } from "./data";
import PersonPicker from "./PersonPicker";
import s from "./phone.module.css";

export const metadata: Metadata = { title: "Mobile simulator" };
export const dynamic = "force-dynamic";

/** Standalone mobile simulator: pick anyone from the list and see their phone (WhatsApp + their app). */
export default async function PhonePage({ searchParams }: { searchParams: Promise<{ u?: string }> }) {
  const { u } = await searchParams;
  const session = await getSession();
  if (session?.role !== "owner") {
    const here = `/phone${u ? `?u=${u}` : ""}`;
    // Local demo: sign in as the owner automatically. Production: normal login.
    if (DEMO_LOGIN) redirect(`/api/dev-login?email=owner@spotter.demo&next=${encodeURIComponent(here)}`);
    redirect("/login");
  }
  const db = await getDb();
  const now = await getNow(db);
  const logo = await getLogo(db);
  const people = await listPeople(db);
  const fallback = (await db.query.users.findFirst({ where: eq(users.email, "alex@spotter.demo") }))?.id ?? people[0]?.userId ?? 0;
  const userId = people.some((p) => p.userId === Number(u)) ? Number(u) : (people.some((p) => p.userId === fallback) ? fallback : people[0]?.userId ?? 0);
  const person = people.find((p) => p.userId === userId);
  const [messages, profile] = await Promise.all([phoneMessages(db, userId), profileOf(db, userId, dayOf(now))]);

  const app = person?.kind === "trainer" ? { home: "/trainer", name: "Trainer" }
    : person?.kind === "client" ? { home: "/client", name: "Spotter" }
    : person?.kind === "pt" ? { home: "/member", name: "Spotter" } : null;
  const counts = { pt: 0, member: 0, client: 0, trainer: 0 };
  people.forEach((p) => counts[p.kind]++);

  return (
    <div className={s.page}>
      <header className={s.top}>
        <Link href="/phone" className={s.brand}><GymLogo logo={logo} size={28} /><b>spotter</b><span className="pill">AI</span><span className={s.tag}>Mobile simulator</span></Link>
        <span className={s.sp} />
        <Link href="/owner" className="btn btn-s btn-sm"><LayoutDashboard size={14} />Owner dashboard</Link>
      </header>
      {DEMO_MODE && <div className={s.bar}><DemoBar clock={fmtClock(now)} driftDays={Math.round((now.getTime() - Date.now()) / 86_400_000)} /></div>}

      <main className={s.main}>
        <div className={s.grid}>
          <div className={s.phoneCol}>
            <span className="label">{person ? `${person.name.split(" ")[0]}'s phone` : "Phone"}</span>
            {person && <JourneyPhone key={userId} userId={userId} memberName={person.name} clock={fmtClock(now)} hasApp={!!app} appHome={app?.home} appName={app?.name} messages={messages} />}
          </div>

          <aside className={s.side}>
            <section className={s.card}>
              <h1>Whose phone?</h1>
              <p className={s.muted}>Search any member, PT member, online client or trainer to see exactly what their phone shows.</p>
              <PersonPicker people={people} value={userId} />
              <div className={s.counts}>
                <span>{counts.pt} PT members</span><span>{counts.member} members</span><span>{counts.client} online clients</span><span>{counts.trainer} trainers</span>
              </div>
            </section>

            {profile && (
              <section className={s.card}>
                <div className={s.who}>
                  <span className={s.av}>{initials(profile.name)}</span>
                  <div style={{ minWidth: 0 }}>
                    <b>{profile.name}</b>
                    <small>{profile.role}</small>
                  </div>
                  {profile.status && <span className={`badge ${profile.status.cls}`}>{profile.status.label}</span>}
                </div>
                <dl className={s.facts}>
                  {profile.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                  <div><dt>WhatsApp</dt><dd className="num"><Phone size={12} /> {profile.phone ?? "—"}</dd></div>
                  <div><dt>Messages</dt><dd>{messages.length}</dd></div>
                </dl>
                {profile.memberId && (
                  <div className={s.actions}>
                    <Link href={`/owner/members/${profile.memberId}`} className="btn btn-s btn-sm">Open full profile</Link>
                  </div>
                )}
              </section>
            )}

            <section className={`${s.card} ${s.tips}`}>
              <span className={s.tipH}><Info size={15} />What you can try</span>
              <ul>
                <li><MessageCircle size={14} /><span>Tap an <b>invoice link</b> in a message to open the bill and pay on the phone.</span></li>
                <li><Smartphone size={14} /><span>{app ? <>Tap <b>{app.name}</b> at the bottom of the phone to open {person?.kind === "trainer" ? "the trainer app" : "their app"}.</> : <>Members without a personal trainer get WhatsApp only, no app.</>}</span></li>
                <li><BellRing size={14} /><span>Use <b>+1 hour</b>, <b>+1 day</b> or <b>Run scheduler now</b> in the bar above. New messages vibrate the phone.</span></li>
              </ul>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
