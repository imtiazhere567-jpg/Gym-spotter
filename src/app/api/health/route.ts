import { sql } from "drizzle-orm";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await getDb();
  const r = await db.execute(sql`select count(*)::int as members from members`);
  const rows = (r as unknown as { rows?: unknown[] }).rows ?? r;
  return Response.json({ ok: true, db: process.env.DATABASE_URL ? "neon" : "pglite", result: rows });
}
