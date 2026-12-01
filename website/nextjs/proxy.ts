// proxy.ts
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { createKanorioMiddleware } from "@kanorio/sdk/edge";
import { serverKey } from "@kanorio/sdk/server";

const kanorioEdge = createKanorioMiddleware({
  siteUrl: process.env.NEXT_PUBLIC_KANORIO_SITE_URL!,
  serverKey: serverKey(process.env.KANORIO_SERVER_KEY),
});

export function proxy(request: NextRequest, event: NextFetchEvent) {
  // The dashboard's View site opens a page with a short-lived preview token in ?kp=. Hand it to the draft route as `token` (a
  // `kp` there would be sent on again), which checks it with Kanorio, keeps it in a cookie and comes back to the same page
  const kp = request.nextUrl.searchParams.get("kp");
  if (kp) {
    const page = request.nextUrl.clone();
    page.searchParams.delete("kp");
    const draft = new URL("/api/draft", request.url);
    draft.searchParams.set("token", kp);
    draft.searchParams.set("redirect", `${page.pathname}${page.search}`);
    return NextResponse.redirect(draft);
  }
  return kanorioEdge.handleRequest(request, event);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
