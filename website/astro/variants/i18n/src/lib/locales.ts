// src/lib/locales.ts
import { localizeCacheTags, localizedPath, type SiteLocaleMeta } from "@kanorio/sdk";

// The languages this site serves: the same codes and URL prefixes as the site's languages in Kanorio (`locales[]` of
// GET /api/v1/site). The primary locale has no prefix
export const SITE: SiteLocaleMeta & { primaryLocale: string } = {
  primaryLocale: "en",
  locales: [
    { locale: "en", isPrimary: true, pathPrefix: null },
    { locale: "es", isPrimary: false, pathPrefix: "es" },
  ],
};

/**
 * The language of a request, from the `[...lang]` part of its address: nothing is the primary language, a prefix is that
 * language's. Anything else (including the primary language's own code, which Kanorio's middleware sends back to the root
 * path) is not a page of this site: null
 */
export function localeOf(lang: string | undefined): string | null {
  if (!lang) return SITE.primaryLocale;
  return SITE.locales?.find((route) => !route.isPrimary && route.pathPrefix === lang)?.locale ?? null;
}

/** An in-site link in a language: href("/projects", "es") is "/es/projects"; the primary language stays "/projects" */
export const href = (path: string, locale: string) => localizedPath(path, locale, SITE);

/** `locale=<code>` for a read in a secondary language; nothing for the primary language */
export const localeParam = (locale: string) => (locale === SITE.primaryLocale ? "" : `locale=${encodeURIComponent(locale)}`);

/** Adds `locale` to a Content Delivery API path that may already have a query */
export const withLocale = (path: string, locale: string) => {
  const param = localeParam(locale);
  return param ? `${path}${path.includes("?") ? "&" : "?"}${param}` : path;
};

/** Cache tags of a read in this language: a secondary language adds `<tag>@<locale>` (for front ends that cache by tag) */
export const localeTags = (tags: string[], locale: string) => localizeCacheTags(tags, locale === SITE.primaryLocale ? null : locale);
