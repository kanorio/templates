# Website template: Next.js

A brand and content website on the Next.js App Router, with [Kanorio](https://kanorio.com) as the backend. The site owner edits everything in the Kanorio dashboard; this front end reads it through the Content Delivery API and refreshes the pages that changed when they publish.

Every file under `app/`, `lib/`, `components/` (except `article-body.tsx` and `zoom.tsx`), `next.config.ts` and `proxy.ts` is the code from the [Next.js guide](https://kanorio.com/en/developers/guides/nextjs), unchanged. Kanorio builds it and runs the checks in `mock/scenario.mjs` against every release of `@kanorio/sdk`, `@kanorio/elements` and `@kanorio/cli`.

## What is inside

| On the site | Files | Guide |
|---|---|---|
| Home page from a single-item collection (`home`) | `app/page.tsx` | [Your own collections](https://kanorio.com/en/developers/guides/nextjs#5-your-own-collections-and-the-home-page) |
| Projects: a collection of your own, a page per item, a body of text and image blocks | `app/projects/`, `lib/sections.ts` | same |
| Blog with covers, share images and media in the post body | `app/blog/`, `components/kanorio-image.tsx`, `components/article-body.tsx` | [Render posts](https://kanorio.com/en/developers/guides/nextjs#4-render-posts) |
| Contact form with the site's bot check | `app/contact/`, `components/contact-form.tsx` | [A contact form](https://kanorio.com/en/developers/guides/nextjs#6-a-contact-form) |
| Site search | `app/search/`, `lib/search.ts` | [Site search](https://kanorio.com/en/developers/guides/nextjs#7-site-search) |
| Pages refresh when the owner publishes | `lib/kanorio.ts`, `app/api/revalidate/route.ts` | [Revalidate on publish](https://kanorio.com/en/developers/guides/nextjs#8-revalidate-on-publish) |
| Draft preview from the dashboard's View site | `app/api/draft/`, `components/preview-banner.tsx`, `proxy.ts` | [Draft mode](https://kanorio.com/en/developers/guides/nextjs#9-draft-mode-from-the-dashboard) |
| Page views for the dashboard's Analytics | `components/analytics.tsx` | [Render posts](https://kanorio.com/en/developers/guides/nextjs#4-render-posts) |
| Sitemap, robots.txt, llms.txt, the owner's redirects, AI crawler rules and reports | `next.config.ts`, `proxy.ts` | [SEO files, redirects and crawler rules](https://kanorio.com/en/developers/guides/nextjs#10-seo-files-redirects-and-crawler-rules) |

Two variants change a few files each (copy them over the ones with the same paths):

- [`variants/cache-components`](./variants/cache-components): Next.js Cache Components, where each record is cached and refreshed on its own. Guide: [Next.js with Cache Components](https://kanorio.com/en/developers/guides/nextjs-cache-components).
- [`variants/i18n`](./variants/i18n): the site in several languages, the primary one at the root and the others under a prefix such as `/es`. Delete `app/layout.tsx`, `app/page.tsx` and the `app/blog`, `app/projects`, `app/contact` and `app/search` folders first. Guide: [Next.js in several languages](https://kanorio.com/en/developers/guides/nextjs-i18n).

Not in this template yet: customer accounts, online courses and a store. See [Courses and members](https://kanorio.com/en/developers/guides/courses-and-members) and [Catalog](https://kanorio.com/en/developers/products/catalog).

## Run it without a Kanorio site

`mock/delivery.mjs` answers like one site's Content Delivery API, with sample posts, projects, a home page, a contact form, search and a Spanish translation.

```bash
npm install
npm run mock                     # http://127.0.0.1:4010
NEXT_PUBLIC_KANORIO_SITE_URL=http://127.0.0.1:4010 NEXT_PUBLIC_KANORIO_CONTACT_FORM_ID=cformexamplecontact000001 npm run dev
```

## Run it against your own site

Building your own front end on Kanorio is in beta and starts with an invitation: apply on [kanorio.com/headless](https://kanorio.com/headless). Once you have a site:

```bash
npm install
cp .env.example .env.local       # fill in the values below
npm run types -- https://s-xxxxxxxxxxxx.kanorio.com   # your system URL; writes types/kanorio.d.ts
npm run dev
```

| Variable | Where to find it | Needed for | Visible in the browser |
|---|---|---|---|
| `NEXT_PUBLIC_KANORIO_SITE_URL` | The permanent system URL on the site's **Frontend** page | Everything | Yes |
| `NEXT_PUBLIC_KANORIO_CONTACT_FORM_ID` | The form's id under **Marketing › Forms** | `/contact` | Yes (a form id is not a secret) |
| `KANORIO_WEBHOOK_SECRET` | Shown once when you add a webhook endpoint under **Site settings › Developer › Webhooks** | Pages refreshing on publish | No |
| `KANORIO_SERVER_KEY` | Create a **Website server** key under **Site settings › Developer** | Reporting AI crawler visits | No |

Keep the server-only values out of `NEXT_PUBLIC_*` variables and out of git.

The pages read two collections your site may not have yet. Create them in the dashboard, or ask your AI tool to create them with the Kanorio MCP server. Until they exist, those parts of the pages stay empty.

| Collection | Fields | Settings |
|---|---|---|
| `projects` | `name` (text, required, the title), `summary` (text), `cover` (image), `sections` (json) | Path template `/projects/{slug}`, so each project has a page, a sitemap entry and a Preview link in the dashboard. Search on, with `summary` as a searched field |
| `home` | `headline` (text, required, the title), `intro` (text), `hero` (image) | Single item |

The exact field definitions, including the schema of `sections`, are in [`mock/collections.json`](./mock/collections.json). The path template and search settings are not in that file: set them when you create `projects` (`pathTemplate` and `search` in `collections.create`).

## Connect the site after you deploy

1. On the site's **Frontend** page, enter your front end's address. Canonical URLs and share links use it (the pages read it from Kanorio, with the site's name and language), and the dashboard's **View site** opens your pages in draft mode.
2. Add the same address under allowed origins on that page. The contact form and page views are sent from the browser and need it.
3. Add a webhook endpoint for `https://<your domain>/api/revalidate` and subscribe it to the collection events (and, with `variants/i18n`, the localization events). Put its secret in `KANORIO_WEBHOOK_SECRET`.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkanorio%2Ftemplates%2Ftree%2Fmain%2Fwebsite%2Fnextjs&env=NEXT_PUBLIC_KANORIO_SITE_URL,NEXT_PUBLIC_KANORIO_CONTACT_FORM_ID,KANORIO_WEBHOOK_SECRET,KANORIO_SERVER_KEY&envDescription=Values%20from%20your%20Kanorio%20site&envLink=https%3A%2F%2Fgithub.com%2Fkanorio%2Ftemplates%2Ftree%2Fmain%2Fwebsite%2Fnextjs%23run-it-against-your-own-site)

For other hosts, see [Deploy your front end](https://kanorio.com/en/developers/guides/deploy).

## Check it

`node mock/scenario.mjs` builds the app, serves it against the mock and checks what the guide promises: pages, metadata, cached reads, refreshes after a signed webhook, draft preview, redirects and SEO files. With [Playwright](https://playwright.dev) installed (`npm i -D playwright && npx playwright install chromium`) it also fills in and sends the contact form, follows page views and opens the zoom view in a browser. Add `--i18n` after copying `variants/i18n`, or `--per-record` after copying `variants/cache-components`.

## Working with an AI tool

`AGENTS.md` tells Claude Code, Cursor and other tools how this project reads Kanorio, and `CLAUDE.md` points to it.
