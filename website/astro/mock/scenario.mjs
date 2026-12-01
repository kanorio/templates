// Builds this site, serves it against the mock Delivery API and checks what the guide promises: the home page, projects and blog
// render from Kanorio, every request reads current content, metadata comes from each item's SEO fields, draft preview, redirects,
// SEO files and crawler reports work. With Playwright it also checks the browser side: the contact form, page views and zoom.
// Usage (from the site folder, after npm install, on Node.js 22.23.4 or later): node mock/scenario.mjs [--i18n]
//   --i18n  the multilingual variant (variants/i18n): Spanish pages, hreflang and the redirects between languages
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const i18n = process.argv.includes("--i18n");
const failures = [];
const children = [];
const check = (ok, message) => {
  console.log(`  ${ok ? "✓" : "✗"} ${message}`);
  if (!ok) failures.push(message);
};

const freePort = () =>
  new Promise((resolve) => {
    const probe = net.createServer();
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

function start(command, args, env, readyPattern) {
  const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  let output = "";
  return new Promise((resolve, reject) => {
    const onData = (chunk) => {
      output += chunk;
      if (readyPattern.test(output)) resolve(child);
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${command} ${args.join(" ")} exited with ${code}\n${output.slice(-2000)}`)));
    setTimeout(() => reject(new Error(`${command} ${args.join(" ")} did not become ready\n${output.slice(-2000)}`)), 60_000);
  });
}

async function run(command, args, env) {
  const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  const [code] = await once(child, "exit");
  if (code !== 0) throw new Error(`${command} ${args.join(" ")} failed (${code})\n${output.slice(-4000)}`);
  return output;
}

const mockPort = await freePort();
const appPort = await freePort();
const mock = `http://127.0.0.1:${mockPort}`;
const app = `http://127.0.0.1:${appPort}`;
const env = {
  PUBLIC_KANORIO_SITE_URL: mock,
  PUBLIC_KANORIO_CONTACT_FORM_ID: "cformexamplecontact000001",
  KANORIO_SERVER_KEY: "knr_sk_example",
  ASTRO_TELEMETRY_DISABLED: "1",
};
const PREVIEW_TOKEN = "knr_pv_example.1893456000.draft.signature";

const page = async (path, init = {}) => {
  const res = await fetch(`${app}${path}`, init);
  return { status: res.status, html: await res.text() };
};
/** A request that does not follow redirects, with optional cookies; returns status, location, html and the cookies it set */
const raw = async (path, { cookie = "", headers = {} } = {}) => {
  const res = await fetch(`${app}${path}`, { redirect: "manual", headers: { ...(cookie ? { cookie } : {}), ...headers } });
  const cookies = res.headers.getSetCookie().map((line) => line.split(";")[0]);
  return { status: res.status, location: res.headers.get("location"), html: await res.text(), cookies };
};
const image = (assetId, variant) => `https://img.kanorio.com/cdn-cgi/imagedelivery/example/${assetId}/${variant}`;
// Astro escapes quotes in attributes; compare on the decoded text
const decoded = (html) => html.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/**
 * What happens in the browser. Runs when Playwright can be loaded (Kanorio's own check passes its copy in KANORIO_PLAYWRIGHT;
 * locally, `npm i -D playwright && npx playwright install chromium`), and says so when it cannot.
 */
async function browserChecks() {
  let playwright;
  try {
    playwright = await import(process.env.KANORIO_PLAYWRIGHT ? pathToFileURL(process.env.KANORIO_PLAYWRIGHT).href : "playwright");
  } catch {
    console.log("  – Playwright is not installed: the browser checks were skipped");
    return;
  }
  console.log("In the browser");
  const chromium = playwright.chromium ?? playwright.default?.chromium;
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage();
    // Kanorio's own package checks pass the Elements build they are about to publish: the CDN script is served from it
    // instead of https://js.kanorio.com, so this checks the release itself (a new major path exists only once it is published)
    const elementsDir = process.env.KANORIO_ELEMENTS_CDN_DIR;
    if (elementsDir) {
      await tab.route(/^https:\/\/js\.kanorio\.com\/elements\/[^/]+\/(.+)$/, async (route) => {
        const file = join(elementsDir, new URL(route.request().url()).pathname.split("/").slice(3).join("/"));
        if (!file.startsWith(elementsDir) || !existsSync(file)) return route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" } });
        const type = file.endsWith(".css") ? "text/css" : "text/javascript";
        await route.fulfill({ status: 200, body: readFileSync(file), headers: { "content-type": type, "access-control-allow-origin": "*" } });
      });
    }
    const failedRequests = [];
    tab.on("requestfailed", (request) => failedRequests.push(`${request.url()} (${request.failure()?.errorText})`));
    tab.on("response", (response) => {
      if (response.url().startsWith(mock) && response.status() >= 400) failedRequests.push(`${response.url()} (${response.status()})`);
    });
    await tab.goto(`${app}/contact`);
    await tab.getByLabel("Name").fill("Ada Lovelace", { timeout: 20_000 });
    await tab.getByLabel("Email").fill("ada@example.com");
    await tab.getByLabel("Message").fill("We would like a new menu for our cafe.");
    // The built-in bot check works like on a hosted site: the visitor ticks the box, the browser solves the proof of work
    await tab.getByLabel("I'm not a robot").click();
    await tab.waitForFunction(() => {
      const form = document.querySelector("kanorio-form");
      const button = (form?.shadowRoot ?? document).querySelector("form button[type=submit]");
      return button && !button.disabled;
    }, null, { timeout: 20_000 });
    await tab.getByRole("button", { name: /submit|send/i }).click({ timeout: 20_000 }).catch((error) => {
      throw new Error(`${error.message.split("\n")[0]}; failed requests: ${failedRequests.join(", ") || "none"}`);
    });
    let received = [];
    for (let attempt = 0; attempt < 40 && received.length === 0; attempt++) {
      received = await (await fetch(`${mock}/__mock/submissions`)).json();
      if (received.length === 0) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    check(received.length === 1 && received[0].answers.email === "ada@example.com", "the contact form solves the bot check and sends the answers to Kanorio from the browser");
    check(await tab.getByText(/thanks/i).first().waitFor({ state: "visible", timeout: 5_000 }).then(() => true, () => false), "after the submit the visitor sees the form's success message");
    check(failedRequests.length === 0, `the form page makes no failed requests${failedRequests.length ? `: ${failedRequests.join(", ")}` : ""}`);

    await tab.goto(`${app}/`);
    await tab.locator('a[href="/projects/riverside-cafe"]').first().click();
    await tab.waitForURL(`${app}/projects/riverside-cafe`);
    let views = [];
    for (let attempt = 0; attempt < 20 && !views.some((view) => view.path === "/projects/riverside-cafe"); attempt++) {
      views = await (await fetch(`${mock}/__mock/pageviews`)).json();
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    check(["/contact", "/", "/projects/riverside-cafe"].every((path) => views.some((view) => view.path === path)), "every page sends an anonymous page view to Kanorio");

    await tab.goto(`${app}/blog/third-post`);
    await tab.locator('img[data-kanorio-lightbox="true"]').first().click();
    check((await tab.locator("dialog[open] img").count()) === 1, "clicking an image the owner marked for zoom opens it in the zoom view");
  } finally {
    await browser.close();
  }
}

try {
  await start("node", ["mock/delivery.mjs", String(mockPort)], env, /mock Delivery API/);
  console.log("Types");
  // The README's own command: `npm run types -- <site URL>` rewrites src/types/kanorio.d.ts in place
  const committedTypes = readFileSync("src/types/kanorio.d.ts", "utf8");
  await run("npm", ["run", "types", "--", mock], env);
  check(readFileSync("src/types/kanorio.d.ts", "utf8") === committedTypes, "npm run types -- <site URL> reproduces src/types/kanorio.d.ts from the site's collections");
  writeFileSync("src/types/kanorio.d.ts", committedTypes);

  console.log("Building");
  await run("npm", ["run", "build"], env);
  check(true, "astro build succeeds with the guide's files");
  await start("npm", ["start"], { ...env, HOST: "127.0.0.1", PORT: String(appPort) }, /listening on/i);

  console.log("Reading");
  const first = await page("/blog/first-post");
  check(first.status === 200 && first.html.includes("<h1>First post</h1>"), "the post page renders the post");
  check(first.html.includes("<title>First post | Example</title>"), "the title is the post's SEO title plus the site name");
  check(first.html.includes('rel="canonical" href="https://www.example.com/blog/first-post"'), "the canonical URL is the post's path on the site's own domain");
  check(first.html.includes(`property="og:image" content="${image("asset_share", "w=1200,h=630,fit=crop,q=85")}"`), "the share image is the one Kanorio resolved: the image the author chose, cropped");
  check(first.html.includes('property="og:image:width" content="1200"') && first.html.includes('property="og:image:height" content="630"'), "the share image's size reaches og:image:width and og:image:height");
  const articleImg = decoded(first.html.match(/<article[\s\S]*?(<img[^>]*>)/)?.[1] ?? "");
  check(articleImg.includes(`${image("asset_cover", "w=1200,fit=scale-down")} 1200w`) && articleImg.includes('alt="A desk with a laptop"'), "the article page draws the cover the author picked, resized by Kanorio, with the asset's alt text");
  check(articleImg.includes("data:image/webp;base64"), "the cover shows its blurred preview while it loads");
  const second = await page("/blog/second-post");
  check(second.html.includes('property="og:image" content="https://img.example.com/auto-second-post.png"'), "without a share image or a cover, the generated title card is used");
  // (the zoom view's <dialog> holds an empty <img>; the cover is the one with `loading`)
  check(!/<article[\s\S]*<img[^>]*loading=[\s\S]*<\/article>/.test(second.html), "a post without a cover draws no cover on the article page");
  check(second.html.includes('rel="canonical" href="https://www.example.com/guides/second"'), "a canonical address the author set replaces the post's path");
  check(/name="robots" content="noindex/.test(second.html) && !/name="robots" content="noindex/.test(first.html), "noindex set by the author reaches the robots meta tag, and only there");
  const logoImg = first.html && (await page("/blog/logo-post")).html.match(/<article[\s\S]*?(<img[^>]*>)/)?.[1];
  check(Boolean(logoImg?.includes('src="https://media.kanorio.com/example/logo.svg"') && !logoImg.includes("srcset")), "a cover Kanorio cannot resize (an SVG) is drawn as it is");
  const third = await page("/blog/third-post");
  check(third.html.includes(`property="og:image" content="${image("asset_cover", "w=1200,h=630,fit=crop,q=85")}"`), "without a chosen share image, the cover is the share image");
  check(third.html.includes('data-kanorio-lightbox="true"') && third.html.includes("<dialog") && third.html.includes("download>Recipe card</a>"), "the post body is the article HTML, with a zoom view and the media as Kanorio sent them");
  const list = await page("/blog");
  check(list.html.includes('href="/blog/first-post"') && list.html.includes("Second post"), "the list links each post by its path");
  check(decoded(list.html).includes("object-position: 20% 40%"), "a card crops the cover around the focal point the owner set");
  check(!list.html.includes("asset_share") && !list.html.includes("auto-second-post.png"), "the list leaves out share images of posts with a cover, and title cards");
  check((await page("/blog/missing")).status === 404, "an unknown slug is a 404");

  console.log("Home page, projects, search and contact");
  const home = await page("/");
  check(home.html.includes("<h1>Design for small businesses</h1>") && home.html.includes("asset_cover/w=1200,fit=scale-down"), "the home page shows the single-item collection's headline and hero image");
  check(home.html.includes('href="/projects/riverside-cafe"') && home.html.includes('href="/blog/second-post"') && !home.html.includes('href="/blog/logo-post"'), "the home page links the projects and the three latest posts by their paths");
  const projectList = await page("/projects");
  check(projectList.html.includes('href="/projects/riverside-cafe"') && decoded(projectList.html).includes("object-position: 50% 30%"), "the projects page lists each project with a cover cropped around its focal point");
  const cafe = await page("/projects/riverside-cafe");
  check(cafe.html.includes("<h1>Riverside Cafe identity</h1>") && cafe.html.includes("<h2>The brief</h2>"), "a project page renders its name and text sections");
  check(/<figure><img[^>]*asset_project_menu/.test(cafe.html) && cafe.html.includes("The printed menu on a table") && cafe.html.includes("<figcaption>The menu, printed on recycled card</figcaption>"), "an image section written as asset:<id> resolves from the response's assets, with its caption");
  check(!cafe.html.includes("cafe.mp4") && cafe.html.includes("Opening week sales were up by a third."), "a block type the page does not know is skipped and the rest of the page still renders");
  check(cafe.html.includes('rel="canonical" href="https://www.example.com/projects/riverside-cafe"') && cafe.html.includes('name="description" content="A new name, menu and signs for a cafe by the river."'), "a project's canonical and description come from its SEO fields");
  check((await page("/projects/missing")).status === 404, "an unknown project is a 404");
  const found = await page("/search?q=menu");
  check(found.html.includes('href="/projects/riverside-cafe"') && /name="robots" content="noindex/.test(found.html), "a search lists matching items by their path, on a page search engines do not index");
  check((await page("/search?q=ab")).html.includes("Type at least three letters"), "a query that is too short explains what to type instead of failing");
  const contact = await page("/contact");
  check(contact.status === 200 && contact.html.includes("<kanorio-form") && contact.html.includes('form-id="cformexamplecontact000001"'), "the contact page places the form element with the form id");

  if (i18n) {
    console.log("Languages");
    check((await page("/")).html.includes('<html lang="en"'), "the primary language is served at the root with <html lang>");
    const esHome = await page("/es");
    check(esHome.html.includes('<html lang="es"') && esHome.html.includes("<h1>Diseño para pequeños negocios</h1>"), "/es serves the Spanish home page, read with locale=es");
    check(esHome.html.includes('hreflang="es" href="https://www.example.com/es"') && esHome.html.includes('hreflang="en" href="https://www.example.com"'), "the home page lists itself in every language");
    const esPost = await page("/es/blog/primera-entrada");
    check(esPost.status === 200 && esPost.html.includes("<h1>Primera entrada</h1>"), "a translated post has its own slug and text under the language's prefix");
    check(esPost.html.includes('rel="canonical" href="https://www.example.com/es/blog/primera-entrada"'), "a translated page is its own canonical");
    check(esPost.html.includes('hreflang="en" href="https://www.example.com/blog/first-post"') && esPost.html.includes('hreflang="es" href="https://www.example.com/es/blog/primera-entrada"'), "hreflang lists the page in each language, with each language's own path");
    const wrongSlug = await raw("/es/blog/first-post");
    check(wrongSlug.status === 308 && wrongSlug.location?.endsWith("/es/blog/primera-entrada"), "the English slug under /es goes for good to the Spanish slug");
    const primaryPrefix = await raw("/en/projects");
    check(primaryPrefix.status === 301 && new URL(primaryPrefix.location, app).pathname === "/projects", "the primary language's code used as a prefix goes back to the root path, once");
    const esProject = await page("/es/projects/riverside-cafe");
    check(esProject.html.includes("<h1>Identidad del Café Riverside</h1>") && esProject.html.includes('rel="canonical" href="https://www.example.com/projects/riverside-cafe"'), "a page whose json body is not translated yet points at the primary page as canonical");
    const fallback = await page("/es/blog/third-post");
    check(fallback.status === 200 && fallback.html.includes('rel="canonical" href="https://www.example.com/blog/third-post"'), "a post without a translation renders in English under /es and points at the English page");
    check((await page("/fr/blog/first-post")).status === 404, "a prefix that is not one of the site's languages is a 404");
    const esSearch = await page("/es/search?q=menu");
    check(esSearch.html.includes('<html lang="es"') && esSearch.html.includes("/projects/riverside-cafe"), "search reads the language of the address it is on");
  }

  console.log("Current content on every request");
  await fetch(`${mock}/__mock/posts/first-post?title=${encodeURIComponent("First post, edited")}`, { method: "POST" });
  check((await page("/blog/first-post")).html.includes("<h1>First post, edited</h1>"), "an edit shows on the next request: pages read Kanorio when they are requested");
  check((await page("/blog/fourth-post")).status === 404, "a post that is not published yet is a 404");
  await fetch(`${mock}/__mock/posts/fourth-post/publish`, { method: "POST" });
  check((await page("/blog/fourth-post")).html.includes("<h1>Fourth post</h1>"), "a post shows as soon as it is published");

  console.log("Draft preview, redirects, SEO files and crawler reports");
  await fetch(`${mock}/__mock/projects/riverside-cafe?name=${encodeURIComponent("Riverside Cafe, renamed")}`, { method: "POST" });
  const opened = await raw(`/blog/second-post?kp=${PREVIEW_TOKEN}`);
  check(opened.status === 307 && opened.location?.includes(`/api/draft?token=${PREVIEW_TOKEN}&redirect=%2Fblog%2Fsecond-post`), "a page opened with ?kp= goes to the draft route, which comes back to it");
  const entered = await raw(new URL(opened.location, app).pathname + new URL(opened.location, app).search);
  const draftCookies = entered.cookies.filter((c) => !c.endsWith("="));
  check(entered.status === 307 && entered.location?.endsWith("/blog/second-post") && draftCookies.some((c) => c.startsWith("kanorio_preview=")), "the draft route checks the token with Kanorio, keeps it in a cookie and returns to the page");
  const drafted = await raw("/blog/second-post", { cookie: draftCookies.join("; ") });
  check(drafted.status === 200 && drafted.html.includes("You are viewing drafts") && drafted.html.includes("/api/draft/exit?redirect=%2Fblog%2Fsecond-post"), "in draft mode the preview banner shows, with a way out back to the same page");
  check((await raw(`/api/draft?token=knr_pv_example.1893456000.draft.wrong&redirect=/`)).status === 401, "a preview token Kanorio does not accept is refused");
  const expired = draftCookies.map((c) => (c.startsWith("kanorio_preview=") ? "kanorio_preview=knr_pv_example.1700000000.draft.expired" : c)).join("; ");
  check((await raw("/blog/second-post", { cookie: expired })).html.includes("<h1>Second post</h1>"), "with an expired token the page falls back to what is published");
  const left = await raw("/api/draft/exit?redirect=/blog/second-post", { cookie: draftCookies.join("; ") });
  // Astro deletes a cookie by setting it to "deleted" with an expiry in the past
  check(left.status === 307 && left.location?.endsWith("/blog/second-post") && left.cookies.some((c) => c.startsWith("kanorio_preview=") && !c.includes("knr_pv_")), "the exit route forgets the token and goes back to the page");
  const moved = await raw("/old-projects");
  check(moved.status === 301 && moved.location?.endsWith("/projects"), "a redirect rule from the dashboard answers in the middleware with its status");
  check((await page("/sitemap.xml")).html.includes("<loc>https://www.example.com/projects/riverside-cafe</loc>"), "/sitemap.xml on your domain is the site's sitemap from Kanorio");
  check((await page("/robots.txt")).html.includes("Sitemap: https://www.example.com/sitemap.xml"), "/robots.txt on your domain is the site's robots file from Kanorio");
  await raw("/", { headers: { "user-agent": "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)" } });
  let botHits = [];
  for (let attempt = 0; attempt < 20 && botHits.length === 0; attempt++) {
    botHits = await (await fetch(`${mock}/__mock/bot-hits`)).json();
    if (botHits.length === 0) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  check(botHits.some((hit) => hit.botToken === "GPTBot" && hit.path === "/" && hit.serverKey), "a visit from an AI crawler is reported to Kanorio with the server key");

  await browserChecks();
} catch (error) {
  failures.push(String(error?.message ?? error));
  console.error(error);
} finally {
  for (const child of children) child.kill();
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nAll checks passed");
process.exit(0);
