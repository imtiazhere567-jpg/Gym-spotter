"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { resetDemo } from "@/db/seed";
import { DEMO_MODE, getNow, setNow } from "@/lib/clock";
import { runScheduler } from "@/lib/scheduler";
import { requireRole } from "@/lib/session";
import { DEFAULT_LOCALE, fmtClock, setLocale } from "@/lib/dates";

/** Move the demo clock forward, then run the scheduler so reminders for the new time go out. */
export async function advanceClock(minutes: number) {
  await requireRole("owner");
  if (!DEMO_MODE) return { ok: false, message: "Demo mode is off." };
  const db = await getDb();
  const now = new Date((await getNow(db)).getTime() + minutes * 60_000);
  await setNow(db, now);
  const r = await runScheduler(db, now);
  revalidatePath("/", "layout");
  return { ok: true, message: `Clock: ${fmtClock(now)} · ${r.sent} message${r.sent === 1 ? "" : "s"} sent` };
}

/** Jump the clock to an exact moment (ISO string). */
export async function setClock(iso: string) {
  await requireRole("owner");
  const db = await getDb();
  const now = new Date(iso);
  await setNow(db, now);
  const r = await runScheduler(db, now);
  revalidatePath("/", "layout");
  return { ok: true, message: `Clock: ${fmtClock(now)} · ${r.sent} message${r.sent === 1 ? "" : "s"} sent` };
}

export async function runSchedulerNow() {
  await requireRole("owner");
  const db = await getDb();
  const r = await runScheduler(db, await getNow(db));
  revalidatePath("/", "layout");
  return { ok: true, message: r.sent ? `Scheduler ran · ${r.sent} message${r.sent === 1 ? "" : "s"} sent` : "Scheduler ran · nothing due right now" };
}

export async function resetDemoData() {
  await requireRole("owner");
  const db = await getDb();
  await resetDemo(db);
  setLocale(DEFAULT_LOCALE);
  revalidatePath("/", "layout");
  return { ok: true, message: "Demo data reset to Wed 25 Nov 2026, 09:00" };
}

/** Put the demo clock back on the real current time (fees/reminders recalculated for today). */
export async function backToToday() {
  await requireRole("owner");
  const db = await getDb();
  const now = new Date();
  await setNow(db, now);
  const { refreshFeeStatuses } = await import("@/lib/fees");
  await refreshFeeStatuses(db, (await import("@/lib/dates")).dayOf(now), true);
  revalidatePath("/", "layout");
  return { ok: true, message: `Demo clock set to now: ${fmtClock(now)}` };
}
