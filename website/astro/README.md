# Website template: Astro

A brand and content website on Astro with server rendering, with [Kanorio](https://kanorio.com) as the backend. The site owner edits everything in the Kanorio dashboard; every page reads the Content Delivery API when it is requested, and Kanorio caches those responses at its edge for each published version, so a publish shows on the next request with no rebuild and no webhook.

Every file under `src/` (except `src/types/kanorio.d.ts`, which `npm run types` writes) and `astro.config.mjs` is the code from the [Astro guide](https://kanorio.com/en/developers/guides/astro), unchanged. Kanorio builds it and runs the checks in `mock/scenario.mjs` against every release of `@kanorio/sdk` and `@kanorio/cli`.

The Astro version this template uses needs Node.js 22.23.4 or later.

## What is inside

| On the site | Files | Guide |
|---|---|---|
| Home page from a single-item collection (`home`) | `src/pages/index.astro` | [Home page and projects](https://kanorio.com/en/developers/guides/astro#5-home-page-and-projects) |
| Projects: a collection of your own, a page per item, a body of text and image blocks | `src/pages/projects/`, `src/lib/sections.ts` | same |
| Blog with covers, share images, media in the post body and a zoom view | `src/pages/blog/`, `src/components/KanorioImage.astro`, `src/components/ZoomableHtml.astro` | [Blog posts](https://kanorio.com/en/developers/guides/astro#6-blog-posts) |
| Contact form with the site's bot check | `src/pages/contact.astro` | [A contact form](https://kanorio.com/en/developers/guides/astro#7-a-contact-form) |
| Site search | `src/pages/search.astro`, `src/lib/search.ts` | [Site search](https://kanorio.com/en/developers/guides/astro#8-site-search) |
| Draft preview from the dashboard's View site, redirects, AI crawler rules and reports | `src/middleware.ts`, `src/pages/api/draft.ts`, `src/pages/api/draft/exit.ts` | [Draft preview, redirects and crawler rules](https://kanorio.com/en/developers/guides/astro#9-draft-preview-redirects-and-crawler-rules) |
| Page views for the dashboard's Analytics, and `<head>` from each item's SEO fields | `src/layouts/Base.astro` | [The layout and images](https://kanorio.com/en/developers/guides/astro#4-the-layout-and-images) |
| Sitemap, robots.txt and llms.txt | `src/pages/robots.txt.ts`, `src/pages/sitemap.xml.ts`, `src/pages/llms.txt.ts` | [SEO files](https://kanorio.com/en/developers/guides/astro#10-seo-files) |

[`variants/i18n`](./variants/i18n) is the site in several languages: the primary one at the root and the others under a prefix such as `/es`, with every page under `src/pages/[...lang]`. Delete `src/pages/index.astro`, `src/pages/contact.astro`, `src/pages/search.astro` and the `src/pages/blog` and `src/pages/projects` folders, then copy its files in. Guide: [Astro in several languages](https://kanorio.com/en/developers/guides/astro-i18n).

Not in this template yet: customer accounts, online courses and a store. See [Courses and members](https://kanorio.com/en/developers/guides/courses-and-members) and [Catalog](https://kanorio.com/en/developers/products/catalog).

## Run it without a Kanorio site

`mock/delivery.mjs` answers like one site's Content Delivery API, with sample posts, projects, a home page, a contact form and search.

```bash
npm install
npm run mock                     # http://127.0.0.1:4010
PUBLIC_KANORIO_SITE_URL=http://127.0.0.1:4010 PUBLIC_KANORIO_CONTACT_FORM_ID=cformexamplecontact000001 npm run dev
```

## Run it against your own site

Building your own front end on Kanorio is in beta and starts with an invitation: apply on [kanorio.com/headless](https://kanorio.com/headless). Once you have a site:

```bash
npm install
cp .env.example .env             # fill in the values below
npm run types -- https://s-xxxxxxxxxxxx.kanorio.com   # your system URL; writes src/types/kanorio.d.ts
npm run dev
```

| Variable | Where to find it | Needed for | Visible in the browser |
|---|---|---|---|
| `PUBLIC_KANORIO_SITE_URL` | The permanent system URL on the site's **Frontend** page | Everything | Yes |
| `PUBLIC_KANORIO_CONTACT_FORM_ID` | The form's id under **Marketing › Forms** | `/contact` | Yes (a form id is not a secret) |
| `KANORIO_SERVER_KEY` | Create a **Website server** key under **Site settings › Developer** | Reporting AI crawler visits | No |

Keep the server key out of `PUBLIC_` variables and out of git.

The pages read two collections your site may not have yet. Create them in the dashboard, or ask your AI tool to create them with the Kanorio MCP server. Until they exist, those parts of the pages stay empty.

| Collection | Fields | Settings |
|---|---|---|
| `projects` | `name` (text, required, the title), `summary` (text), `cover` (image), `sections` (json) | Path template `/projects/{slug}`, so each project has a page, a sitemap entry and a Preview link in the dashboard. Search on, with `summary` as a searched field |
| `home` | `headline` (text, required, the title), `intro` (text), `hero` (image) | Single item |

The exact field definitions, including the schema of `sections`, are in [`mock/collections.json`](./mock/collections.json). The path template and search settings are not in that file: set them when you create `projects` (`pathTemplate` and `search` in `collections.create`).

## Connect the site after you deploy

1. On the site's **Frontend** page, enter your front end's address. Canonical URLs and share links use it (the pages read it from Kanorio, with the site's name and language), and the dashboard's **View site** opens your pages in draft mode.
2. Add the same address under allowed origins on that page. The contact form and page views are sent from the browser and need it.

`npm run build` and `npm start` run it on Node.js with `@astrojs/node`. `npm start` reads `.env` when the file exists; on a host, set the variables in its settings instead. For Vercel, Netlify or Cloudflare, swap the adapter in `astro.config.mjs`; see [Deploy your front end](https://kanorio.com/en/developers/guides/deploy).

## Check it

`node mock/scenario.mjs` builds the site, serves it against the mock and checks what the guide promises: pages, metadata, current content on every request, draft preview, redirects, SEO files and crawler reports. With [Playwright](https://playwright.dev) installed (`npm i -D playwright && npx playwright install chromium`) it also fills in and sends the contact form, follows page views and opens the zoom view in a browser. Add `--i18n` after copying `variants/i18n`.

## Working with an AI tool

`AGENTS.md` tells Claude Code, Cursor and other tools how this project reads Kanorio, and `CLAUDE.md` points to it.
