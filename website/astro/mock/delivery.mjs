// A stand-in for one site's Content Delivery API, for running this example without a Kanorio site
// and for the automated check that the guide's code works. Responses have the same shape and the same
// X-Kanorio-Cache-Tags as the real API. Usage: node mock/delivery.mjs [port]  (default 4010)
//
// Control endpoints (not part of the real API):
//   POST /__mock/posts/<slug>?title=…      change a post's title (with &locale=es, its Spanish title)
//   POST /__mock/posts/<slug>/publish      publish a post that is not published yet
//   POST /__mock/projects/<slug>?name=…    change a project's name
//   POST /__mock/home?headline=…           change the home page headline
//   GET  /__mock/hits                      how many times each API path was read
//   GET  /__mock/submissions               the form submissions received, newest last
//   GET  /__mock/pageviews                 the page views reported, newest last
//   GET  /__mock/bot-hits                  the AI crawler visits reported, newest last
//
// Draft preview: a request with ?preview=1 and the header X-Kanorio-Preview: knr_pv_example.1893456000.draft.signature also sees posts that are not
// published yet; any other preview token is refused with 401, like an expired one.
//
// The browser calls it from another origin (the form, page views), so it answers CORS like a site that lists the front end
// under allowed origins. site.json, forms.json and collections.json are generated from Kanorio's own code by a test.
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import http from "node:http";
import { fileURLToPath } from "node:url";

const SITE_ID = "ws_example123";
const collections = JSON.parse(readFileSync(new URL("./collections.json", import.meta.url), "utf8"));
const site = JSON.parse(readFileSync(new URL("./site.json", import.meta.url), "utf8"));
const forms = JSON.parse(readFileSync(new URL("./forms.json", import.meta.url), "utf8"));
const submissions = [];
const pageviews = [];
const botHits = [];
// Shaped like a real preview token (knr_pv_<site>.<expiry>.<scope>.<signature>), which the SDK checks before it asks Kanorio
const PREVIEW_TOKEN = "knr_pv_example.1893456000.draft.signature";

// Redirect rules the site owner keeps in the dashboard, served to the front end's middleware
const REDIRECTS = [
  { sourcePath: "/old-projects", targetUrl: "/projects", statusCode: 301, source: "user", locale: null, updatedAt: "2026-10-01T02:00:00.000Z" },
];

// The built-in bot check is ALTCHA proof of work: find the number n with sha256(salt + n) === challenge. The real API picks a
// large range; the mock keeps it small so the check solves in a moment
const ALTCHA_KEY = "mock-altcha-key";
function altchaChallenge() {
  const salt = randomBytes(8).toString("hex");
  const number = Math.floor(Math.random() * 1000);
  const challenge = createHash("sha256").update(`${salt}${number}`).digest("hex");
  return { algorithm: "SHA-256", challenge, maxnumber: 1000, salt, signature: createHmac("sha256", ALTCHA_KEY).update(challenge).digest("hex") };
}
/** The `_tk` a form sends: base64 JSON with the number found. True when it solves a challenge this mock signed */
function altchaSolved(token) {
  try {
    const { challenge, number, salt, signature } = JSON.parse(Buffer.from(String(token), "base64").toString("utf8"));
    const signed = createHmac("sha256", ALTCHA_KEY).update(challenge).digest("hex") === signature;
    return signed && createHash("sha256").update(`${salt}${number}`).digest("hex") === challenge;
  } catch {
    return false;
  }
}

// Image URLs have the shape the real API gives: the last path segment is the size (`assets` gives the original size),
// and replacing it with another size (`w=800,fit=scale-down`) asks the edge for that size
const ORIGINAL_SIZE = "w=12000,h=12000,fit=scale-down,q=85";
const imageUrl = (assetId, variant = ORIGINAL_SIZE) => `https://img.kanorio.com/cdn-cgi/imagedelivery/example/${assetId}/${variant}`;

const asset = (assetId) => ({
  assetId,
  url: imageUrl(assetId),
  width: 1600,
  height: 900,
  alt: null,
  focus: null,
  watermarked: false,
  mimeType: "image/webp",
  fileSize: 120000,
  kind: "image",
  placeholder: null,
  edgeColor: null,
  processing: "ready",
  credit: null,
  sourceUrl: null,
  poster: null,
  duration: null,
  pageCount: null,
  fileName: null,
});

