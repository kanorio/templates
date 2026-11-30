// app/[locale]/projects/[slug]/page.tsx
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cacheTag, image, seoMetadata } from "@kanorio/sdk";
import { toNextMetadata } from "@kanorio/sdk/next";
import { KanorioImage } from "@/components/kanorio-image";
import { kanorio } from "@/lib/kanorio";
import { SITE, href, localeParam, localeTags } from "@/lib/locales";
import { siteInfo } from "@/lib/site";
import { assetIdOf, readSections } from "@/lib/sections";
import type { KanorioCollectionsMap } from "@/types/kanorio";

type Params = { params: Promise<{ locale: string; slug: string }> };

function loadProject(locale: string, slug: string) {
  const query = localeParam(locale);
  return kanorio<KanorioCollectionsMap["projects"]["single"]>(
    `/collections/projects/items/${encodeURIComponent(slug)}${query ? `?${query}` : ""}`,
    localeTags([cacheTag.collection("projects")], locale)
  );
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, slug } = await params;
  const data = await loadProject(locale, slug);
  if (!data) return {};
  // Machine translation never fills json fields: until `sections` is translated, the page body is in the primary language.
  // Use the body's language as the page's, so it points at the primary page as canonical instead of claiming a translation
  const item = { ...data.item, resolvedLocale: data.item.fieldLocales?.sections ?? data.item.resolvedLocale };
  return toNextMetadata(seoMetadata(item, { siteUrl: (await siteInfo(locale)).homeUrl ?? undefined, site: SITE, requestLocale: locale }));
}

export default async function Project({ params }: Params) {
  const { locale, slug } = await params;
  const data = await loadProject(locale, slug);
  if (!data) notFound();
  const { item, assets } = data;
  if (item.slug !== slug) permanentRedirect(href(`/projects/${item.slug}`, locale));
  const cover = image.resolve(item.fieldData.cover, assets);
  return (
    <article>
      <h1>{item.fieldData.name}</h1>
      {cover && <KanorioImage image={cover} sizes="(min-width: 800px) 768px, 100vw" style={{ width: "100%", height: "auto" }} />}
      {readSections(item.fieldData.sections).map((section, index) => {
        if (section.type === "text") {
          return (
            <section key={index}>
              {section.heading && <h2>{section.heading}</h2>}
              <p>{section.text}</p>
            </section>
          );
        }
        const picture = image.resolve(assetIdOf(section.image), assets);
        return picture ? (
          <figure key={index}>
            <KanorioImage image={picture} sizes="(min-width: 800px) 768px, 100vw" style={{ width: "100%", height: "auto" }} />
            {section.caption && <figcaption>{section.caption}</figcaption>}
          </figure>
        ) : null;
      })}
    </article>
  );
}
