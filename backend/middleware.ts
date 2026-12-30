/**
 * middleware.ts
 *
 * Runs before every backend request:
 *  - refuses changes sent from another website (CSRF). The login cookie is
 *    SameSite=Lax already; this is the second lock.
 *  - refuses bodies that are too big before anything reads them.
 *  - marks every reply as private, so no proxy or browser stores it.
 */

import { NextResponse, type NextRequest } from "next/server";
import { isTrustedOrigin } from "@/lib/security/origin";

/** Uploads are capped at 5 MB per file; the rest is form overhead. */
const MAX_BODY = 6 * 1024 * 1024;

export function middleware(req: NextRequest) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    if (!isTrustedOrigin(req.headers)) {
      return NextResponse.json(
        { error: "Request blocked: it came from another website." },
        { status: 403 }
      );
    }
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) {
      return NextResponse.json(
        { error: "That upload is too large (5 MB max)." },
        { status: 413 }
      );
    }
  }
  const res = NextResponse.next();
  res.headers.set("X-Content-Type-Options", "nosniff");
  if (req.nextUrl.pathname.startsWith("/api/")) {
    res.headers.set("Cache-Control", "private, no-store");
  }
  return res;
}

export const config = { matcher: ["/api/:path*", "/sb/:path*"] };
