import { SignJWT, jwtVerify } from "jose";

/* Session = signed JWT in an httpOnly cookie. Works in middleware (edge) and server code. */

export type Role = "owner" | "trainer" | "member" | "client";
export type Session = { uid: number; role: Role; name: string };

export const SESSION_COOKIE = "spotter_session";
if (process.env.VERCEL && !process.env.AUTH_SECRET) console.error("[spotter] AUTH_SECRET is not set. Add it in Vercel → Settings → Environment Variables, then redeploy.");
const secret = new TextEncoder().encode(process.env.AUTH_SECRET ?? "spotter-dev-secret-change-me-in-production");

export async function signSession(s: Session): Promise<string> {
  return new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret);
}

export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return { uid: Number(payload.uid), role: payload.role as Role, name: String(payload.name) };
  } catch {
    return null;
  }
}

/** Home path for each role. */
export const ROLE_HOME: Record<Role, string> = {
  owner: "/owner",
  trainer: "/trainer",
  member: "/member",
  client: "/client",
};
