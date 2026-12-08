// astro.config.mjs
import node from "@astrojs/node";
import { defineConfig } from "astro/config";

// Every page renders when it is requested and reads Kanorio then, so a page shows a publish within about ten seconds,
// with no rebuild and no webhook. Each render waits for those reads: to serve pages faster, cache them and clear
// the cache from a webhook (developer docs: Read pages, posts and collections › Caching)
export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
});
