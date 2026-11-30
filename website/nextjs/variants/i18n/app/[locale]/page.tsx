// app/[locale]/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { buildAlternates, cacheTag, image } from "@kanorio/sdk";
import { KanorioImage } from "@/components/kanorio-image";
import { kanorio } from "@/lib/kanorio";
import { SITE, href, localeParam, localeTags } from "@/lib/locales";
import { siteInfo } from "@/lib/site";
import type { KanorioCollectionsMap } from "@/types/kanorio";

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  // The home page exists in every language: canonical and hreflang for each, as full URLs on the front end's address
  const { homeUrl } = await siteInfo(locale);
  if (!homeUrl) return {};
  const { canonical, languages } = buildAlternates({ siteUrl: homeUrl, site: SITE, path: "/", requestLocale: locale, availableLocales: "all" });
  return { alternates: { canonical, languages } };
}

export default async function Home({ params }: Params) {
  const { locale } = await params;
  const query = localeParam(locale);
  const [home, posts, projects] = await Promise.all([
    kanorio<KanorioCollectionsMap["home"]["single"]>(`/collections/home/item${query ? `?${query}` : ""}`, localeTags([cacheTag.collection("home")], locale)),
    kanorio<KanorioCollectionsMap["blog"]["list"]>(`/collections/blog/items?sort=-publishedAt&limit=3&fields=title${query ? `&${query}` : ""}`, localeTags([cacheTag.collection("blog")], locale)),
    kanorio<KanorioCollectionsMap["projects"]["list"]>(
      `/collections/projects/items?sort=-publishedAt&limit=3&fields=name,summary${query ? `&${query}` : ""}`,
      localeTags([cacheTag.collection("projects")], locale)
    ),
  ]);
  const hero = home ? image.resolve(home.item.fieldData.hero, home.assets) : undefined;
  return (
    <>
      {home && (
        <header>
          <h1>{home.item.fieldData.headline}</h1>
          {home.item.fieldData.intro && <p>{home.item.fieldData.intro}</p>}
          {hero && <KanorioImage image={hero} preload sizes="100vw" style={{ width: "100%", height: "auto" }} />}
        </header>
      )}
      <ul>
        {/* `path` already has this locale's prefix and slug */}
        {projects?.data.map((project) => (
          <li key={project.id}>
            <Link href={project.path ?? href(`/projects/${project.slug}`, locale)}>{project.fieldData.name}</Link>
          </li>
        ))}
      </ul>
      <ul>
        {posts?.data.map((post) => (
          <li key={post.id}>
            <Link href={post.path ?? href(`/blog/${post.slug}`, locale)}>{post.fieldData.title}</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
