// src/lib/kanorio.ts
import type { AstroCookies } from "astro";
import { PREVIEW_COOKIE_NAME, isValidPreviewTokenFormat, previewHeaders } from "@kanorio/sdk/preview";

const SITE_URL = import.meta.env.PUBLIC_KANORIO_SITE_URL;

export async function kanorio<T>(path: string, cookies: AstroCookies): Promise<T | null> {
  const url = new URL(`/api/v1${path}`, SITE_URL);
  // Draft mode: the draft route keeps the dashboard's preview token in a cookie, and reads ask for drafts with it
  const token = cookies.get(PREVIEW_COOKIE_NAME)?.value;
  if (isValidPreviewTokenFormat(token)) {
    const draft = new URL(url);
    draft.searchParams.set("preview", "1");
    const res = await fetch(draft, { headers: previewHeaders(token) });
    // 401: the token has expired (they last an hour). Show what is published until the owner opens the page from the dashboard again
    if (res.status !== 401) return read<T>(res, path, cookies);
  }
  return read<T>(await fetch(url), path, cookies);
}

async function read<T>(res: Response, path: string, cookies: AstroCookies): Promise<T | null> {
  if (res.status === 404) return null;
  if (res.status === 400 && /[?&]locale=/.test(path)) {
    // A language this site serves but the owner has not put live in Kanorio yet: read the primary text instead of failing the page
    const code = ((await res.clone().json()) as { error?: { code?: string } }).error?.code;
    if (code === "UNSUPPORTED_LOCALE") return kanorio<T>(path.replace(/([?&])locale=[^&]*&?/, "$1").replace(/[?&]$/, ""), cookies);
  }
  if (!res.ok) throw new Error(`Kanorio ${res.status} for ${path}`);
  return (await res.json()) as T;
}
