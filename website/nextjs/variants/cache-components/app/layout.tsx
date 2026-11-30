// app/layout.tsx
import type { Metadata } from "next";
import { draftMode } from "next/headers";
import { Suspense } from "react";
import { Analytics } from "@/components/analytics";
import { PreviewBanner } from "@/components/preview-banner";
import { kanorioPublished } from "@/lib/kanorio";

type Site = { name: string | null; primaryLocale: string | null; homeUrl: string | null };

// The site's name, its language and its front end's address, as the owner set them in Kanorio. The address is the frontend URL
// on the Frontend page, the one Kanorio also puts in the sitemap. None of them has a tag this app can know, and they change
// rarely. Read from the cache, outside draft mode, so the layout does not make every page dynamic: kanorioPublished tags it
// with the response's own tags and keeps it for hours
const readSite = () => kanorioPublished<Site>("/site");

export async function generateMetadata(): Promise<Metadata> {
  const site = await readSite();
  return {
    // Canonical paths and share links resolve against the front end's address. Until the owner enters it, they are written as
    // paths, with no domain
    metadataBase: site?.homeUrl ? new URL(site.homeUrl) : undefined,
    title: site?.name ? { template: `%s | ${site.name}`, default: site.name } : undefined,
  };
}

async function DraftBanner() {
  return (await draftMode()).isEnabled ? <PreviewBanner /> : null;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const site = await readSite();
  return (
    <html lang={site?.primaryLocale ?? "en"}>
      <body>
        <Suspense>
          <DraftBanner />
        </Suspense>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
