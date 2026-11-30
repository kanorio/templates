// src/pages/api/draft/exit.ts
import type { APIRoute } from "astro";
import { PREVIEW_COOKIE_NAME, sanitizePreviewRedirectPath } from "@kanorio/sdk/preview";

// Forgets the preview token and goes back to the page (a path on this site only)
export const GET: APIRoute = ({ url, cookies, redirect }) => {
  cookies.delete(PREVIEW_COOKIE_NAME, { path: "/" });
  return redirect(sanitizePreviewRedirectPath(url.searchParams.get("redirect")), 307);
};
