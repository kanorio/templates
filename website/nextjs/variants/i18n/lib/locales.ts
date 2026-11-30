// lib/locales.ts
import { localizeCacheTags, localizedPath, type SiteLocaleMeta } from "@kanorio/sdk";

// The languages this front end serves: the same codes and URL prefixes as the site's languages in Kanorio (`locales[]` of
// GET /api/v1/site). The primary locale has no prefix
export const SITE: SiteLocaleMeta & { primaryLocale: string } = {
  primaryLocale: "en",
  locales: [
    { locale: "en", isPrimary: true, pathPrefix: null },
    { locale: "es", isPrimary: false, pathPrefix: "es" },
  ],
};

const isPrimary = (locale: string) => locale === SITE.primaryLocale;

/** An in-site link in a locale: href("/projects", "es") is "/es/projects"; the primary locale stays "/projects" */
export const href = (path: string, locale: string) => localizedPath(path, locale, SITE);

/** `locale=<code>` for a read in a secondary locale; nothing for the primary locale */
export const localeParam = (locale: string) => (isPrimary(locale) ? "" : `locale=${encodeURIComponent(locale)}`);

/** Cache tags for a read in this locale: a secondary locale adds `<tag>@<locale>`, so its translation going live refreshes only it */
export const localeTags = (tags: string[], locale: string) => localizeCacheTags(tags, isPrimary(locale) ? null : locale);
