import type { NextConfig } from "next";

// Where the backend runs. Not a secret; read at build time.
const BACKEND_URL = (
  process.env.BACKEND_URL || "http://127.0.0.1:4000"
).replace(/\/+$/, "");
const dev = process.env.NODE_ENV === "development";

/** What pages on this site may load, and who may frame them (nobody). */
const csp = [
  "default-src 'self'",
  // Next.js and the theme script are inline; dev tools also need eval.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob: https:",
  `connect-src 'self' https://*.unicorn.studio https://*.supabase.co${dev ? " ws:" : ""}`,
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://www.google.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Pages already opened are shown again at once, without asking the
    // server, until a hard refresh.
    staleTimes: { dynamic: 1800, static: 1800 },
  },
  // The browser only ever talks to this site; these two paths are passed on
  // to the backend. Same address = no cross-site cookies or CORS.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` },
      { source: "/sb/:path*", destination: `${BACKEND_URL}/sb/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/((?!sb/).*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            // Camera: the check-in scanner.
            value: "camera=(self), microphone=(), geolocation=(), payment=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ],
      },
      // The season paintings hardly ever change. Kept by the browser for a
      // week, they are there at once on the next visit.
      {
        source: "/season/:file*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=2592000",
          },
        ],
      },
    ];
  },
  images: {
    domains: [
      "source.unsplash.com",
      "images.unsplash.com",
      "hxcygmrgqrfjoggeuwnw.supabase.co",
    ],
  },
  // "/" (app/page.tsx) is the main landing page; the old /home page is kept
  // in the repo but every link that targets /home lands on "/".
  async redirects() {
    return [
      { source: "/home", destination: "/", permanent: false },
      // One sign-in page (/login). Old sign-in URLs land there; Next keeps
      // the query string, so ?callbackUrl= still works.
      { source: "/login/:portal", destination: "/login", permanent: true },
      { source: "/welcome", destination: "/login", permanent: true },
      {
        source: "/register",
        has: [{ type: "query", key: "mode", value: "signup" }],
        destination: "/signup/student",
        permanent: true,
      },
      { source: "/register", destination: "/login", permanent: true },
      // The profile's old "My Bookings" tab showed sample tickets; real
      // bookings live on /bookings now.
      {
        source: "/user/profile",
        has: [{ type: "query", key: "tab", value: "my-bookings" }],
        destination: "/bookings",
        permanent: false,
      },
    ];
  },
  // ✅ Fix turbopack root detection with multiple lockfiles
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
