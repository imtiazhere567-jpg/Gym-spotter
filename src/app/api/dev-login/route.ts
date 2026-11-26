import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { SESSION_COOKIE, signSession } from "@/lib/auth";
import { DEMO_LOGIN } from "@/lib/clock";

/** Local testing only: GET /api/dev-login?email=alex@spotter.demo → prints a session cookie. Disabled in production. */
export async function GET(req: Request) {
  if (!DEMO_LOGIN) return new Response("Not found", { status: 404 });
  const email = new URL(req.url).searchParams.get("email") ?? "owner@spotter.demo";
  const db = await getDb();
  const u = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (!u) return new Response("No such user", { status: 404 });
  const token = await signSession({ uid: u.id, role: u.role, name: u.name });
  // Optional ?next=/path → log in and go straight there (one-click demo links).
  const next = new URL(req.url).searchParams.get("next");
  if (next && next.startsWith("/") && !next.startsWith("//")) {
    return new Response(null, {
      status: 303,
      headers: { location: next, "set-cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax` },
    });
  }
  return new Response(`${SESSION_COOKIE}=${token}`, {
    headers: { "set-cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax` },
  });
}
