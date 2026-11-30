// src/lib/site.ts
import type { AstroCookies } from "astro";
import { kanorio } from "./kanorio";

/**
 * The site's name, its language and its front end's address, as the owner set them in Kanorio. The address is the frontend URL
 * on the Frontend page, the one Kanorio also puts in the sitemap
 */
export type SiteInfo = { name: string | null; primaryLocale: string | null; homeUrl: string | null };

export const siteInfo = async (cookies: AstroCookies): Promise<SiteInfo> =>
  (await kanorio<SiteInfo>("/site", cookies)) ?? { name: null, primaryLocale: null, homeUrl: null };
