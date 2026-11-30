// app/[locale]/search/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { hitHref, searchSite } from "@/lib/search";

// A results page is not a page of its own for search engines
export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

const MESSAGES = {
  too_short: "Type at least three letters or digits, or two Chinese, Japanese, Korean or Thai characters.",
  too_long: "Use 100 characters or fewer.",
  unavailable: "Search is not available right now. Try again in a moment.",
};

async function Results({ searchParams, locale }: { searchParams: Promise<{ q?: string }>; locale: Promise<string> }) {
  const q = ((await searchParams).q ?? "").trim();
  if (!q) return null;
  const result = await searchSite(q, await locale);
  if (!result.ok) return <p>{MESSAGES[result.reason]}</p>;
  return (
    <>
      <p>{result.total === 1 ? "1 result" : `${result.total} results`}</p>
      <ul>
        {result.hits.map((hit) => {
          const href = hitHref(hit);
          return (
            <li key={`${hit.kind}:${hit.refId}`}>
              {href ? <Link href={href}>{hit.title}</Link> : hit.title}
              {hit.snippet && <p>{hit.snippet}</p>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function Search({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  return (
    <>
      <h1>Search</h1>
      {/* The form posts to the address the visitor is on (/search or /es/search), so it searches in that language */}
      <form role="search">
        <input type="search" name="q" aria-label="Search the site" maxLength={100} required />
        <button type="submit">Search</button>
      </form>
      {/* The results depend on the request: render them apart, so the rest of the page can be static */}
      <Suspense>
        <Results searchParams={searchParams} locale={params.then((p) => p.locale)} />
      </Suspense>
    </>
  );
}
