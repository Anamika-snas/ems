/**
 * app/sb/[...path]/route.ts
 *
 * Read-only door to Supabase's public data for the browser.
 *
 * The browser never sees a Supabase key: it calls <site>/sb and this route
 * adds the public (anon) key itself, so row level security applies as for
 * any anonymous visitor. Whatever key or token the caller sends is ignored.
 *
 * Only reads of the public tables and public files get through. Private data
 * and every change go through /api, which checks who is asking.
 *
 * It also resolves *.supabase.co over DNS-over-HTTPS (supabaseFetch), since
 * some ISPs block that name.
 */

import logger from "@/lib/logger";
import { isPublicRead } from "@/lib/security/public-read";
import { supabaseFetch } from "@/lib/supabase/resilient-fetch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FORWARD_REQUEST_HEADERS = [
  "accept",
  "accept-profile",
  "content-type",
  "if-none-match",
  "prefer",
  "range",
  "x-client-info",
];

const KEEP_RESPONSE_HEADERS = [
  "cache-control",
  "content-profile",
  "content-range",
  "content-type",
  "etag",
  "last-modified",
  "accept-ranges",
];

/** File types that are safe to show inside our own site. */
const INLINE_TYPES =
  /^(image\/(?!svg)[\w.+-]+|application\/pdf|video\/|audio\/)/i;

type RouteContext = { params: Promise<{ path: string[] }> };

async function proxy(req: Request, ctx: RouteContext) {
  const upstreamBase = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_ANON_KEY;
  if (!upstreamBase || !key) {
    logger.error("[sb] SUPABASE_URL or SUPABASE_ANON_KEY is not set");
    return Response.json({ message: "Not configured" }, { status: 500 });
  }

  const { path } = await ctx.params;
  if (!isPublicRead(req.method, path)) {
    return Response.json({ message: "Not found" }, { status: 404 });
  }

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("apikey", key);
  headers.set("authorization", `Bearer ${key}`);

  let upstream: Response;
  try {
    upstream = await supabaseFetch(
      `${upstreamBase}/${path.map(encodeURIComponent).join("/")}${new URL(req.url).search}`,
      {
        method: req.method,
        headers,
        body: req.method === "POST" ? await req.arrayBuffer() : undefined,
        redirect: "manual",
        cache: "no-store",
      }
    );
  } catch (err) {
    logger.error(
      "[sb] upstream error:",
      err instanceof Error ? err.message : err
    );
    return Response.json(
      { message: "Could not reach the database", error: "fetch failed" },
      { status: 502 }
    );
  }

  const out = new Headers();
  for (const name of KEEP_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  out.set("x-content-type-options", "nosniff");
  if (path[0] === "storage") {
    // Uploaded files are served from our own address here, so an uploaded
    // web page or SVG must never run as part of the site.
    out.set("content-security-policy", "default-src 'none'; sandbox");
    if (!INLINE_TYPES.test(out.get("content-type") ?? "")) {
      if (path[3] === "public") out.set("content-disposition", "attachment");
    }
  }

  return new Response(req.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers: out,
  });
}

export const GET = proxy;
export const HEAD = proxy;
export const POST = proxy;
