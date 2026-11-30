// app/[locale]/layout.tsx
import type { Metadata } from "next";
import { draftMode } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Analytics } from "@/components/analytics";
import { PreviewBanner } from "@/components/preview-banner";
import { SITE, href } from "@/lib/locales";
import { siteInfo } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { name, homeUrl } = await siteInfo((await params).locale);
  return {
    // Canonical paths and share links resolve against the front end's address. Until the owner enters it, they are written as
    // paths, with no domain
    metadataBase: homeUrl ? new URL(homeUrl) : undefined,
    title: name ? { template: `%s | ${name}`, default: name } : undefined,
  };
}

export function generateStaticParams() {
  return (SITE.locales ?? []).map((route) => ({ locale: route.locale }));
}

async function DraftBanner() {
  return (await draftMode()).isEnabled ? <PreviewBanner /> : null;
}

// No app/layout.tsx: each locale's root layout sets <html lang>
export default async function RootLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!SITE.locales?.some((route) => route.locale === locale)) notFound();
  return (
    <html lang={locale}>
      <body>
        <Suspense>
          <DraftBanner />
        </Suspense>
        <nav aria-label="Language">
          {SITE.locales?.map((route) => (
            <a key={route.locale} href={href("/", route.locale)} hrefLang={route.locale} aria-current={route.locale === locale ? "true" : undefined}>
              {route.locale.toUpperCase()}
            </a>
          ))}
        </nav>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
