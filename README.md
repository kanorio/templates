# Kanorio templates

[Kanorio](https://kanorio.com) is the backend for brand websites: content and blog, forms, site search, languages, media, analytics, and more. You build the front end in the framework you like, and the site owner edits everything in the Kanorio dashboard.

These are working websites to start from. Pick the kind of site, then the framework. Each template is the code from a guide in the [developer documentation](https://kanorio.com/en/developers), unchanged, and Kanorio builds it and runs its checks against every release of `@kanorio/sdk`, `@kanorio/elements` and `@kanorio/cli`.

| Folder | Kind of site | Framework | What it does | Guide |
|---|---|---|---|---|
| [`website/nextjs`](./website/nextjs) | Brand and content website | Next.js (App Router) | Home page, projects, blog, contact form, site search, draft preview, page views, SEO files and redirects; variants for Cache Components and for several languages | [Next.js](https://kanorio.com/en/developers/guides/nextjs) |
| [`website/astro`](./website/astro) | Brand and content website | Astro (server rendering) | The same pages and features, read from Kanorio on every request; a variant for several languages | [Astro](https://kanorio.com/en/developers/guides/astro) |

More frameworks and kinds of site (a store, online courses) are planned. To ask for one, open an issue.

## Start

Every template runs three ways:

1. **Without a Kanorio site**, against a small mock of the Content Delivery API that ships with it. Nothing to sign up for.
2. **Against your own site.** Building your own front end on Kanorio is in beta and starts with an invitation: apply on [kanorio.com/headless](https://kanorio.com/headless).
3. **From your AI tool.** Connect the Kanorio MCP server (`https://app.kanorio.com/api/mcp`) to Claude Code, Cursor or another tool and ask it to build your site from a template. It reads [kanorio.com/headless/skill.md](https://kanorio.com/headless/skill.md) for the steps.

```bash
npx create-next-app@latest my-site --example "https://github.com/kanorio/templates/tree/main/website/nextjs"
npm create astro@latest -- --template kanorio/templates/website/astro
```

Then follow the README in the folder.

## Changes

This repository is published from Kanorio's own source and is overwritten on every update, so pull requests cannot be merged here. To report a problem or ask for a template, open an issue.

## License

MIT No Attribution (MIT-0): you can use, change and sell what you build from these templates without crediting Kanorio or keeping a license notice. See [LICENSE](./LICENSE).
