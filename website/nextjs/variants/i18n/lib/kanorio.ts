// lib/kanorio.ts
import { cookies, draftMode } from "next/headers";
import { createNextReader } from "@kanorio/sdk/next";

// As in the main guide, and a language this front end serves but the site has not put live yet reads the primary text instead of failing the page
const read = createNextReader({ siteUrl: process.env.NEXT_PUBLIC_KANORIO_SITE_URL!, draftMode, cookies, localeFallback: "primary" });

export function kanorio<T>(path: string, tags: string[]): Promise<T | null> {
  return read<T>(path, { tags });
}
