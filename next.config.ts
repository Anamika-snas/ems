import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
  // The season paintings hardly ever change. Kept by the browser for a week,
  // they are there at once on the next visit instead of being asked for again.
  async headers() {
    return [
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
  // ✅ Fix turbopack root detection with multiple lockfiles
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
