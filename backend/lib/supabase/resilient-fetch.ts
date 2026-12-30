/**
 * lib/supabase/resilient-fetch.ts
 *
 * Server-only fetch for Supabase that survives ISP DNS blocking.
 *
 * Some Indian ISPs answer DNS for *.supabase.co with a fake address
 * (e.g. 123.176.40.67), even when you ask 1.1.1.1 / 8.8.8.8, because they
 * intercept port 53. The real Supabase edge is still reachable — only the
 * name lookup is poisoned. So for *.supabase.co we resolve the name over
 * DNS-over-HTTPS (Cloudflare, then Google) and connect to that IP. TLS still
 * uses the real hostname, so the certificate is verified as normal.
 *
 * Every other host, and any DoH failure, falls back to normal system DNS.
 */

import "server-only";
import dns from "node:dns";
import net from "node:net";
import { Agent, fetch as undiciFetch } from "undici";

const DOH_ENDPOINTS = [
  "https://cloudflare-dns.com/dns-query",
  "https://dns.google/resolve",
];
const TTL_FALLBACK_MS = 5 * 60_000;
const DOH_TIMEOUT_MS = 4_000;

const cache = new Map<string, { ips: string[]; expires: number }>();

function shouldUseDoh(hostname: string) {
  return /(^|\.)supabase\.co$/i.test(hostname);
}

type DohAnswer = { type: number; data: string; TTL?: number };

async function resolveViaDoh(hostname: string): Promise<string[]> {
  const hit = cache.get(hostname);
  if (hit && hit.expires > Date.now()) return hit.ips;

  for (const endpoint of DOH_ENDPOINTS) {
    try {
      // DoH servers are addressed by name too, but these are not blocked.
      const res = await fetch(
        `${endpoint}?name=${encodeURIComponent(hostname)}&type=A`,
        {
          headers: { accept: "application/dns-json" },
          signal: AbortSignal.timeout(DOH_TIMEOUT_MS),
          cache: "no-store",
        }
      );
      if (!res.ok) continue;
      const body = (await res.json()) as { Answer?: DohAnswer[] };
      const answers = (body.Answer ?? []).filter(
        (a) => a.type === 1 && net.isIPv4(a.data)
      );
      if (!answers.length) continue;
      const ttl = Math.min(...answers.map((a) => a.TTL ?? 300)) * 1000;
      const ips = answers.map((a) => a.data);
      cache.set(hostname, {
        ips,
        expires: Date.now() + (ttl > 0 ? ttl : TTL_FALLBACK_MS),
      });
      return ips;
    } catch {
      // try the next endpoint
    }
  }
  return [];
}

type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  address: string | dns.LookupAddress[],
  family?: number
) => void;

/** dns.lookup-compatible function used by the undici connector. */
export function dohLookup(
  hostname: string,
  options: dns.LookupOptions,
  callback: LookupCallback
) {
  if (!shouldUseDoh(hostname)) {
    dns.lookup(hostname, options, callback as never);
    return;
  }
  resolveViaDoh(hostname).then(
    (ips) => {
      if (!ips.length) {
        dns.lookup(hostname, options, callback as never);
        return;
      }
      if (options.all) {
        callback(
          null,
          ips.map((address) => ({ address, family: 4 }))
        );
      } else {
        callback(null, ips[0], 4);
      }
    },
    () => dns.lookup(hostname, options, callback as never)
  );
}

// Connections are reused, and capped so a rush of visitors queues here
// instead of opening hundreds of sockets. A stuck reply is given up on.
const agent = new Agent({
  connect: { lookup: dohLookup as never, timeout: 10_000 },
  connections: 64,
  keepAliveTimeout: 30_000,
  headersTimeout: 20_000,
  bodyTimeout: 30_000,
});

/** Drop-in fetch for supabase-js `global.fetch` and the /sb proxy. */
export const supabaseFetch: typeof fetch = (input, init) =>
  undiciFetch(input as Parameters<typeof undiciFetch>[0], {
    ...(init as Parameters<typeof undiciFetch>[1]),
    dispatcher: agent,
  }) as unknown as Promise<Response>;
