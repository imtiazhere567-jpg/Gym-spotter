"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { getNow } from "@/lib/clock";
import { sendNow } from "@/lib/notify";
import { requireRole } from "@/lib/session";
import { applySecret, getSetting, saveSetting } from "@/lib/settings";

export type ConnectState = { ok?: boolean; message?: string; error?: string; nonce?: number };
export type AppKey = "whatsapp" | "sms" | "email" | "stripe";

const txt = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const PHONE = /^\+?[\d\s().-]{7,20}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ok = (message: string): ConnectState => {
  revalidatePath("/owner/integrations");
  return { ok: true, message, nonce: Date.now() };
};

export async function connectWhatsAppAction(_: ConnectState, f: FormData): Promise<ConnectState> {
  await requireRole("owner");
  const provider = txt(f, "provider") === "twilio" ? "twilio" : "meta";
  const phoneNumberId = txt(f, "phoneNumberId", 40);
  const waNumber = txt(f, "waNumber", 20);
  const businessAccountId = txt(f, "businessAccountId", 40);
  const token = txt(f, "token", 600);
  const verifyToken = txt(f, "verifyToken", 64);
  if (provider === "meta" && !/^\d{6,30}$/.test(phoneNumberId)) return { error: "Paste the Phone number ID from Meta (numbers only)." };
  if (!PHONE.test(waNumber)) return { error: "Enter the WhatsApp business number, like +1 718 555 0100." };
  if (provider === "meta" && !/^\d{6,30}$/.test(businessAccountId)) return { error: "Paste the WhatsApp Business account ID (numbers only)." };
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(verifyToken)) return { error: "The webhook verify token is missing. Close and reopen this panel." };

  const db = await getDb();
  const prev = await getSetting(db, "integration_whatsapp");
  const tokenInfo = applySecret(prev.token, token);
  if (!tokenInfo.set) return { error: provider === "meta" ? "Paste the permanent access token." : "Paste the Twilio auth token." };
  if (token && token.length < 12) return { error: "That token looks too short. Copy the whole token." };
  await saveSetting(db, "integration_whatsapp", {
    connected: true, connectedAt: prev.connected && prev.connectedAt ? prev.connectedAt : (await getNow(db)).toISOString(),
    provider, phoneNumberId, waNumber, businessAccountId, token: tokenInfo, verifyToken,
  });
  return ok(prev.connected ? "WhatsApp settings updated." : "WhatsApp connected (demo).");
}

export async function connectSmsAction(_: ConnectState, f: FormData): Promise<ConnectState> {
  await requireRole("owner");
  const accountSid = txt(f, "accountSid", 64);
  const fromNumber = txt(f, "fromNumber", 20);
  const authToken = txt(f, "authToken", 200);
  if (!/^AC[0-9a-zA-Z]{8,62}$/.test(accountSid)) return { error: "The Account SID starts with AC. Copy it from the Twilio console." };
  if (!PHONE.test(fromNumber)) return { error: "Enter the Twilio number, like +1 718 555 0199." };
  const db = await getDb();
  const prev = await getSetting(db, "integration_sms");
  const tok = applySecret(prev.authToken, authToken);
  if (!tok.set) return { error: "Paste the Twilio auth token." };
  await saveSetting(db, "integration_sms", { connected: true, connectedAt: prev.connectedAt ?? (await getNow(db)).toISOString(), accountSid, fromNumber, authToken: tok });
  return ok(prev.connected ? "SMS settings updated." : "SMS connected (demo).");
}

export async function connectEmailAction(_: ConnectState, f: FormData): Promise<ConnectState> {
  await requireRole("owner");
  const fromEmail = txt(f, "fromEmail", 120).toLowerCase();
  const apiKey = txt(f, "apiKey", 200);
  if (!EMAIL.test(fromEmail)) return { error: "Enter the sender email, like hello@yourgym.com." };
  if (apiKey && !/^re_[A-Za-z0-9_]{8,}$/.test(apiKey)) return { error: "Resend API keys start with re_. Copy the whole key." };
  const db = await getDb();
  const prev = await getSetting(db, "integration_email");
  const key = applySecret(prev.apiKey, apiKey);
  if (!key.set) return { error: "Paste your Resend API key." };
  await saveSetting(db, "integration_email", { connected: true, connectedAt: prev.connectedAt ?? (await getNow(db)).toISOString(), fromEmail, apiKey: key });
  return ok(prev.connected ? "Email settings updated." : "Email connected (demo).");
}

export async function connectStripeAction(_: ConnectState, f: FormData): Promise<ConnectState> {
  await requireRole("owner");
  const publishableKey = txt(f, "publishableKey", 200);
  const secretKey = txt(f, "secretKey", 200);
  if (!/^pk_(test|live)_[A-Za-z0-9]{8,}$/.test(publishableKey)) return { error: "The publishable key starts with pk_test_ or pk_live_." };
  if (secretKey && !/^(sk|rk)_(test|live)_[A-Za-z0-9]{8,}$/.test(secretKey)) return { error: "The secret key starts with sk_test_ or sk_live_." };
  const db = await getDb();
  const prev = await getSetting(db, "integration_stripe");
  const sk = applySecret(prev.secretKey, secretKey);
  if (!sk.set) return { error: "Paste your Stripe secret key." };
  await saveSetting(db, "integration_stripe", { connected: true, connectedAt: prev.connectedAt ?? (await getNow(db)).toISOString(), publishableKey, secretKey: sk });
  return ok(prev.connected ? "Stripe settings updated." : "Stripe connected (demo).");
}

/** Disconnect: forget stored secrets, keep the non-secret IDs so reconnecting is quick. */
export async function disconnectAction(app: AppKey): Promise<ConnectState> {
  await requireRole("owner");
  const db = await getDb();
  const none = { set: false, last4: "" };
  if (app === "whatsapp") {
    const p = await getSetting(db, "integration_whatsapp");
    await saveSetting(db, "integration_whatsapp", { ...p, connected: false, connectedAt: null, token: none });
  } else if (app === "sms") {
    const p = await getSetting(db, "integration_sms");
    await saveSetting(db, "integration_sms", { ...p, connected: false, connectedAt: null, authToken: none });
  } else if (app === "email") {
    const p = await getSetting(db, "integration_email");
    await saveSetting(db, "integration_email", { ...p, connected: false, connectedAt: null, apiKey: none });
  } else if (app === "stripe") {
    const p = await getSetting(db, "integration_stripe");
    await saveSetting(db, "integration_stripe", { ...p, connected: false, connectedAt: null, secretKey: none });
  } else return { error: "Unknown app." };
  const names: Record<AppKey, string> = { whatsapp: "WhatsApp", sms: "SMS", email: "Email", stripe: "Stripe" };
  return ok(`${names[app]} disconnected.`);
}

/** Demo test message: goes to the owner's own chat, so it shows up in the Simulator. */
export async function sendTestAction(phone: string): Promise<ConnectState> {
  const session = await requireRole("owner");
  const to = String(phone ?? "").trim().slice(0, 20);
  if (!PHONE.test(to)) return { error: "Enter a phone number like +1 718 555 0123." };
  const db = await getDb();
  await sendNow(db, {
    recipientUserId: session.uid, type: "test", body: "Test message from Spotter AI ✅",
    scheduledFor: await getNow(db), meta: { testTo: to },
  });
  revalidatePath("/owner/simulator");
  revalidatePath("/owner/messages");
  return { ok: true, message: "Test sent (demo mode — appears in the Simulator)", nonce: Date.now() };
}
