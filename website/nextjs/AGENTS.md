# Notes for AI coding agents

This is a Next.js App Router website for a Kanorio site. Kanorio is the backend: the site owner edits content in the Kanorio dashboard, and this app reads it through the Content Delivery API.

## Working on this project

- Read content through `lib/kanorio.ts`: cached reads tagged with Kanorio's cache tags, drafts in draft mode, and a signed webhook (`app/api/revalidate/route.ts`) that refreshes what changed. Do not call the API with hand-built URLs elsewhere.
- Where things are: home page `app/page.tsx` (the `home` single-item collection), projects `app/projects/` (the `projects` collection, body blocks checked in `lib/sections.ts`), blog `app/blog/`, contact form `components/contact-form.tsx`, search `lib/search.ts`, draft preview `app/api/draft/` and `proxy.ts`, page views `components/analytics.tsx`.
- Kanorio Elements (`@kanorio/elements`) are client components: import them in a file that starts with `"use client"`, never directly in a Server Component such as `app/layout.tsx`.
- The site's name, language and public address come from Kanorio (`GET /api/v1/site`, read in `app/layout.tsx`): do not hard-code a domain or a site name.
- Settings live in `.env.local` (copy `.env.example`). Never commit them, and never put a Kanorio API token (`knr_pat_...`), the server key or the webhook secret in browser code or `NEXT_PUBLIC_*` variables.
- After the site's content model changes, run `npm run types -- <the site's system URL>` to regenerate `types/kanorio.d.ts`.
- Without a site, `npm run mock` serves a small Content Delivery API, and `node mock/scenario.mjs` builds the app and checks it against the mock (see README.md). Run it after you change how the app reads Kanorio.
- With the Kanorio MCP server connected (`https://app.kanorio.com/api/mcp`), call `sites_context` first: it returns the site's Delivery endpoints and what content exists. The `projects` and `home` collections this template reads are defined in `mock/collections.json`; create `projects` with `pathTemplate: "/projects/{slug}"` and `search: { fields: ["summary"] }`, and `home` with `singleton: true` (these settings are not in that file). Ask the user before you create collections or content on their site.

## Changing the look

To give the site a finished design, use one of Kanorio's free website styles (design systems with a live sample site): with the Kanorio MCP server connected, call `skills_search`, show the user two or three options with their preview links, then call `skills_get` for the one they pick and follow its SKILL.md; without MCP, browse https://kanorio.com/skills. Apply the style to the existing pages and components, and keep `lib/kanorio.ts` and the routes as they are so content keeps coming from Kanorio.

## Where to read more

- How an AI tool works with Kanorio, step by step: https://kanorio.com/headless/skill.md
- The Next.js guide this project comes from: https://kanorio.com/en/developers/guides/nextjs.md
- Several languages: https://kanorio.com/en/developers/guides/nextjs-i18n.md
- Developer docs (add `.md` to any page for Markdown): https://kanorio.com/en/developers

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
