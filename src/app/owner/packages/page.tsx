import { getDb } from "@/db";
import { requireRole } from "@/lib/session";
import { packagesWithCounts } from "../_lib/queries";
import PackagesBoard from "./PackagesBoard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Packages" };

export default async function PackagesPage() {
  await requireRole("owner");
  const db = await getDb();
  const pkgs = await packagesWithCounts(db);
  return <PackagesBoard pkgs={pkgs.map((p) => ({ id: p.id, name: p.name, duration: p.duration, months: p.months, price: p.price, isOnline: p.isOnline, members: p.members }))} />;
}