const seo = (overrides) => ({
  title: null,
  description: null,
  keywords: null,
  ogImage: null,
  ogImageAlt: null,
  ogTitle: null,
  ogDescription: null,
  canonical: null,
  robotsIndex: "index",
  robotsFollow: "follow",
  twitterCard: "summary_large_image",
  autoOgImage: null,
  autoOgEnabled: true,
  autoOgKey: null,
  ...overrides,
});

const posts = new Map([
  [
    "first-post",
    {
      id: "item_first",
      slug: "first-post",
      publishedAt: "2026-11-01T02:00:00.000Z",
      title: "First post",
      excerpt: "How the blog is wired.",
      // the author picked a cover and a separate share image: both are asset ids, looked up in `assets`
      cover_image: "asset_cover",
      seo: { ogImage: "asset_share" },
    },
  ],
  [
    "second-post",
    {
      id: "item_second",
      slug: "second-post",
      publishedAt: "2026-11-02T02:00:00.000Z",
      title: "Second post",
      excerpt: null,
      // no cover and no share image chosen: Kanorio generated a title card from the title (a full URL)
      cover_image: null,
      // the author also set their own canonical address and asked search engines not to index the post
      seo: { autoOgImage: "https://img.example.com/auto-second-post.png", canonical: "https://www.example.com/guides/second", robotsIndex: "noindex" },
    },
  ],
  [
    "third-post",
    {
      id: "item_third",
      slug: "third-post",
      publishedAt: "2026-10-30T02:00:00.000Z",
      title: "Third post",
      excerpt: null,
      // a cover only: with no share image chosen, the cover is the share image too
      cover_image: "asset_cover",
      seo: {},
      // the body has media blocks: see MEDIA_BODY below
      body: "media",
    },
  ],
  [
    "logo-post",
    {
      id: "item_logo",
      slug: "logo-post",
      publishedAt: "2026-10-29T02:00:00.000Z",
      title: "Logo post",
      excerpt: null,
      // the cover is an SVG: Kanorio does not resize it and has no pixel size for it
      cover_image: "asset_logo",
      seo: { ogImage: "asset_share" },
    },
  ],
  [
    "fourth-post",
    {
      id: "item_fourth",
      slug: "fourth-post",
      // not published yet: lists leave it out and reading it is a 404 until POST /__mock/posts/fourth-post/publish
      publishedAt: null,
      title: "Fourth post",
      excerpt: null,
      cover_image: null,
      seo: { autoOgImage: "https://img.example.com/auto-fourth-post.png" },
    },
  ],
]);

/** The time a post published from the control endpoint gets: fixed, so every run gives the same responses */
const PUBLISHED_ON_REQUEST = "2026-11-03T02:00:00.000Z";

// The cover has what the owner can set in the media library: alt text, a focal point, and the blurred preview Kanorio makes
const ASSETS = {
  asset_share: asset("asset_share"),
  asset_cover: {
    ...asset("asset_cover"),
    alt: "A desk with a laptop",
    focus: { x: 0.2, y: 0.4 },
    placeholder: "data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",
  },
  // An SVG is served as the file it is, from the media host: no size parameters, and no width or height
  asset_logo: { ...asset("asset_logo"), url: "https://media.kanorio.com/example/logo.svg", width: null, height: null, mimeType: "image/svg+xml" },
};

// Projects: a collection of your own with a page per item (`pathTemplate` "/projects/{slug}"). The page body is the `sections`
// json field: text and image blocks, images written as `asset:<id>` and resolved in `assets`
const PROJECT_ASSETS = {
  asset_project_cafe: { ...asset("asset_project_cafe"), alt: "A cafe counter with the new menu boards", focus: { x: 0.5, y: 0.3 } },
  asset_project_bakery: { ...asset("asset_project_bakery"), alt: "Bread boxes with the new label" },
  asset_project_menu: { ...asset("asset_project_menu"), alt: "The printed menu on a table" },
};
const projects = new Map([
  [
    "riverside-cafe",
    {
      id: "item_project_cafe",
      slug: "riverside-cafe",
      publishedAt: "2026-10-20T02:00:00.000Z",
      name: "Riverside Cafe identity",
      summary: "A new name, menu and signs for a cafe by the river.",
      cover: "asset_project_cafe",
      sections: [
        { type: "text", heading: "The brief", text: "The cafe wanted regulars to feel at home and visitors to find it from the bridge." },
        { type: "image", image: "asset:asset_project_menu", caption: "The menu, printed on recycled card" },
        // A block type this front end does not know (the owner added it to the schema later): the page skips it
        { type: "video", url: "https://media.kanorio.com/example/cafe.mp4" },
        { type: "text", text: "Opening week sales were up by a third." },
      ],
    },
  ],
  [
    "harbor-bakery",
    {
      id: "item_project_bakery",
      slug: "harbor-bakery",
      publishedAt: "2026-10-10T02:00:00.000Z",
      name: "Harbor Bakery packaging",
      summary: "Labels and boxes that keep bread fresh on the way home.",
      cover: "asset_project_bakery",
      sections: [{ type: "text", heading: "What we made", text: "Twelve labels, three box sizes and a stamp for the counter." }],
    },
  ],
]);

