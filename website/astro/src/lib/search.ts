// src/lib/search.ts
const SITE_URL = import.meta.env.PUBLIC_KANORIO_SITE_URL;

export interface SearchHit {
  kind: "PAGE" | "COLLECTION_ITEM" | "PRODUCT" | "CATEGORY";
  /** For COLLECTION_ITEM: blog, or a collection of your own that has search turned on */
  collectionKey: string | null;
  refId: string;
  slug: string | null;
  title: string;
  /** The result's path on your site; null for an item of a collection without a page of its own */
  url: string | null;
  /** Text around the first match */
  snippet: string;
}

export type SearchResult = { ok: true; hits: SearchHit[]; total: number } | { ok: false; reason: "too_short" | "too_long" | "unavailable" };

// Everything the site has published: posts, items of collections with search turned on, pages and products. Every query is
// different and the index changes with every publish; pages render on request, so nothing here is cached
export async function searchSite(query: string): Promise<SearchResult> {
  const url = new URL("/api/v1/search", SITE_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "20");
  url.searchParams.set("total", "true");
  const res = await fetch(url);
  if (res.status === 400) {
    // q needs one term of 3 letters or digits, or of 2 Chinese, Japanese, Korean or Thai characters, and at most 100 characters
    const code = ((await res.json()) as { error?: { code?: string } }).error?.code;
    if (code === "QUERY_REQUIRED" || code === "QUERY_TOO_SHORT") return { ok: false, reason: "too_short" };
    if (code === "QUERY_TOO_LONG") return { ok: false, reason: "too_long" };
  }
  if (!res.ok) return { ok: false, reason: "unavailable" };
  const body = (await res.json()) as { data: SearchHit[]; total?: number };
  return { ok: true, hits: body.data, total: body.total ?? body.data.length };
}

/** Where a result links to. Only a path on this site: a result without one is listed without a link */
export const hitHref = (hit: SearchHit) => (hit.url?.startsWith("/") && !hit.url.startsWith("//") ? hit.url : null);
