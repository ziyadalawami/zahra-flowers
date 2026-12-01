import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { buildRobots } from "@/lib/seo/sitemap-rules";

/** /robots.txt (SEO round 2026-12-02). Vercel previews are closed to crawlers. */
export default function robots(): MetadataRoute.Robots {
  return buildRobots(env.BETTER_AUTH_URL, { preview: env.VERCEL_ENV === "preview" });
}
