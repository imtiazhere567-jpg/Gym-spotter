/**
 * One-time setup for a new Neon database: runs the migrations and fills in the demo data.
 * Usage (PowerShell):  $env:DATABASE_URL="postgresql://..."; npm run db:setup
 * Usage (bash):        DATABASE_URL="postgresql://..." npm run db:setup
 * Safe to run again: existing data is kept.
 */
import { sql } from "drizzle-orm";
import { getDb } from "../src/db";

(async () => {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Set DATABASE_URL to your Neon connection string first.");
    process.exit(1);
  }
  console.log(`Connecting to ${new URL(url).host} …`);
  const t = Date.now();
  const db = await getDb();
  const rows = (await db.execute(sql`select (select count(*) from users)::int as users, (select count(*) from members)::int as members, (select count(*) from payments)::int as payments`)) as unknown as { rows?: Record<string, number>[] } & Record<string, number>[];
  const r = rows.rows?.[0] ?? rows[0];
  console.log(`Database ready in ${((Date.now() - t) / 1000).toFixed(1)}s · ${r.users} users · ${r.members} members · ${r.payments} payments`);
  process.exit(0);
})().catch((e) => {
  console.error("Setup failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
