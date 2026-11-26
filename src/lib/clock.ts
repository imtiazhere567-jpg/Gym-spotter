import "server-only";
import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { settings } from "@/db/schema";
import { DEMO_START_ISO, dayOf } from "./dates";

/** Demo mode is on unless DEMO_MODE=false. It enables the demo clock, simulators and demo checkout. */
export const DEMO_MODE = process.env.DEMO_MODE !== "false";

/** One-click demo logins (/api/dev-login, /phone auto-login): local dev, or a local production run with ALLOW_DEMO_LOGIN=1. Never on a real deploy. */
export const DEMO_LOGIN = DEMO_MODE && (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_LOGIN === "1");

/** Current time for the app: the demo clock in demo mode, real time otherwise. */
export async function getNow(db: DB): Promise<Date> {
  if (!DEMO_MODE) return new Date();
  const row = await db.query.settings.findFirst({ where: eq(settings.key, "demo_now") });
  const iso = (row?.value as { iso?: string } | undefined)?.iso ?? DEMO_START_ISO;
  return new Date(iso);
}

export async function getToday(db: DB): Promise<string> {
  return dayOf(await getNow(db));
}

export async function setNow(db: DB, d: Date): Promise<void> {
  await db
    .insert(settings)
    .values({ key: "demo_now", value: { iso: d.toISOString() } })
    .onConflictDoUpdate({ target: settings.key, set: { value: { iso: d.toISOString() } } });
}
