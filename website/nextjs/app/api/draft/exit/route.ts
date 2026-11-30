// app/api/draft/exit/route.ts
import { draftMode } from "next/headers";
import { NextResponse } from "next/server";
import { PREVIEW_COOKIE_NAME, sanitizePreviewRedirectPath } from "@kanorio/sdk/preview";

// Leaves draft mode, forgets the preview token and goes back to the page (a path on this site only)
export async function GET(request: Request) {
  (await draftMode()).disable();
  const back = sanitizePreviewRedirectPath(new URL(request.url).searchParams.get("redirect"));
  const response = NextResponse.redirect(new URL(back, request.url));
  response.cookies.delete(PREVIEW_COOKIE_NAME);
  return response;
}
