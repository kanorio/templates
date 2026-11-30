// src/lib/kanorio-seo.ts
import { seoRewrites } from "@kanorio/sdk";

// Astro has no proxy rewrites, and a redirect would send crawlers to another domain: serve the site's SEO files from endpoints
const targets = seoRewrites({ siteUrl: import.meta.env.PUBLIC_KANORIO_SITE_URL, framework: "astro" });

export async function proxySeoFile(path: string): Promise<Response> {
  const res = await fetch(targets[path]);
  return new Response(res.body, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("Content-Type") ?? "text/plain; charset=utf-8" },
  });
}
