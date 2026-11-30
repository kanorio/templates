// app/projects/page.tsx
import Link from "next/link";
import { cacheTag, image } from "@kanorio/sdk";
import { KanorioImage } from "@/components/kanorio-image";
import { kanorio } from "@/lib/kanorio";
import type { KanorioCollectionsMap } from "@/types/kanorio";

export default async function Projects() {
  // One page of up to 50 items. To read every item (for a sitemap or generateStaticParams), use listAllWithAssets
  // from @kanorio/sdk: it follows nextCursor and merges the `assets` of every page, so each cover still resolves
  const page = await kanorio<KanorioCollectionsMap["projects"]["list"]>(
    "/collections/projects/items?sort=-publishedAt&limit=50&fields=name,summary,cover",
    [cacheTag.collection("projects")]
  );
  return (
    <ul>
      {page?.data.map((project) => {
        const cover = image.resolve(project.fieldData.cover, page.assets);
        return (
          <li key={project.id}>
            {cover && (
              // A 4:3 card: CSS crops the image around the owner's focal point
              <div style={{ position: "relative", aspectRatio: "4 / 3" }}>
                <KanorioImage image={cover} fill fit="cover" sizes="(min-width: 768px) 33vw, 100vw" />
              </div>
            )}
            {/* `path` comes from the collection's pathTemplate in Kanorio: link to it instead of building the URL */}
            <Link href={project.path ?? `/projects/${project.slug}`}>{project.fieldData.name}</Link>
            {project.fieldData.summary && <p>{project.fieldData.summary}</p>}
          </li>
        );
      })}
    </ul>
  );
}
