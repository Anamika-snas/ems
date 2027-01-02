import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Search engines may read the public pages, not the signed-in ones. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api/",
        "/sb/",
        "/certificate/",
        // "/club" alone would also match "/clubs".
        "/club$",
        "/club/",
        "/dashboard",
        "/faculty",
        "/student",
        "/user/",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
