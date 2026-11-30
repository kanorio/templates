# Notes for AI coding agents

This is an Astro website, rendered on the server, for a Kanorio site. Kanorio is the backend: the site owner edits content in the Kanorio dashboard, and this site reads it through the Content Delivery API on every request.

## Working on this project

- Read content through `src/lib/kanorio.ts` (pass `Astro.cookies`, so draft mode works). Do not call the API with hand-built URLs elsewhere. There is no cache to clear: Kanorio's edge serves new content as soon as the owner publishes.
- Where things are: home page `src/pages/index.astro` (the `home` single-item collection), projects `src/pages/projects/` (the `projects` collection, body blocks checked in `src/lib/sections.ts`), blog `src/pages/blog/`, contact form `src/pages/contact.astro`, search `src/lib/search.ts`, draft preview `src/middleware.ts` and `src/pages/api/draft*`, `<head>` and page views `src/layouts/Base.astro`.
- Kanorio Elements (`<kanorio-form>`, `<kanorio-analytics>`) load from Kanorio's CDN in `src/layouts/Base.astro`. Keep that script: bundling the npm package with Vite leaves out the worker the form's bot check needs.
- The site's name, language and public address come from Kanorio (`GET /api/v1/site`, read in `src/layouts/Base.astro` and `src/lib/site.ts`): do not hard-code a domain or a site name.
- Settings live in `.env` (copy `.env.example`). Never commit it, and never put a Kanorio API token (`knr_pat_...`) or the server key in a `PUBLIC_` variable or browser code.
- After the site's content model changes, run `npm run types -- <the site's system URL>` to regenerate `src/types/kanorio.d.ts`.
- Without a site, `npm run mock` serves a small Content Delivery API, and `node mock/scenario.mjs` builds the site and checks it against the mock (see README.md). Run it after you change how the site reads Kanorio.
- With the Kanorio MCP server connected (`https://app.kanorio.com/api/mcp`), call `sites_context` first: it returns the site's Delivery endpoints and what content exists. The `projects` and `home` collections this template reads are defined in `mock/collections.json`; create `projects` with `pathTemplate: "/projects/{slug}"` and `search: { fields: ["summary"] }`, and `home` with `singleton: true` (these settings are not in that file). Ask the user before you create collections or content on their site.

## Changing the look

To give the site a finished design, use one of Kanorio's free website styles (design systems with a live sample site): with the Kanorio MCP server connected, call `skills_search`, show the user two or three options with their preview links, then call `skills_get` for the one they pick and follow its SKILL.md; without MCP, browse https://kanorio.com/skills. Apply the style to the existing pages and components, and keep `src/lib/kanorio.ts` and the routes as they are so content keeps coming from Kanorio.

## Where to read more

- How an AI tool works with Kanorio, step by step: https://kanorio.com/headless/skill.md
- The Astro guide this project comes from: https://kanorio.com/en/developers/guides/astro.md
- Developer docs (add `.md` to any page for Markdown): https://kanorio.com/en/developers
