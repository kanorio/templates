// proxy.ts
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { requestLocaleOf } from "@kanorio/sdk";
import { createKanorioMiddleware } from "@kanorio/sdk/edge";
import { serverKey } from "@kanorio/sdk/server";
import { SITE } from "@/lib/locales";

const kanorioEdge = createKanorioMiddleware({
  siteUrl: process.env.NEXT_PUBLIC_KANORIO_SITE_URL!,
  serverKey: serverKey(process.env.KANORIO_SERVER_KEY),
});

// Not pages, so they keep their own address: the route handlers under /api, Next.js and host internals, /.well-known, and any
// path whose last segment has a dot (/robots.txt, /sitemap.xml). A page slug with a dot in it needs a rule of its own
const NOT_A_PAGE = /^\/(?:api|_next|_vercel|\.well-known)(?:\/|$)|\.[^/]+$/;

// Next.js runs the proxy again for the address it rewrote to (/projects → /en/projects). Without a mark, that second pass would
// see the primary language's code as a prefix and redirect back to /projects, forever. The mark is random per server process,
// so a visitor cannot send it to skip the edge rules (redirects and crawler blocks)
const REWRITE_HEADER = "x-locale-rewrite";
const REWRITE_MARK = crypto.randomUUID();

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  if (request.headers.get(REWRITE_HEADER) === REWRITE_MARK) {
    const headers = new Headers(request.headers);
    headers.delete(REWRITE_HEADER);
    return NextResponse.next({ request: { headers } });
  }
  // The dashboard's View site opens a page with a short-lived preview token in ?kp=: the draft route keeps it in a cookie
  const kp = request.nextUrl.searchParams.get("kp");
  if (kp) {
    const page = request.nextUrl.clone();
    page.searchParams.delete("kp");
    const draft = new URL("/api/draft", request.url);
    draft.searchParams.set("token", kp);
    draft.searchParams.set("redirect", `${page.pathname}${page.search}`);
    return NextResponse.redirect(draft);
  }
  // Kanorio first: redirects, crawler rules, the IndexNow key file and /{prefix}/llms.txt
  const handled = await kanorioEdge.handleRequest(request, event);
  if (handled) return handled;
  if (NOT_A_PAGE.test(request.nextUrl.pathname)) return NextResponse.next();
  const { locale, pathname, redirectTo } = requestLocaleOf(request.nextUrl.pathname, SITE);
  // The primary locale's code used as a prefix (/en/projects) goes back to the root path
  if (redirectTo) return NextResponse.redirect(new URL(`${redirectTo}${request.nextUrl.search}`, request.url), 301);
  // Every page lives under app/[locale]: /projects renders with locale "en" and the address bar keeps /projects
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  const headers = new Headers(request.headers);
  headers.set(REWRITE_HEADER, REWRITE_MARK);
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
