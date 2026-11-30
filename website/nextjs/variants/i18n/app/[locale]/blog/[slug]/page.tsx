// app/[locale]/blog/[slug]/page.tsx
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cacheTag, image, seoMetadata } from "@kanorio/sdk";
import { toNextMetadata } from "@kanorio/sdk/next";
import { ArticleBody } from "@/components/article-body";
import { KanorioImage } from "@/components/kanorio-image";
import { kanorio } from "@/lib/kanorio";
import { SITE, href, localeParam, localeTags } from "@/lib/locales";
import { siteInfo } from "@/lib/site";
import type { KanorioCollectionsMap } from "@/types/kanorio";

type Params = { params: Promise<{ locale: string; slug: string }> };

function loadPost(locale: string, slug: string) {
  const query = localeParam(locale);
  return kanorio<KanorioCollectionsMap["blog"]["single"]>(
    `/collections/blog/items/${encodeURIComponent(slug)}?expand=authors,categories&formats=html${query ? `&${query}` : ""}`,
    localeTags([cacheTag.collection("blog")], locale)
  );
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, slug } = await params;
  const data = await loadPost(locale, slug);
  if (!data) return {};
  // The item's own path and localePaths give the canonical and hreflang: pass them as they come, with the locale of the URL
  return toNextMetadata(seoMetadata(data.item, { siteUrl: (await siteInfo(locale)).homeUrl ?? undefined, site: SITE, requestLocale: locale }));
}

export default async function BlogPost({ params }: Params) {
  const { locale, slug } = await params;
  const data = await loadPost(locale, slug);
  if (!data) notFound();
  const { item, assets } = data;
  // Each language can have its own slug. Asked with another language's slug, Kanorio returns this language's: go there for good
  if (item.slug !== slug) permanentRedirect(href(`/blog/${item.slug}`, locale));
  const cover = image.resolve(item.fieldData.cover_image, assets);
  return (
    <article>
      <h1>{item.fieldData.title}</h1>
      {cover && <KanorioImage image={cover} sizes="(min-width: 800px) 768px, 100vw" style={{ width: "100%", height: "auto" }} />}
      <ArticleBody item={item} assets={assets} />
    </article>
  );
}