const toProject = (source, { full }, lang = null) => {
  const translated = (lang && translations[lang]?.projects[source.slug]) || {};
  const project = { ...source, ...translated };
  const slugs = { [PRIMARY]: source.slug, ...(lang && Object.keys(translated).length ? { [lang]: source.slug } : {}) };
  return {
  id: project.id,
  slug: project.slug,
  path: `${lang ? `/${lang}` : ""}/projects/${project.slug}`,
  ...languageFields("/projects", slugs, lang, translated, ["name", "summary", "sections"]),
  publishedAt: project.publishedAt,
  updatedAt: project.publishedAt,
  imageAlt: {},
  fieldData: {
    name: project.name,
    summary: project.summary,
    cover: project.cover,
    ...(full
      ? {
          sections: project.sections,
          // the item's search metadata with the fallbacks applied: its name, and the collection's description field
          seo: { title: project.name, description: project.summary, canonical: null, robotsIndex: "index", robotsFollow: "follow" },
        }
      : {}),
  },
  };
};

// Assets an item uses: image fields and every `asset:<id>` written inside its json value
const projectAssets = (project) => {
  const ids = [project.cover, ...project.sections.filter((s) => s.type === "image").map((s) => s.image.slice("asset:".length))];
  return Object.fromEntries(ids.filter(Boolean).map((id) => [id, PROJECT_ASSETS[id]]));
};

// The home page: a single-item collection, read with GET /collections/home/item
const home = {
  id: "item_home",
  slug: "home",
  publishedAt: "2026-10-01T02:00:00.000Z",
  headline: "Design for small businesses",
  intro: "We make names, signs and packaging that people remember.",
  hero: "asset_cover",
};

// The media a post body uses, listed in `assets` of that post only, as the real API does
const file = (assetId, fields) => ({ ...asset(assetId), width: null, height: null, ...fields });
const MEDIA_ASSETS = {
  asset_gallery_a: { ...asset("asset_gallery_a"), alt: "Loaves on the counter" },
  asset_gallery_b: { ...asset("asset_gallery_b"), alt: "The crumb up close" },
  asset_video: file("asset_video", {
    url: "https://media.kanorio.com/example/tour.mp4",
    width: 1920,
    height: 1080,
    mimeType: "video/mp4",
    fileSize: 8400000,
    kind: "video",
    poster: imageUrl("asset_video_poster", "w=1280,fit=scale-down,q=85"),
    duration: 42,
    captions: [{ locale: "en", url: "https://media.kanorio.com/example/tour.en.vtt", mimeType: "text/vtt", source: "ai", edited: false }],
  }),
  asset_audio: file("asset_audio", { url: "https://media.kanorio.com/example/kitchen.mp3", mimeType: "audio/mpeg", fileSize: 1500000, kind: "audio", duration: 95 }),
  asset_pdf: file("asset_pdf", { url: "https://media.kanorio.com/example/recipe.pdf", mimeType: "application/pdf", fileSize: 240000, kind: "pdf", pageCount: 2, fileName: "recipe.pdf" }),
  asset_file: file("asset_file", {
    url: "https://media.kanorio.com/example/shopping-list.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    fileSize: 24576,
    kind: "document",
    fileName: "shopping-list.xlsx",
  }),
};

// What the real API returns for a body with a gallery, a hosted video, a YouTube embed, audio, a PDF and an attachment, on a site
// that keeps blog image zoom on and allows downloads. Images in the body use the display size (`public`); download links are
// absolute URLs on the Kanorio app host. Keep the strings byte for byte what the API sends, so a front end checked here works on a site
const inlineImage = (assetId) => imageUrl(assetId, "public");
const download = (assetId, name) => `https://app.kanorio.com/api/public/sites/${SITE_ID}/assets/${assetId}/download?name=${encodeURIComponent(name)}`;
const sized = (assetId, w) => `${imageUrl(assetId, `w=${w},fit=scale-down,q=85`)} ${w}w`;
const galleryImage = (assetId, alt) =>
  `<img class="kanorio-gallery-image" alt="${alt}" loading="lazy" data-kanorio-asset="${assetId}" data-kanorio-lightbox="true" ` +
  `src="${imageUrl(assetId, "w=800,fit=scale-down,q=85")}" srcset="${[400, 800, 1200, 1600].map((w) => sized(assetId, w)).join(", ")}" ` +
  `sizes="(max-width: 768px) 100vw, 960px" width="1600" height="900" />`;
