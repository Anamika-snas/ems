/**
 * lib/security/origin.ts
 *
 * Is a change coming from our own site? Browsers always send Origin on
 * cross-site POSTs and pages can't fake it.
 */

function hostOf(url: string | null | undefined) {
  try {
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
}

function configuredHosts() {
  return [
    process.env.NEXTAUTH_URL,
    ...(process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()),
  ]
    .map(hostOf)
    .filter((h): h is string => !!h);
}

export function isTrustedOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (!origin) {
    // Not a browser page, or an old browser: trust its own site label.
    const site = headers.get("sec-fetch-site");
    return !site || site === "same-origin" || site === "none";
  }
  const from = hostOf(origin); // "null" (sandboxed page) has no host
  if (!from) return false;
  // The host the browser asked for, as passed on by the frontend.
  const asked = headers.get("x-forwarded-host") ?? headers.get("host");
  return from === asked || configuredHosts().includes(from);
}
