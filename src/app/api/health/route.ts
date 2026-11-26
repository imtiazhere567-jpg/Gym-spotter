import { sql } from "drizzle-orm";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";

/** Health check: database connection and row count. On failure, returns the error message (never credentials). */
export async function GET() {
  const env = {
    DATABASE_URL: !!process.env.DATABASE_URL,
    AUTH_SECRET: !!process.env.AUTH_SECRET,
    CRON_SECRET: !!process.env.CRON_SECRET,
    DEMO_MODE: process.env.DEMO_MODE ?? null,
  };
  try {
    const db = await getDb();
    const r = await db.execute(sql`select count(*)::int as members from members`);
    const rows = (r as unknown as { rows?: unknown[] }).rows ?? r;
    return Response.json({ ok: true, db: process.env.DATABASE_URL ? "neon" : "pglite", env, result: rows });
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).replace(/postgres(ql)?:\/\/[^\s"']+/gi, "postgresql://***");
    return Response.json({ ok: false, env, error: message }, { status: 500 });
  }
}
