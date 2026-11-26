import { getDb } from "@/db";
import { getNow } from "@/lib/clock";
import { fmtClock } from "@/lib/dates";
import { runScheduler } from "@/lib/scheduler";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Vercel Cron (or any pinger) calls this. When CRON_SECRET is set, it must be sent as `Authorization: Bearer <secret>`. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const db = await getDb();
  const now = await getNow(db);
  const started = Date.now();
  const { queued, sent } = await runScheduler(db, now);
  return Response.json({ ok: true, now: now.toISOString(), clock: fmtClock(now), queued, sent, ms: Date.now() - started });
}
