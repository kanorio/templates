// astro.config.mjs
import node from "@astrojs/node";
import { defineConfig } from "astro/config";

// Every page renders when it is requested and reads Kanorio then. Kanorio caches Content Delivery API responses at its edge
// for each published version, so a page shows a publish right away, with no rebuild and no webhook
export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
});
