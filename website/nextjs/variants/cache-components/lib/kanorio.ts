// lib/kanorio.ts
import { cacheLife, cacheTag } from "next/cache";
import { cookies, draftMode } from "next/headers";
import { frameworkCacheTags } from "@kanorio/sdk";
import { PREVIEW_COOKIE_NAME, isValidPreviewTokenFormat, previewHeaders } from "@kanorio/sdk/preview";

const SITE_URL = process.env.NEXT_PUBLIC_KANORIO_SITE_URL!;

export async function kanorio<T>(path: string): Promise<T | null> {
  // Drafts are read outside "use cache", with the preview token the draft route kept in a cookie
  if ((await draftMode()).isEnabled) {
    const token = (await cookies()).get(PREVIEW_COOKIE_NAME)?.value;
    if (isValidPreviewTokenFormat(token)) {
      const draft = new URL(`/api/v1${path}`, SITE_URL);
      draft.searchParams.set("preview", "1");
      const res = await fetch(draft, { headers: previewHeaders(token), cache: "no-store" });
      // 401: the token has expired. Show what is published until the owner opens the page from the dashboard again
      if (res.status !== 401) return read<T>(res, path);
    }
  }
  return kanorioPublished<T>(path);
}

/** Published content only, cached. generateStaticParams runs at build time with no request, so it calls this directly */
export async function kanorioPublished<T>(path: string): Promise<T | null> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(new URL(`/api/v1${path}`, SITE_URL));
  // The response lists what it used; tag after the read
  cacheTag(...frameworkCacheTags(res.headers));
  return read<T>(res, path);
}

async function read<T>(res: Response, path: string): Promise<T | null> {
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Kanorio ${res.status} for ${path}`);
  return (await res.json()) as T;
}
