import MobileChoice from "@/components/MobileChoice";
import type { Metadata } from "next";
import Link from "next/link";
import { Bell, Building2, CreditCard, Database, Dumbbell, Palette, Plug } from "lucide-react";
import { getDb } from "@/db";
import { DEMO_MODE, getNow } from "@/lib/clock";
import { dayOf, fmtClock } from "@/lib/dates";
import { requireRole } from "@/lib/session";
import { MESSAGING_MODE, getSettings } from "@/lib/settings";
import { BrandingForm, DemoSection, PaymentsForm, ProfileForm, PtForm, RemindersForm } from "./SettingsForms";
import s from "./settings.module.css";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "profile", title: "Gym profile", desc: "Name, address, contact", icon: Building2 },
  { id: "reminders", title: "Fee reminders", desc: "WhatsApp fee messages", icon: Bell },
  { id: "pt", title: "PT & diet", desc: "Session and meal reminders", icon: Dumbbell },
  { id: "payments", title: "Payments", desc: "Methods, invoices, receipts", icon: CreditCard },
  { id: "branding", title: "Branding", desc: "Colors, logo, sender name", icon: Palette },
  { id: "demo", title: "Demo & data", desc: "Clock and reset", icon: Database },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireRole("owner");
  const { tab: raw } = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === raw) ? (raw as Tab) : "profile";
  const db = await getDb();
  const [now, gym, cfg] = await Promise.all([
    getNow(db),
    db.query.gyms.findFirst(),
    getSettings(db, ["gym_profile", "reminders", "pt", "payments", "branding"]),
  ]);

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Settings</h1>
          <p>Run your gym your way: profile, reminders, payments and branding.</p>
        </div>
        <span className="sp" />
        <Link href="/owner/integrations" className="btn btn-s"><Plug size={16} />Connect apps</Link>
      </div>

      <div className={s.layout}>
        <MobileChoice label="Settings section" value={tab} options={TABS.map((t) => ({ value: t.id, label: t.title, hint: t.desc, href: `/owner/settings?tab=${t.id}`, icon: <t.icon size={16} /> }))} />
        <nav className={`${s.nav} hide-m`} aria-label="Settings sections">
          {TABS.map((t) => (
            <Link key={t.id} href={`/owner/settings?tab=${t.id}`} className={t.id === tab ? s.on : undefined} aria-current={t.id === tab ? "page" : undefined}>
              <span className={s.navIc} aria-hidden="true"><t.icon size={16} /></span>
              <span><b>{t.title}</b><small>{t.desc}</small></span>
            </Link>
          ))}
        </nav>

        <div>
          {tab === "profile" && <ProfileForm name={gym?.name ?? "Spotter Fitness"} address={gym?.address ?? ""} profile={cfg.gym_profile} />}
          {tab === "reminders" && <RemindersForm value={cfg.reminders} today={dayOf(now)} sender={cfg.branding.senderName} />}
          {tab === "pt" && <PtForm value={cfg.pt} />}
          {tab === "payments" && <PaymentsForm value={cfg.payments} />}
          {tab === "branding" && <BrandingForm value={cfg.branding} />}
          {tab === "demo" && <DemoSection demoMode={DEMO_MODE} clock={fmtClock(now)} messaging={MESSAGING_MODE} />}
        </div>
      </div>
    </>
  );
}
