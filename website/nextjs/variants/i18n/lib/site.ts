// lib/site.ts
import { kanorio } from "@/lib/kanorio";
import { localeParam } from "@/lib/locales";

/** The site's name in a language, and its front end's address: the frontend URL on the Frontend page in Kanorio */
export type SiteInfo = { name: string | null; homeUrl: string | null };

// Neither has a tag this app can know, and both change rarely: the hourly refresh in lib/kanorio.ts picks up a change. Every
// page of a request asks the same URL, so Next.js sends one request
export async function siteInfo(locale: string): Promise<SiteInfo> {
  const query = localeParam(locale);
  return (await kanorio<SiteInfo>(`/site${query ? `?${query}` : ""}`, [])) ?? { name: null, homeUrl: null };
}
