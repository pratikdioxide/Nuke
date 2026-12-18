import { cookies } from "next/headers";
import { COOKIE, sessionCookieDomain } from "@/lib/auth";

export async function POST(req: Request) {
  const jar = await cookies();
  // clear the host-only cookie (older sessions) and the domain-wide one set by login
  jar.delete(COOKIE);
  const domain = sessionCookieDomain(req.headers.get("x-forwarded-host") || req.headers.get("host"));
  if (domain) jar.set(COOKIE, "", { domain, path: "/", maxAge: 0, httpOnly: true, sameSite: "lax", secure: true });
  return Response.json({ ok: true });
}
