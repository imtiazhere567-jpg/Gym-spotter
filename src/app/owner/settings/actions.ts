"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { gyms } from "@/db/schema";
import { requireRole } from "@/lib/session";
import { PAY_METHODS, applyLocale, getSetting, saveSetting, type PayMethod } from "@/lib/settings";
import { CURRENCIES, TIMEZONES } from "@/lib/dates";

export type SaveState = { ok?: boolean; message?: string; error?: string; nonce?: number };

const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const on = (f: FormData, k: string) => f.get(k) === "on";
const done = (message: string): SaveState => {
  revalidatePath("/owner/settings");
  return { ok: true, message, nonce: Date.now() };
};

export async function saveProfileAction(_: SaveState, f: FormData): Promise<SaveState> {
  await requireRole("owner");
  const name = txt(f, "name").replace(/\s+/g, " ").slice(0, 80);
  const address = txt(f, "address").replace(/\s+/g, " ").slice(0, 160);
  const phone = txt(f, "phone").slice(0, 30);
  const email = txt(f, "email").toLowerCase().slice(0, 120);
  if (name.length < 2) return { error: "Enter the gym name." };
  if (address.length < 4) return { error: "Enter the gym address." };
  if (phone && !/^\+?[\d\s().-]{7,20}$/.test(phone)) return { error: "Enter the phone like +1 718 555 0100." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };

  const timezone = txt(f, "timezone");
  const currency = txt(f, "currency");
  if (!TIMEZONES.some((t) => t.value === timezone)) return { error: "Choose a timezone." };
  if (!CURRENCIES.some((c) => c.value === currency)) return { error: "Choose a currency." };
  const db = await getDb();
  const gym = await db.query.gyms.findFirst();
  if (gym) await db.update(gyms).set({ name, address, timezone, currency }).where(eq(gyms.id, gym.id));
  else await db.insert(gyms).values({ name, address, timezone, currency });
  await saveSetting(db, "gym_profile", { phone, email, timezone, currency });
  await applyLocale(db);
  revalidatePath("/", "layout"); // the sidebar shows the gym name
  return done("Gym profile saved.");
}

export async function saveRemindersAction(_: SaveState, f: FormData): Promise<SaveState> {
  await requireRole("owner");
  const db = await getDb();
  const beforeDays = txt(f, "beforeDays").split(",").map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 30);
  const overdueEvery = Number(f.get("overdueEvery"));
  if (!Number.isInteger(overdueEvery) || overdueEvery < 1 || overdueEvery > 30) return { error: "Overdue reminders: repeat every 1–30 days." };
  await saveSetting(db, "reminders", {
    beforeDays, dueDay: on(f, "dueDay"), overdue: on(f, "overdue"), overdueEvery, sendTime: txt(f, "sendTime"),
    summaryTime: txt(f, "summaryTime"), graceDays: Number(f.get("graceDays")),
  });
  return done("Fee reminder settings saved.");
}

export async function savePtAction(_: SaveState, f: FormData): Promise<SaveState> {
  await requireRole("owner");
  const db = await getDb();
  const leadMinutes = Number(f.get("leadMinutes")), trainerLeadMinutes = Number(f.get("trainerLeadMinutes")), dietAfterMinutes = Number(f.get("dietAfterMinutes"));
  if (!(leadMinutes >= 5 && leadMinutes <= 720)) return { error: "Session reminder: between 5 minutes and 12 hours before." };
  if (!(trainerLeadMinutes >= 5 && trainerLeadMinutes <= 240)) return { error: "Trainer reminder: between 5 minutes and 4 hours before." };
  if (!(dietAfterMinutes >= 0 && dietAfterMinutes <= 240)) return { error: "Diet follow-up: 0–240 minutes after the session." };
  await saveSetting(db, "pt", { leadMinutes, trainerLeadMinutes, dietFollowUp: on(f, "dietFollowUp"), dietAfterMinutes, mealReminders: on(f, "mealReminders") });
  return done("PT & diet settings saved.");
}

export async function savePaymentsAction(_: SaveState, f: FormData): Promise<SaveState> {
  await requireRole("owner");
  const methods = Object.fromEntries(PAY_METHODS.map((m) => [m, on(f, `m_${m}`)])) as Record<PayMethod, boolean>;
  if (!Object.values(methods).some(Boolean)) return { error: "Keep at least one payment method on, so members can pay." };
  const invoicePrefix = txt(f, "invoicePrefix").toUpperCase();
  if (!/^[A-Z0-9-]{1,8}$/.test(invoicePrefix)) return { error: "Invoice prefix: 1–8 letters or numbers, like INV." };
  const bank = {
    accountName: txt(f, "bank_accountName"), bankName: txt(f, "bank_bankName"),
    accountNumber: txt(f, "bank_accountNumber").replace(/\D/g, ""), routingNumber: txt(f, "bank_routingNumber").replace(/\D/g, ""), note: txt(f, "bank_note"),
  };
  if (methods.bank) {
    if (bank.accountName.length < 2 || bank.bankName.length < 2) return { error: "Bank transfer: add the account name and bank name." };
    if (bank.accountNumber.length < 4 || bank.accountNumber.length > 17) return { error: "Bank transfer: the account number should be 4–17 digits." };
    if (bank.routingNumber && bank.routingNumber.length !== 9) return { error: "Bank transfer: the routing number has 9 digits." };
  }
  const db = await getDb();
  await saveSetting(db, "payments", { methods, invoicePrefix, receiptFooter: txt(f, "receiptFooter").slice(0, 200), bank });
  return done("Payment settings saved.");
}

export async function saveBrandingAction(_: SaveState, f: FormData): Promise<SaveState> {
  await requireRole("owner");
  const senderName = txt(f, "senderName").replace(/\s+/g, " ").slice(0, 40);
  if (senderName.length < 2) return { error: "Enter the name members see on WhatsApp." };
  const db = await getDb();
  const prev = await getSetting(db, "branding");
  const logo = txt(f, "logo");
  if (logo && (!/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(logo) || logo.length > 400_000)) return { error: "The logo must be a PNG, JPG, WebP or SVG under 300 KB." };
  await saveSetting(db, "branding", { ...prev, senderName, logo });
  revalidatePath("/", "layout");
  return done("Branding saved.");
}
