// src/pages/api/draft.ts
import type { APIRoute } from "astro";
import { createPreviewRouteHandler } from "@kanorio/sdk/preview";

// Checks the preview token with Kanorio, keeps it in an HttpOnly cookie and goes back to the page (a path on this site only)
const handler = createPreviewRouteHandler({ siteUrl: import.meta.env.PUBLIC_KANORIO_SITE_URL });

export const GET: APIRoute = ({ request }) => handler(request);