const MEDIA_BODY = {
  content: [
    "Hello from **Third post**.",
    `![Loaves on the counter](${inlineImage("asset_gallery_a")})`,
    `![The crumb up close](${inlineImage("asset_gallery_b")})`,
    "[https://media.kanorio.com/example/tour.mp4](https://media.kanorio.com/example/tour.mp4)",
    "[https://www.youtube.com/watch?v=aqz-KE-bpKQ](https://www.youtube.com/watch?v=aqz-KE-bpKQ)",
    "[Kitchen sounds](https://media.kanorio.com/example/kitchen.mp3)",
    "[Recipe card](https://media.kanorio.com/example/recipe.pdf)",
    "[Shopping list.xlsx](https://media.kanorio.com/example/shopping-list.xlsx)",
  ].join("\n\n"),
  segments: [
    { type: "markdown", value: "Hello from **Third post**." },
    {
      type: "gallery",
      config: {
        cols: 2,
        items: [
          { src: inlineImage("asset_gallery_a"), alt: "Loaves on the counter", assetId: "asset_gallery_a" },
          { src: inlineImage("asset_gallery_b"), alt: "The crumb up close", assetId: "asset_gallery_b" },
        ],
        // the owner's zoom setting, already resolved: the gallery's own setting, else the site's
        lightbox: true,
      },
    },
    { type: "embed", config: { url: "https://media.kanorio.com/example/tour.mp4", embedType: "video", assetId: "asset_video" } },
    { type: "embed", config: { url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ", embedType: "youtube", embedUrl: "https://www.youtube.com/embed/aqz-KE-bpKQ" } },
    { type: "audio", config: { src: "https://media.kanorio.com/example/kitchen.mp3", title: "Kitchen sounds", assetId: "asset_audio" } },
    // `downloadUrl` is null when the site does not allow downloads
    {
      type: "pdf",
      config: { src: "https://media.kanorio.com/example/recipe.pdf", title: "Recipe card", pageCount: 2, assetId: "asset_pdf", display: "card", downloadUrl: download("asset_pdf", "Recipe card") },
    },
    // an attachment always has its `downloadUrl`
    {
      type: "file",
      config: {
        assetId: "asset_file",
        name: "Shopping list.xlsx",
        size: 24576,
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        url: "https://media.kanorio.com/example/shopping-list.xlsx",
        downloadUrl: download("asset_file", "Shopping list.xlsx"),
      },
    },
  ],
  contentHtml: [
    "<p>Hello from <strong>Third post</strong>.</p>",
    `<div class="kanorio-gallery" data-cols="2" data-kanorio-lightbox="true">${galleryImage("asset_gallery_a", "Loaves on the counter")}${galleryImage("asset_gallery_b", "The crumb up close")}</div>`,
    `<figure class="kanorio-embed" data-embed-type="video" data-kanorio-asset="asset_video"><video class="kanorio-video" controls preload="metadata" src="https://media.kanorio.com/example/tour.mp4" poster="${MEDIA_ASSETS.asset_video.poster}" crossorigin="anonymous"><track kind="captions" src="https://media.kanorio.com/example/tour.en.vtt" srclang="en" label="en" /></video></figure>`,
    `<figure class="kanorio-embed" data-embed-type="youtube"><iframe src="https://www.youtube.com/embed/aqz-KE-bpKQ" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></figure>`,
    `<figure class="kanorio-audio" data-kanorio-asset="asset_audio"><audio class="kanorio-audio" controls src="https://media.kanorio.com/example/kitchen.mp3" data-kanorio-asset="asset_audio"></audio><figcaption>Kitchen sounds</figcaption></figure>`,
    `<p class="kanorio-pdf" data-kanorio-asset="asset_pdf"><a href="${download("asset_pdf", "Recipe card")}" download>Recipe card</a></p>`,
    `<p class="kanorio-file" data-kanorio-asset="asset_file"><a href="${download("asset_file", "Shopping list.xlsx")}" download>Shopping list.xlsx</a></p>`,
  ].join("\n"),
};

// Like the real API, `share_image` is resolved on the server: the share image the author chose (cropped to 1200x630),
// else the cover, else the title card Kanorio generated. `source` says which one it is
function shareImage(post) {
  const chosen = post.seo.ogImage ?? post.cover_image;
  if (chosen) {
    const source = post.seo.ogImage ? "chosen" : "cover";
    return { url: imageUrl(chosen, "w=1200,h=630,fit=crop,q=85"), alt: ASSETS[chosen].alt, source, width: 1200, height: 630 };
  }
  return post.seo.autoOgImage ? { url: post.seo.autoOgImage, alt: null, source: "title_card", width: 1200, height: 630 } : null;
}

function toItem(source, { full }, lang = null) {
  const { slug: translatedSlug, ...translated } = (lang && translations[lang]?.posts[source.slug]) || {};
  const post = { ...source, ...translated, slug: translatedSlug ?? source.slug };
  const slugs = { [PRIMARY]: source.slug, ...(lang && (translatedSlug || Object.keys(translated).length) ? { [lang]: post.slug } : {}) };
  const body =
    post.body === "media"
      ? MEDIA_BODY
      : {
          content: `Hello from **${post.title}**.`,
          segments: [{ type: "markdown", value: `Hello from **${post.title}**.` }],
          contentHtml: `<p>Hello from <strong>${post.title}</strong>.</p>`,
        };
  return {
    id: post.id,
    slug: post.slug,
    path: `${lang ? `/${lang}` : ""}/blog/${post.slug}`,
    ...languageFields("/blog", slugs, lang, translated, ["title", "excerpt", "content"]),
    publishedAt: post.publishedAt,
    updatedAt: post.publishedAt,
    // alt text written where the item uses an image, by field and asset id; these posts use each image's own alt text
    imageAlt: {},
    fieldData: {
      title: post.title,
      excerpt: post.excerpt,
      // lists ask for these with `fields=title,excerpt,cover_image,share_image`
      cover_image: post.cover_image,
      share_image: shareImage(post),
      // like the real API, the SEO title is the post's own title unless the author wrote another one
      seo: seo({ title: post.title, description: post.excerpt, ...post.seo }),
      ...(full
        ? {
            content: body.content,
            authors: [],
            categories: [],
            tags: [],
            reading_time_min: 1,
            show_toc: false,
            primary_author: null,
            primary_category: null,
          }
        : {}),
    },
    ...(full
      ? {
          expanded: { authors: [], categories: [] },
          segments: body.segments,
          toc: [],
          contentHtml: body.contentHtml,
        }
      : {}),
  };
}

// Languages: the site is in English with a Spanish version under /es. A read with ?locale=es gets the Spanish text where a
// translation exists and the English text where it does not, and says which in resolvedLocale, availableLocales and, per field,
// fieldLocales. Machine translation never fills json fields, so a project's `sections` stay English
const PRIMARY = site.primaryLocale;
const LIVE_LOCALES = site.locales.map((route) => route.locale);
const translations = {
  es: {
    posts: { "first-post": { title: "Primera entrada", slug: "primera-entrada" } },
    projects: { "riverside-cafe": { name: "Identidad del Café Riverside" } },
    home: { headline: "Diseño para pequeños negocios" },
  },
};
/** The response's locale tags, the way the edge adds them: `<tag>@<locale>` for content tags and `locale:<code>` */
const localized = (tags, lang) => (lang ? [...tags, ...tags.filter((tag) => !tag.startsWith("site:")).map((tag) => `${tag}@${lang}`), `locale:${lang}`] : tags);
/** What a translated item carries about its languages; `slugs` has the slug in each language that has one */
function languageFields(base, slugs, lang, translatedFields, allFields) {
  const served = lang && Object.keys(translatedFields).length > 0 ? lang : PRIMARY;
  return {
    resolvedLocale: served,
    availableLocales: Object.keys(slugs),
    localeSlugs: slugs,
    localePaths: Object.fromEntries(Object.entries(slugs).map(([code, slug]) => [code, `${base}/${slug}`])),
    fieldLocales: Object.fromEntries(allFields.map((field) => [field, lang && field in translatedFields ? lang : PRIMARY])),
  };
}

// Site search, by the real API's rules for q: normalized (NFKC, lower case, single spaces); at least one term of 3 letters or
// digits, or of 2 Chinese, Japanese, Korean or Thai characters; at most 100 characters; limit from 1 to 20
const CJK_OR_THAI = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;
const searchError = (code, message) => reply(400, { error: { code, message } });
function search(url) {
  const raw = url.searchParams.get("q");
  const q = (raw ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  if (!q) return searchError("QUERY_REQUIRED", "Pass the search terms as q.");
  if ([...q].length > 100) return searchError("QUERY_TOO_LONG", "q is limited to 100 characters.");
  let tokens = [...new Set(q.split(" "))];
  if (tokens.some((token) => [...token].length >= 2)) tokens = tokens.filter((token) => [...token].length >= 2);
  if (!tokens.some((token) => [...token].length >= (CJK_OR_THAI.test(token) ? 2 : 3))) {
    return searchError("QUERY_TOO_SHORT", "At least one term in q needs 2 CJK or Thai characters, or 3 letters or digits.");
  }
  const limit = Number(url.searchParams.get("limit") ?? 10);
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) return searchError("INVALID_LIMIT", "limit must be an integer from 1 to 20.");
  const documents = [
    ...[...posts.values()].filter((post) => post.publishedAt).map((post) => ({ collectionKey: "blog", id: post.id, slug: post.slug, title: post.title, text: post.excerpt ?? "" })),
    ...[...projects.values()].map((project) => ({
      collectionKey: "projects",
      id: project.id,
      slug: project.slug,
      title: project.name,
      text: [project.summary, ...project.sections.map((section) => section.text ?? "")].join(" "),
    })),
  ];
  const data = documents
    .filter((doc) => tokens.some((token) => `${doc.title} ${doc.text}`.toLowerCase().includes(token)))
    .map((doc) => {
      const at = Math.max(0, doc.text.toLowerCase().indexOf(tokens[0]) - 20);
      return {
        kind: "COLLECTION_ITEM",
        collectionKey: doc.collectionKey,
        refId: doc.id,
        slug: doc.slug,
        title: doc.title,
        url: `/${doc.collectionKey}/${doc.slug}`,
        excerpt: doc.text.slice(0, 160),
        snippet: (at > 0 ? "…" : "") + doc.text.slice(at, at + 120),
        imageUrl: null,
        soldOut: false,
        score: 1,
      };
    });
  return reply(200, { data: data.slice(0, limit), hasMore: data.length > limit, nextCursor: null, q, tokens: [...tokens].sort(), ...(url.searchParams.get("total") === "true" ? { total: data.length } : {}) }, [`site:${SITE_ID}`, "search"]);
}

const hits = {};
const reply = (status, body, tags = null) => ({ status, body, tags });

// A list page the way the real API returns it: `limit` items (20 unless asked), `fields` narrows fieldData to the fields asked for
function listPage(items, url) {
  const limit = Number(url.searchParams.get("limit") ?? 20);
  const fields = url.searchParams.get("fields")?.split(",");
  const data = items.slice(0, limit).map((item) =>
    fields ? { ...item, fieldData: Object.fromEntries(Object.entries(item.fieldData).filter(([key]) => fields.includes(key))) } : item
  );
  return { data, hasMore: items.length > limit, nextCursor: items.length > limit ? `cursor_${limit}` : null };
}
const notFound = (code, tags = null) => reply(404, { error: { code, message: "Not found." } }, tags);

/**
 * One request, answered like the real API: the status, the JSON body and the X-Kanorio-Cache-Tags (null for none).
 * Exported so a test can call it without starting a server.
 */
export function answer(method, requestUrl, body = null, headers = {}) {
  const url = new URL(requestUrl, "http://mock");
  const path = url.pathname;
  // Drafts never come from a cache: a preview request carries its token, checked on every read
  const previewToken = url.searchParams.get("preview") === "1" ? headers["x-kanorio-preview"] : undefined;
  if (previewToken !== undefined && previewToken !== PREVIEW_TOKEN) return reply(401, { error: { code: "UNAUTHORIZED", message: "Invalid or expired preview token." } });
  const previewing = previewToken === PREVIEW_TOKEN;
  // ?locale= takes a code or a URL prefix; a language the site has not put live is a 400 UNSUPPORTED_LOCALE
  const asked = url.searchParams.get("locale");
  const askedCode = asked && (site.locales.find((route) => route.locale === asked || route.pathPrefix === asked)?.locale ?? null);
  if (asked && path.startsWith("/api/v1/") && !askedCode) return reply(400, { error: { code: "UNSUPPORTED_LOCALE", message: `The site has no live locale ${asked}.`, details: { locales: LIVE_LOCALES } } });
  const lang = askedCode && askedCode !== PRIMARY ? askedCode : null;

  if (path === "/__mock/hits") return reply(200, hits);
  if (path === "/__mock/submissions") return reply(200, submissions);
  if (path === "/__mock/pageviews") return reply(200, pageviews);
  if (path === "/__mock/bot-hits") return reply(200, botHits);
  const control = path.match(/^\/__mock\/posts\/([^/]+)(\/publish)?$/);
  if (control && method === "POST") {
    const post = posts.get(control[1]);
    if (!post) return notFound("ITEM_NOT_FOUND");
    const locale = url.searchParams.get("locale");
    if (control[2]) post.publishedAt ??= PUBLISHED_ON_REQUEST;
    else if (locale && translations[locale]) translations[locale].posts[post.slug] = { ...translations[locale].posts[post.slug], title: url.searchParams.get("title") };
    else post.title = url.searchParams.get("title") ?? post.title;
    return reply(200, { ok: true });
  }

  const projectControl = path.match(/^\/__mock\/projects\/([^/]+)$/);
  if (projectControl && method === "POST") {
    const project = projects.get(projectControl[1]);
    if (!project) return notFound("ITEM_NOT_FOUND");
    project.name = url.searchParams.get("name") ?? project.name;
    return reply(200, { ok: true });
  }
  if (path === "/__mock/home" && method === "POST") {
    home.headline = url.searchParams.get("headline") ?? home.headline;
    return reply(200, { ok: true });
  }

  // The ALTCHA challenge `<KanorioForm>` asks for on the site's host (outside /api/v1); SDK clients use GET /forms/{id}/challenge
  if (path === "/api/form-protection/altcha" && method === "GET") return reply(200, altchaChallenge());

  if (!path.startsWith("/api/v1/")) return notFound("NOT_FOUND");
  hits[path] = (hits[path] ?? 0) + 1;
  const api = path.slice("/api/v1".length);

  if (api === "/site") return reply(200, site, [`site:${SITE_ID}`, "ai-crawler-rules"]);
  if (api === "/search") return search(url);
  if (api === "/redirects") return reply(200, { data: REDIRECTS, hasMore: false, nextCursor: null }, [`site:${SITE_ID}`, "redirects"]);
  // SEO files the site serves for the front end's domain (next.config.ts rewrites /sitemap.xml, /robots.txt and /llms.txt here)
  if (api === "/seo/sitemap.xml") {
    const urls = [
      "/",
      "/projects",
      ...[...projects.values()].map((project) => `/projects/${project.slug}`),
      ...[...posts.values()].filter((post) => post.publishedAt).map((post) => `/blog/${post.slug}`),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>https://www.example.com${u}</loc></url>`).join("\n")}\n</urlset>\n`;
    return { status: 200, body: xml, tags: [`site:${SITE_ID}`, "seo"], contentType: "application/xml; charset=utf-8" };
  }
  if (api === "/seo/robots.txt") {
    return { status: 200, body: "User-agent: *\nAllow: /\n\nSitemap: https://www.example.com/sitemap.xml\n", tags: [`site:${SITE_ID}`, "seo", "ai-crawler-rules"], contentType: "text/plain; charset=utf-8" };
  }
  if (api === "/analytics/pageview" && method === "POST") {
    pageviews.push(body);
    return reply(200, {});
  }
  if (api === "/analytics/bot-hit" && method === "POST") {
    botHits.push({ ...body, serverKey: Object.values(headers).some((value) => String(value).includes("knr_sk_")) });
    return reply(200, {});
  }
  if (api === "/collections") return reply(200, { data: collections, hasMore: false, nextCursor: null }, [`site:${SITE_ID}`, "collections"]);

  const formPath = api.match(/^\/forms\/([^/]+)(\/challenge|\/submit)?$/);
  if (formPath) {
    const form = forms[decodeURIComponent(formPath[1])];
    if (!form) return notFound("FORM_NOT_FOUND", [`site:${SITE_ID}`, `form:${formPath[1]}`]);
    if (!formPath[2] && method === "GET") return reply(200, { form }, [`site:${SITE_ID}`, `form:${form.id}`]);
    if (formPath[2] === "/challenge" && method === "GET") return reply(200, { provider: "kanorio", entry: "forms", altcha: altchaChallenge() });
    if (formPath[2] === "/submit" && method === "POST") {
      // Like the real API: a submission without a solved bot check is refused, and the answers are checked against the questions
      if (!altchaSolved(body?._tk)) return reply(400, { error: { code: "VERIFICATION_EXPIRED", message: "The bot check is missing or was not solved." } });
      const answers = body?.answers ?? {};
      const missing = form.fields.filter((field) => field.required && !String(answers[field.id] ?? "").trim()).map((field) => field.id);
      if (missing.length > 0) return reply(400, { error: { code: "INVALID_ANSWERS", message: "Some required questions have no answer.", details: { fields: missing } } });
      const submissionId = `sub_${String(submissions.length + 1).padStart(4, "0")}`;
      submissions.push({ submissionId, formId: form.id, answers, attribution: body?.attribution ?? null });
      return reply(200, { submissionId });
    }
  }
  if (api === "/collections/blog/items") {
    const items = [...posts.values()]
      .filter((post) => post.publishedAt || previewing)
      .sort((a, b) => (b.publishedAt ?? "9999").localeCompare(a.publishedAt ?? "9999"))
      .map((post) => toItem(post, { full: false }, lang));
    return reply(200, { ...listPage(items, url), assets: ASSETS }, localized([`site:${SITE_ID}`, "collection:blog"], lang));
  }
  const single = api.match(/^\/collections\/blog\/items\/([^/]+)$/);
  if (single) {
    // A post is found by its slug in any language; the response carries the slug of the language asked for
    const wanted = decodeURIComponent(single[1]);
    const post = posts.get(wanted) ?? [...posts.values()].find((candidate) => Object.values(translations).some((byLang) => byLang.posts[candidate.slug]?.slug === wanted));
    // A 404 cannot name the item, so like the real API it carries the collection's tags. The event sent when the item is
    // published carries `collection:blog`, which refreshes a "not found" a front end cached for it
    if (!post || (!post.publishedAt && !previewing)) return notFound("ITEM_NOT_FOUND", [`site:${SITE_ID}`, "collection:blog", "collection:blog:items"]);
    // a single item carries its own id; it does not carry the list tag
    const assets = post.body === "media" ? { ...ASSETS, ...MEDIA_ASSETS } : ASSETS;
    return reply(200, { item: toItem(post, { full: true }, lang), assets }, localized([`site:${SITE_ID}`, "collection:blog:items", `item:${post.id}`], lang));
  }
  if (api === "/collections/projects/items") {
    const page = listPage(
      [...projects.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map((project) => toProject(project, { full: false }, lang)),
      url
    );
    // `assets` lists the media the returned fields use
    const covers = page.data.map((item) => item.fieldData.cover).filter(Boolean);
    return reply(200, { ...page, assets: Object.fromEntries(covers.map((id) => [id, PROJECT_ASSETS[id]])) }, localized([`site:${SITE_ID}`, "collection:projects"], lang));
  }
  const project = api.match(/^\/collections\/projects\/items\/([^/]+)$/);
  if (project) {
    const found = projects.get(decodeURIComponent(project[1]));
    if (!found) return notFound("ITEM_NOT_FOUND", [`site:${SITE_ID}`, "collection:projects", "collection:projects:items"]);
    return reply(200, { item: toProject(found, { full: true }, lang), assets: projectAssets(found) }, localized([`site:${SITE_ID}`, "collection:projects:items", `item:${found.id}`], lang));
  }
  if (api === "/collections/home/item") {
    const item = {
      id: home.id,
      slug: home.slug,
      publishedAt: home.publishedAt,
      updatedAt: home.publishedAt,
      imageAlt: {},
      fieldData: { headline: (lang && translations[lang]?.home.headline) || home.headline, intro: home.intro, hero: home.hero },
      resolvedLocale: lang && translations[lang]?.home.headline ? lang : PRIMARY,
    };
    return reply(200, { item, assets: { [home.hero]: ASSETS[home.hero] } }, localized([`site:${SITE_ID}`, "collection:home:items", `item:${home.id}`], lang));
  }
  return notFound("NOT_FOUND");
}

// Like a site that lists the front end under allowed origins: browsers on another origin may read and post
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, x-kanorio-preview",
};

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS);
    res.end();
    return;
  }
  let parsed = null;
  if (req.method === "POST") {
    // Page views arrive as text/plain (navigator.sendBeacon, no CORS preflight); the body is JSON either way
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    try {
      parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "null");
    } catch {
      parsed = null;
    }
  }
  const { status, body, tags, contentType } = answer(req.method, req.url, parsed, req.headers);
  res.writeHead(status, {
    "content-type": contentType ?? "application/json",
    ...CORS,
    ...(tags ? { "x-kanorio-cache-tags": tags.join(" ") } : {}),
  });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
});

// Listen only when run as a script (`node mock/delivery.mjs`), not when a test imports `answer`
function runAsScript() {
  try {
    return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (runAsScript()) {
  const port = Number(process.argv[2] ?? 4010);
  server.listen(port, "127.0.0.1", () => console.log(`mock Delivery API on http://127.0.0.1:${server.address().port}`));
}
