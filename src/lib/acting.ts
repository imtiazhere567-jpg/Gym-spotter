import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { users } from "@/db/schema";
import { getSession } from "./session";
import type { Role } from "./auth";

/** Cookie set by the owner's app simulator ("View as"). Value: user id. */
export const VIEW_AS_COOKIE = "spotter_view_as";

const DEFAULT_DEMO_EMAIL: Partial<Record<Role, string>> = {
  trainer: "ryan@spotter.demo",
  member: "alex@spotter.demo",
  client: "emma@spotter.demo",
};

export type Acting = { userId: number; name: string; role: Role; viewingAsOwner: boolean };

/**
 * The user whose app is being shown in a trainer/member/client area.
 * - Logged in with that role → yourself.
 * - Logged in as owner → the user picked in "View as" (if they have this role), else the default demo user.
 * Every page AND server action in /trainer, /member, /client must use this, never session.uid directly.
 */
export async function getActing(db: DB, role: Role): Promise<Acting> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === role) return { userId: session.uid, name: session.name, role, viewingAsOwner: false };
  if (session.role !== "owner") redirect("/login");

  const jar = await cookies();
  const asId = Number(jar.get(VIEW_AS_COOKIE)?.value);
  let u = asId ? await db.query.users.findFirst({ where: eq(users.id, asId) }) : undefined;
  if (!u || u.role !== role) {
    const email = DEFAULT_DEMO_EMAIL[role];
    u = email ? await db.query.users.findFirst({ where: eq(users.email, email) }) : undefined;
  }
  if (!u) redirect("/owner");
  return { userId: u.id, name: u.name, role, viewingAsOwner: true };
}
