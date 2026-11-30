// src/lib/site.ts
import type { AstroCookies } from "astro";
import { kanorio } from "./kanorio";
import { withLocale } from "./locales";

/** The site's name in a language, and its front end's address: the frontend URL on the Frontend page in Kanorio */
export type SiteInfo = { name: string | null; homeUrl: string | null };

export const siteInfo = async (locale: string, cookies: AstroCookies): Promise<SiteInfo> =>
  (await kanorio<SiteInfo>(withLocale("/site", locale), cookies)) ?? { name: null, homeUrl: null };
