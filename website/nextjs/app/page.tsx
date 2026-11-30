// app/page.tsx
import Link from "next/link";
import { cacheTag, image } from "@kanorio/sdk";
import { KanorioImage } from "@/components/kanorio-image";
import { kanorio } from "@/lib/kanorio";
import type { KanorioCollectionsMap } from "@/types/kanorio";

export default async function Home() {
  const [home, posts, projects] = await Promise.all([
    // A single-item collection has one item and no slug. It is a 404 until the owner publishes it: the page still renders
    kanorio<KanorioCollectionsMap["home"]["single"]>("/collections/home/item", [cacheTag.collection("home")]),
    kanorio<KanorioCollectionsMap["blog"]["list"]>("/collections/blog/items?sort=-publishedAt&limit=3&fields=title", [cacheTag.collection("blog")]),
    kanorio<KanorioCollectionsMap["projects"]["list"]>("/collections/projects/items?sort=-publishedAt&limit=3&fields=name,summary", [
      cacheTag.collection("projects"),
    ]),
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
      <section>
        <h2>Projects</h2>
        <ul>
          {projects?.data.map((project) => (
            <li key={project.id}>
              <Link href={project.path ?? `/projects/${project.slug}`}>{project.fieldData.name}</Link>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>Latest posts</h2>
        <ul>
          {posts?.data.map((post) => (
            <li key={post.id}>
              <Link href={post.path ?? `/blog/${post.slug}`}>{post.fieldData.title}</Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
