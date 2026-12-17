import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { LogOut } from "lucide-react";
import { getDb } from "@/db";
import { payments } from "@/db/schema";
import { getNow, DEMO_MODE } from "@/lib/clock";
import { fmtClock } from "@/lib/dates";
import { requireRole } from "@/lib/session";
import { GymLogo } from "@/components/Logo";
import { getLogo } from "@/lib/settings";
import { logoutAction } from "../login/actions";
import DemoBar from "./DemoBar";
import OwnerNav from "./OwnerNav";
import OwnerShell from "./OwnerShell";
import { QuickViewProvider } from "./_lib/QuickView";

export const dynamic = "force-dynamic";

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("owner");
  const db = await getDb();
  const now = await getNow(db);
  const gym = await db.query.gyms.findFirst();
  const logo = await getLogo(db);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(payments).where(eq(payments.status, "overdue"));

  const brand = <><GymLogo logo={logo} />{logo ? <b style={{ fontSize: 17 }}>{gym?.name ?? "Spotter Fitness"}</b> : <><b>spotter</b><span className="pill">AI</span></>}</>;

  return (
    <OwnerShell overdue={n} brand={<Link href="/owner" className="brand">{brand}</Link>} sidebar={
      <>
        <Link href="/owner" className="brand">{brand}</Link>
        <div className="gymcard"><strong>{gym?.name ?? "Spotter Fitness"}</strong>{gym?.address ?? "Brooklyn, NY"} · {gym?.currency ?? "USD"}</div>
        <OwnerNav overdue={n} />
        <div className="owner-me">
          <div className="av">OW</div>
          <div style={{ minWidth: 0, flex: 1 }}><b style={{ color: "#fff" }}>{session.name}</b><small>Owner</small></div>
          <form action={logoutAction}><button type="submit" aria-label="Log out" style={{ background: "none", border: 0, color: "#8B95A3", display: "grid" }}><LogOut size={17} /></button></form>
        </div>
      </>
    }>
      {DEMO_MODE && <DemoBar clock={fmtClock(now)} driftDays={Math.round((now.getTime() - Date.now()) / 86_400_000)} />}
      <QuickViewProvider>{children}</QuickViewProvider>
    </OwnerShell>
  );
}
