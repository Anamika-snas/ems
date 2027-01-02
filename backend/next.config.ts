import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The frontend compresses what it sends to the browser; doing it twice
  // only burns CPU here.
  compress: false,
  eslint: { ignoreDuringBuilds: true },
  turbopack: { root: __dirname },
  // Native module (bcrypt on worker threads); must not be bundled.
  serverExternalPackages: ["@node-rs/bcrypt"],
  // The backend has no pages: opening its bare address goes to the site.
  async redirects() {
    return [
      {
        source: "/",
        destination: process.env.NEXTAUTH_URL || "http://localhost:3000",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
