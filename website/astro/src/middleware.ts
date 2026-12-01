// src/middleware.ts
import { defineMiddleware } from "astro:middleware";
import { createKanorioMiddleware } from "@kanorio/sdk/edge";
import { serverKey } from "@kanorio/sdk/server";

// The dashboard's redirects and AI crawler rules, the IndexNow key file, and reports of AI crawler visits (they need the
// server key, read at runtime on the server)
const kanorioEdge = createKanorioMiddleware({
  siteUrl: import.meta.env.PUBLIC_KANORIO_SITE_URL,
  serverKey: serverKey(process.env.KANORIO_SERVER_KEY),
});

export const onRequest = defineMiddleware(async (context, next) => {
  // The dashboard's View site opens a page with a short-lived preview token in ?kp=. Hand it to the draft route, which checks it
  // with Kanorio, keeps it in a cookie and comes back to the same page without it
  const kp = context.url.searchParams.get("kp");
  if (kp) {
    const page = new URL(context.url);
    page.searchParams.delete("kp");
    const draft = new URLSearchParams({ token: kp, redirect: `${page.pathname}${page.search}` });
    return context.redirect(`/api/draft?${draft}`, 307);
  }
  return (await kanorioEdge.handleRequest(context.request)) ?? next();
});
