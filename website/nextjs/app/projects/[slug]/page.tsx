// app/projects/[slug]/page.tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cacheTag, image, seoMetadata } from "@kanorio/sdk";
import { toNextMetadata } from "@kanorio/sdk/next";
import { KanorioImage } from "@/components/kanorio-image";
import { kanorio } from "@/lib/kanorio";
import { assetIdOf, readSections } from "@/lib/sections";
import type { DeliveryAssetMap, KanorioCollectionsMap } from "@/types/kanorio";

function loadProject(slug: string) {
  // Read by slug like a blog post, so tag it with the collection: every change to a project is sent with `collection:projects`
  return kanorio<KanorioCollectionsMap["projects"]["single"]>(`/collections/projects/items/${encodeURIComponent(slug)}`, [
    cacheTag.collection("projects"),
  ]);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const data = await loadProject((await params).slug);
  if (!data) return {};
  // An item of a collection with a pathTemplate has `fieldData.seo` with the fallbacks applied: same rules as a blog post
  return toNextMetadata(seoMetadata(data.item));
}

function SectionImage({ reference, caption, assets }: { reference: string; caption?: string; assets: DeliveryAssetMap }) {
  const picture = image.resolve(assetIdOf(reference), assets);
  if (!picture) return null;
  return (
    <figure>
      <KanorioImage image={picture} sizes="(min-width: 800px) 768px, 100vw" style={{ width: "100%", height: "auto" }} />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

export default async function Project({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await loadProject(slug);
  if (!data) notFound();

  const { item, assets } = data;
  const cover = image.resolve(item.fieldData.cover, assets);
  return (
    <article>
      <h1>{item.fieldData.name}</h1>
      {cover && <KanorioImage image={cover} sizes="(min-width: 800px) 768px, 100vw" style={{ width: "100%", height: "auto" }} />}
      {readSections(item.fieldData.sections).map((section, index) =>
        section.type === "text" ? (
          <section key={index}>
            {section.heading && <h2>{section.heading}</h2>}
            <p>{section.text}</p>
          </section>
        ) : (
          <SectionImage key={index} reference={section.image} caption={section.caption} assets={assets} />
        )
      )}
    </article>
  );
}
