/**
 * The address people open, for share links, robots.txt and the sitemap. Set
 * SITE_URL when building for a server; Vercel's own variable also works.
 */
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE_URL = (
  process.env.SITE_URL ||
  (vercel ? `https://${vercel}` : "http://localhost:3000")
).replace(/\/+$/, "");

/** Picture shown when a link is shared and the page has none of its own. */
export const SHARE_IMAGE = "/landing/share.jpg";
