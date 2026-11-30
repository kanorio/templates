// lib/kanorio.ts
import { cookies, draftMode } from "next/headers";
import { prefixCacheTags } from "@kanorio/sdk";
import { PREVIEW_COOKIE_NAME, isValidPreviewTokenFormat, previewHeaders } from "@kanorio/sdk/preview";

const SITE_URL = process.env.NEXT_PUBLIC_KANORIO_SITE_URL!;

export async function kanorio<T>(path: string, tags: string[]): Promise<T | null> {
  const url = new URL(`/api/v1${path}`, SITE_URL);
  // Draft mode is on after the dashboard's View site: read drafts with the preview token the draft route kept in a cookie.
  // Drafts are never cached
  if ((await draftMode()).isEnabled) {
    const token = (await cookies()).get(PREVIEW_COOKIE_NAME)?.value;
    if (isValidPreviewTokenFormat(token)) {
      const draft = new URL(url);
      draft.searchParams.set("preview", "1");
      const res = await fetch(draft, { headers: previewHeaders(token), cache: "no-store" });
      // 401: the token has expired (they last an hour). Show what is published until the owner opens the page from the dashboard again
      if (res.status !== 401) return read<T>(res, path, tags);
    }
  }
  return read<T>(await fetch(url, { next: { tags: prefixCacheTags(tags), revalidate: 3600 } }), path, tags);
}

async function read<T>(res: Response, path: string, tags: string[]): Promise<T | null> {
  if (res.status === 404) return null;
  if (res.status === 400 && path.includes("locale=")) {
    // A language this front end serves but the site has not put live yet: read the primary text instead of failing the page
    const code = ((await res.clone().json()) as { error?: { code?: string } }).error?.code;
    if (code === "UNSUPPORTED_LOCALE") return kanorio<T>(path.replace(/([?&])locale=[^&]*&?/, "$1").replace(/[?&]$/, ""), tags);
  }
  if (!res.ok) throw new Error(`Kanorio ${res.status} for ${path}`);
  return (await res.json()) as T;
}
