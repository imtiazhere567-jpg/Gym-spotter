import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession, ROLE_HOME, type Role } from "@/lib/auth";

const AREAS: Record<string, Role> = { "/owner": "owner", "/trainer": "trainer", "/member": "member", "/client": "client" };

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const area = Object.keys(AREAS).find((p) => pathname === p || pathname.startsWith(p + "/"));
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/" || pathname === "/login") {
    if (session) return NextResponse.redirect(new URL(ROLE_HOME[session.role], req.url));
    if (pathname === "/") return NextResponse.redirect(new URL("/login", req.url));
    return NextResponse.next();
  }
  if (area) {
    if (!session) return NextResponse.redirect(new URL("/login", req.url));
    // The owner may open other areas (used by the app simulator's "View as").
    if (session.role !== AREAS[area] && session.role !== "owner") {
      return NextResponse.redirect(new URL(ROLE_HOME[session.role], req.url));
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/owner/:path*", "/trainer/:path*", "/member/:path*", "/client/:path*"],
};
