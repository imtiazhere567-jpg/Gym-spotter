import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { FlaskConical, Settings } from "lucide-react";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireRole } from "@/lib/session";
import { MESSAGING_MODE, getSettings } from "@/lib/settings";
import ConnectApps from "./ConnectApps";
import s from "../settings/settings.module.css";

export const metadata: Metadata = { title: "Connect apps" };
export const dynamic = "force-dynamic";

export default async function IntegrationsPage() {
  const session = await requireRole("owner");
  const db = await getDb();
  const [cfg, me, h] = await Promise.all([
    getSettings(db, ["integration_whatsapp", "integration_sms", "integration_email", "integration_stripe"]),
    db.query.users.findFirst({ where: eq(users.id, session.uid), columns: { phone: true } }),
    headers(),
  ]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3456";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const connected = [cfg.integration_whatsapp, cfg.integration_sms, cfg.integration_email, cfg.integration_stripe].filter((x) => x.connected).length;

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Connect apps</h1>
          <p>Link WhatsApp, SMS, email and payments so Spotter can reach members for real. {connected} of 4 connected.</p>
        </div>
        <span className="sp" />
        <Link href="/owner/settings" className="btn btn-s"><Settings size={16} />Settings</Link>
      </div>

      <div className={s.banner} role="note">
        <span className={s.bannerIc} aria-hidden="true"><FlaskConical size={20} /></span>
        <div>
          <b>{MESSAGING_MODE === "live" ? "Live messaging is on" : "Messages are in demo mode"}</b>
          <p>
            {MESSAGING_MODE === "live"
              ? <>The server runs with <code>MESSAGING_MODE=live</code>. Messages go out through the apps connected below.</>
              : <>Every reminder, invoice and reply stays inside the app (see the Simulator) until WhatsApp is connected here <em>and</em> <code>MESSAGING_MODE=live</code> is set on the server. Connections below are saved as a demo.</>}
          </p>
        </div>
      </div>

      <ConnectApps
        whatsapp={cfg.integration_whatsapp} sms={cfg.integration_sms} email={cfg.integration_email} stripe={cfg.integration_stripe}
        origin={`${proto}://${host}`} newVerifyToken={`spotter_${randomBytes(12).toString("hex")}`} ownerPhone={me?.phone ?? ""}
      />
    </>
  );
}
