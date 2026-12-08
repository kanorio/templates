// lib/kanorio.ts
import { cookies, draftMode } from "next/headers";
import { createNextReader } from "@kanorio/sdk/next";

// Published reads are cached with Kanorio's cache tags and revalidated after an hour at most. In draft mode (after the dashboard's
// View site) drafts are read with the preview token the draft route kept in a cookie, and never cached. A 404 is null
const read = createNextReader({ siteUrl: process.env.NEXT_PUBLIC_KANORIO_SITE_URL!, draftMode, cookies });

export function kanorio<T>(path: string, tags: string[]): Promise<T | null> {
  return read<T>(path, { tags });
}
