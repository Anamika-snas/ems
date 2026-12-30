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
};

export default nextConfig;
