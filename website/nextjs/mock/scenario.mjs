// Builds this app, serves it against the mock Delivery API and checks what the guide promises: the home page, projects and
// blog render from Kanorio, reads are cached, a signed webhook refreshes what changed and brings in a post that was a 404
// before it was published, metadata comes from each item's SEO fields.
// Usage (from the app folder, after npm install): node mock/scenario.mjs [--per-record]
//   --per-record  also require that editing one post does not read the other post again
//                 (true when cache tags come from the response, as in the Cache Components variant)
//   --i18n        the multilingual variant: Spanish pages, hreflang, redirects between languages, per-language caching
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildWebhookSignatureHeader, eventCacheTags } from "@kanorio/sdk";

const perRecord = process.argv.includes("--per-record");
// --i18n: the multilingual variant (variants/i18n); also checks the Spanish pages, hreflang and per-language caching
const i18n = process.argv.includes("--i18n");
const SECRET = "whsec_example";
const children = [];
const failures = [];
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
  NEXT_PUBLIC_KANORIO_SITE_URL: mock,
  KANORIO_WEBHOOK_SECRET: SECRET,
  NEXT_PUBLIC_KANORIO_CONTACT_FORM_ID: "cformexamplecontact000001",
  KANORIO_SERVER_KEY: "knr_sk_example",
  NEXT_TELEMETRY_DISABLED: "1",
};

const page = async (path) => {
  const res = await fetch(`${app}${path}`);
  return { status: res.status, html: await res.text() };
};
const hits = async () => (await fetch(`${mock}/__mock/hits`)).json();
const itemHits = async (slug) => (await hits())[`/api/v1/collections/blog/items/${slug}`] ?? 0;
// streamed pages put the text between comment markers; compare on the visible text
const text = (html) => html.replace(/<!--.*?-->/g, "");
/** A request that does not follow redirects, with optional cookies; returns status, location, html and the cookies it set */
const raw = async (path, { cookie = "", headers = {} } = {}) => {
  const res = await fetch(`${app}${path}`, { redirect: "manual", headers: { ...(cookie ? { cookie } : {}), ...headers } });
  const cookies = res.headers.getSetCookie().map((line) => line.split(";")[0]);
  return { status: res.status, location: res.headers.get("location"), html: await res.text(), cookies };
};
/** Sends a signed webhook event to the revalidate route, the way Kanorio does */
const sendEvent = async (id, cacheTags) => {
  const body = JSON.stringify({ version: "1", id, event: "collections.item.published", data: { cacheTags } });
  const headers = { "content-type": "application/json", "x-kanorio-signature": await buildWebhookSignatureHeader(SECRET, body, Math.floor(Date.now() / 1000)) };
  return fetch(`${app}/api/revalidate`, { method: "POST", headers, body });
};
/** "max" serves the cached page once more while the fresh one is prepared: ask a few times */
const eventually = async (path, test) => {
  for (let attempt = 0; attempt < 10; attempt++) {
    const res = await page(path);
    if (test(res)) return true;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return false;
};

/**
 * What happens in the browser: the contact form is filled in, solves the bot check and reaches Kanorio; a marked image in a post
 * opens the zoom view. Runs when Playwright can be loaded (Kanorio's own check passes its copy in KANORIO_PLAYWRIGHT; locally,
 * `npm i -D playwright && npx playwright install chromium`), and says so when it cannot.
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
    // Calls to Kanorio that fail: listed in the message, so a broken check says what the page could not reach
    const failedRequests = [];
    tab.on("requestfailed", (request) => failedRequests.push(`${request.url()} (${request.failure()?.errorText})`));
    tab.on("response", (response) => {
      if (response.url().startsWith(mock) && response.status() >= 400) failedRequests.push(`${response.url()} (${response.status()})`);
    });
    await tab.goto(`${app}/contact`);
    await tab.getByLabel("Name").fill("Ada Lovelace", { timeout: 15_000 });
    await tab.getByLabel("Email").fill("ada@example.com");
    await tab.getByLabel("Message").fill("We would like a new menu for our cafe.");
    // The built-in bot check works like on a hosted site: the visitor ticks the box, the browser solves the proof of work,
    // then the form can be sent
    await tab.getByLabel("I'm not a robot").click();
    await tab.waitForFunction(() => !document.querySelector("form button[type=submit]")?.disabled, null, { timeout: 20_000 });
    await tab.getByRole("button", { name: /submit|send/i }).click({ timeout: 20_000 }).catch((error) => {
      throw new Error(`${error.message.split("\n")[0]}; failed requests: ${failedRequests.join(", ") || "none"}`);
    });
    let received = [];
    for (let attempt = 0; attempt < 40 && received.length === 0; attempt++) {
      received = await (await fetch(`${mock}/__mock/submissions`)).json();
      if (received.length === 0) await new Promise((resolve) => setTimeout(resolve, 250));
    }
    check(received.length === 1 && received[0].answers.email === "ada@example.com" && received[0].answers.message.includes("new menu"), "the contact form solves the bot check and sends the answers to Kanorio from the browser");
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
    check(views.some((view) => view.path === "/contact") && views.some((view) => view.path === "/"), "every page sends an anonymous page view to Kanorio");
    check(views.some((view) => view.path === "/projects/riverside-cafe"), "a client-side navigation sends a page view too");

    await tab.goto(`${app}/blog/third-post`);
    await tab.locator('img[data-kanorio-lightbox="true"]').first().click();
    check(await tab.locator("dialog[open] img").count() === 1, "clicking an image the owner marked for zoom opens it in the zoom view");
  } finally {
    await browser.close();
  }
}

try {
  await start("node", ["mock/delivery.mjs", String(mockPort)], env, /mock Delivery API/);
  console.log("Types");
  // The README's own command: `npm run types -- <site URL>` rewrites types/kanorio.d.ts in place
  const committedTypes = readFileSync("types/kanorio.d.ts", "utf8");
  await run("npm", ["run", "types", "--", mock], env);
  check(readFileSync("types/kanorio.d.ts", "utf8") === committedTypes, "npm run types -- <site URL> reproduces types/kanorio.d.ts from the site's collections");
  writeFileSync("types/kanorio.d.ts", committedTypes);

  console.log("Building");
  const build = await run("npx", ["next", "build"], env);
  check(/\/blog\/\[slug\]/.test(build), "next build succeeds with the guide's files");
  await start("npx", ["next", "start", "-p", String(appPort), "-H", "127.0.0.1"], env, /Ready|started server/i);

  console.log("Reading");
  const first = await page("/blog/first-post");
  check(first.status === 200 && text(first.html).includes("<h1>First post</h1>"), "the post page renders the post");
  check(text(first.html).includes("<title>First post | Example</title>"), "the title is the post's SEO title plus the layout's template");
  check(first.html.includes('rel="canonical" href="https://www.example.com/blog/first-post"'), "the canonical URL is the post's path on the site's own domain");
  const image = (assetId, variant) => `https://img.kanorio.com/cdn-cgi/imagedelivery/example/${assetId}/${variant}`;
  check(first.html.includes(`property="og:image" content="${image("asset_share", "w=1200,h=630,fit=crop,q=85")}"`), "the share image is the one Kanorio resolved: the image the author chose, cropped");
  check(first.html.includes('property="og:image:width" content="1200"') && first.html.includes('property="og:image:height" content="630"'), "the share image's size reaches og:image:width and og:image:height");
  const articleImg = first.html.match(/<article[\s\S]*?(<img[^>]*>)/)?.[1] ?? "";
  check(articleImg.includes(`${image("asset_cover", "w=1200,fit=scale-down")} 1200w`) && articleImg.includes('alt="A desk with a laptop"'), "the article page draws the cover the author picked, resized by Kanorio, with the asset's alt text");
  check(articleImg.includes(`${image("asset_cover", "w=640,fit=scale-down")} 640w`) && !articleImg.includes("/_next/image"), "next/image asks Kanorio for each width in srcset, without resizing the image again");
  check(articleImg.includes("data:image/svg+xml"), "the cover shows its blurred preview while it loads");
  const second = await page("/blog/second-post");
  check(second.html.includes('property="og:image" content="https://img.example.com/auto-second-post.png"'), "without a share image or a cover, the generated title card is used");
  check(!/<article[\s\S]*<img/.test(second.html), "a post without a cover draws no cover on the article page");
  const logoImg = (await page("/blog/logo-post")).html.match(/<article[\s\S]*?(<img[^>]*>)/)?.[1] ?? "";
  check(logoImg.includes('src="https://media.kanorio.com/example/logo.svg"') && !logoImg.includes("srcset"), "a cover without a known size (an SVG) is drawn as a plain <img>, as it is");
  check(logoImg.includes('sizes="(min-width: 800px) 768px, 100vw"') && logoImg.includes("height:auto"), "the plain <img> keeps the attributes and style the page gave");
  const third = await page("/blog/third-post");
  check(third.html.includes(`property="og:image" content="${image("asset_cover", "w=1200,h=630,fit=crop,q=85")}"`), "without a chosen share image, the cover is the share image");
  check(second.html.includes('rel="canonical" href="https://www.example.com/guides/second"'), "a canonical address the author set replaces the post's path");
  check(/name="robots" content="noindex/.test(second.html), "noindex set by the author reaches the robots meta tag");
  check(!/name="robots" content="noindex/.test(first.html), "a post without it stays indexable");
  const list = await page("/blog");
  check(list.html.includes('href="/blog/first-post"') && text(list.html).includes("Second post"), "the list links each post by its path");
  const listImg = list.html.match(/<img[^>]*asset_cover[^>]*>/)?.[0] ?? "";
  check(listImg.includes(`${image("asset_cover", "w=640,fit=scale-down")} 640w`), "the list shows the cover (an asset id, resolved from the assets map) at card sizes");
  check(listImg.includes("object-fit:cover") && listImg.includes("object-position:20% 40%"), "the card crops the cover around the focal point the owner set");
  check(/<img[^>]*src="https:\/\/media\.kanorio\.com\/example\/logo\.svg"/.test(list.html), "the list shows a cover Kanorio cannot resize as it is");
  check(!list.html.includes("asset_share"), "a post with a cover does not show its share image on the list");
  check(!list.html.includes("auto-second-post.png") && text(list.html).includes("Second post"), "a post without a cover whose share image is the title card shows its title alone on the list");
  check((await page("/blog/missing")).status === 404, "an unknown slug is a 404");
  const article = third.html.match(/<article[\s\S]*<\/article>/)?.[0] ?? "";
  check(article.includes('data-kanorio-lightbox="true"') && article.includes("<dialog"), "the post body is the article HTML, with the zoom view for the images the owner marked");
  check(article.includes("<video") && article.includes("<audio") && article.includes("download>Recipe card</a>"), "video, audio and the PDF download link in the body come through as they are");

  console.log("Home page and projects");
  const home = await page("/");
  check(home.status === 200 && text(home.html).includes("<h1>Design for small businesses</h1>"), "the home page shows the single-item collection's headline");
  check(/<header[\s\S]*?<img[^>]*asset_cover\/w=1200,fit=scale-down[^>]*>/.test(home.html), "the hero image is drawn from the single item's assets");
  check(home.html.includes('href="/projects/riverside-cafe"') && home.html.includes('href="/projects/harbor-bakery"'), "the home page links each project by its path");
  check(home.html.includes('href="/blog/second-post"') && home.html.includes('href="/blog/third-post"') && !home.html.includes('href="/blog/logo-post"'), "the home page lists the three latest posts");
  const projectList = await page("/projects");
  const cafeCard = projectList.html.match(/<img[^>]*asset_project_cafe[^>]*>/)?.[0] ?? "";
  check(projectList.html.includes('href="/projects/riverside-cafe"') && text(projectList.html).includes("Labels and boxes that keep bread fresh"), "the projects page lists each project with its summary");
  check(cafeCard.includes("object-position:50% 30%") && cafeCard.includes('alt="A cafe counter with the new menu boards"'), "a project card crops its cover around the focal point and keeps the alt text");
  const cafe = await page("/projects/riverside-cafe");
  check(cafe.status === 200 && text(cafe.html).includes("<h1>Riverside Cafe identity</h1>") && text(cafe.html).includes("<h2>The brief</h2>"), "a project page renders its name and text sections");
  check(/<figure><img[^>]*asset_project_menu[^>]*alt="The printed menu on a table"/.test(cafe.html) || /<figure><img[^>]*alt="The printed menu on a table"[^>]*asset_project_menu/.test(cafe.html), "an image section written as asset:<id> resolves from the response's assets, with the asset's alt text");
  check(text(cafe.html).includes("<figcaption>The menu, printed on recycled card</figcaption>"), "an image section shows its caption");
  check(!cafe.html.includes("cafe.mp4") && text(cafe.html).includes("Opening week sales were up by a third."), "a block type the page does not know is skipped and the rest of the page still renders");
  check(text(cafe.html).includes("<title>Riverside Cafe identity | Example</title>") && cafe.html.includes('rel="canonical" href="https://www.example.com/projects/riverside-cafe"'), "a project's title and canonical URL come from its SEO fields and path");
  check(cafe.html.includes('name="description" content="A new name, menu and signs for a cafe by the river."'), "a project's description falls back to its summary");
  check((await page("/projects/missing")).status === 404, "an unknown project is a 404");
  console.log("Search");
  const found = await page("/search?q=menu");
  check(found.html.includes('href="/projects/riverside-cafe"') && text(found.html).includes("Riverside Cafe identity"), "a search lists the matching items and links each one by its path");
  check(/name="robots" content="noindex/.test(found.html), "the results page asks search engines not to index it");
  check(text((await page("/search?q=ab")).html).includes("Type at least three letters"), "a query that is too short explains what to type instead of failing");
  check(!(await page("/search")).html.includes("result"), "the search page without a query shows only the form");
  check((await itemHits("first-post")) >= 1 && (await hits())["/api/v1/search"] >= 2, "every search reads Kanorio: results are not cached");

  const contact = await page("/contact");
  check(contact.status === 200 && text(contact.html).includes("<h1>Contact</h1>") && !text(contact.html).includes("NEXT_PUBLIC_KANORIO_CONTACT_FORM_ID"), "the contact page renders with the form id it was built with");

  await page("/blog/first-post");
  check((await itemHits("first-post")) === 1, "a second visit is served from the cache (one read of the post)");

  console.log("Editing a post");
  await fetch(`${mock}/__mock/posts/first-post?title=${encodeURIComponent("First post, edited")}`, { method: "POST" });
  check(text((await page("/blog/first-post")).html).includes("<h1>First post</h1>"), "before the webhook, the cached page is still served");

  const body = JSON.stringify({
    version: "1",
    id: "delivery_example",
    event: "collections.item.published",
    data: { cacheTags: eventCacheTags.itemChanged({ collectionKey: "blog", itemId: "item_first" }) },
  });
  const signed = { "content-type": "application/json", "x-kanorio-signature": await buildWebhookSignatureHeader(SECRET, body, Math.floor(Date.now() / 1000)) };
  const webhook = await fetch(`${app}/api/revalidate`, { method: "POST", headers: signed, body });
  check(webhook.status === 200, "the revalidate route accepts a signed event");
  const unsigned = await fetch(`${app}/api/revalidate`, { method: "POST", headers: { "content-type": "application/json", "x-kanorio-signature": "t=1,v1=00" }, body });
  check(unsigned.status === 401, "the revalidate route rejects a bad signature");

  // "max" serves the cached page once more while the fresh one is prepared
  let refreshed = false;
  for (let attempt = 0; attempt < 10 && !refreshed; attempt++) {
    refreshed = text((await page("/blog/first-post")).html).includes("<h1>First post, edited</h1>");
    if (!refreshed) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  check(refreshed, "after the webhook, the post page shows the edit");
  let listRefreshed = false;
  for (let attempt = 0; attempt < 10 && !listRefreshed; attempt++) {
    listRefreshed = text((await page("/blog")).html).includes("First post, edited");
    if (!listRefreshed) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  check(listRefreshed, "after the webhook, the list shows the edit");

  await page("/blog/second-post");
  await new Promise((resolve) => setTimeout(resolve, 500));
  await page("/blog/second-post");
  const secondReads = await itemHits("second-post");
  if (perRecord) check(secondReads === 1, "the other post was not read again (tags came from the response)");
  else console.log(`  – the other post was read ${secondReads} time(s): single items share the collection tag in this setup`);

  console.log("Draft preview, redirects, SEO files and crawler reports");
  // The dashboard's View site opens the page with ?kp=<preview token>
  const opened = await raw("/blog/fourth-post?kp=knr_pv_example.1893456000.draft.signature");
  check(opened.status === 307 && opened.location?.includes("/api/draft?token=knr_pv_example.1893456000.draft.signature&redirect=%2Fblog%2Ffourth-post"), "a page opened with ?kp= goes to the draft route, which comes back to it");
  const entered = await raw(new URL(opened.location, app).pathname + new URL(opened.location, app).search);
  const draftCookies = entered.cookies.filter((c) => !c.endsWith("="));
  check(entered.status === 307 && entered.location?.endsWith("/blog/fourth-post") && draftCookies.some((c) => c.startsWith("kanorio_preview=")), "the draft route checks the token with Kanorio, keeps it in a cookie and returns to the page");
  const drafted = await raw("/blog/fourth-post", { cookie: draftCookies.join("; ") });
  check(drafted.status === 200 && text(drafted.html).includes("<h1>Fourth post</h1>"), "in draft mode a post that is not published yet shows");
  // The banner's link leaves draft mode and lands back on this page (in the multilingual variant via the root path's redirect)
  const exitHref = drafted.html.match(/href="(\/api\/draft\/exit\?redirect=[^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
  const backTo = exitHref ? new URL(exitHref, app).searchParams.get("redirect") : null;
  const landed = backTo ? new URL((await fetch(`${app}${backTo}`)).url).pathname : null;
  check(text(drafted.html).includes("You are viewing drafts") && landed === "/blog/fourth-post", "the preview banner shows, with a way out back to the same page");
  check((await raw("/api/draft?token=knr_pv_example.1893456000.draft.wrong&redirect=/")).status === 401, "a preview token Kanorio does not accept is refused");
  const expired = draftCookies.map((c) => (c.startsWith("kanorio_preview=") ? "kanorio_preview=knr_pv_example.1700000000.draft.expired" : c)).join("; ");
  const fallback = await raw("/blog/first-post", { cookie: expired });
  check(fallback.status === 200 && text(fallback.html).includes("<h1>First post"), "with an expired token the page falls back to what is published (the post was renamed by the edit above)");
  const left = await raw("/api/draft/exit?redirect=/blog/first-post", { cookie: draftCookies.join("; ") });
  check(left.status === 307 && left.location?.endsWith("/blog/first-post") && left.cookies.some((c) => c === "kanorio_preview="), "the exit route leaves draft mode, forgets the token and goes back to the page");
  check((await page("/blog/fourth-post")).status === 404, "drafts never reach the cache: without the cookies the unpublished post is still a 404");
  const moved = await raw("/old-projects");
  check(moved.status === 301 && moved.location?.endsWith("/projects"), "a redirect rule from the dashboard answers at the edge with its status");
  check((await page("/sitemap.xml")).html.includes("<loc>https://www.example.com/projects/riverside-cafe</loc>"), "/sitemap.xml on your domain is the site's sitemap from Kanorio");
  check((await page("/robots.txt")).html.includes("Sitemap: https://www.example.com/sitemap.xml"), "/robots.txt on your domain is the site's robots file from Kanorio");
  await raw("/", { headers: { "user-agent": "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)" } });
  let botHits = [];
  for (let attempt = 0; attempt < 20 && botHits.length === 0; attempt++) {
    botHits = await (await fetch(`${mock}/__mock/bot-hits`)).json();
    if (botHits.length === 0) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  check(botHits.some((hit) => hit.botToken === "GPTBot" && hit.path === "/" && hit.serverKey), "a visit from an AI crawler is reported to Kanorio with the server key");

  console.log("Editing a project and the home page");
  await fetch(`${mock}/__mock/projects/riverside-cafe?name=${encodeURIComponent("Riverside Cafe, renamed")}`, { method: "POST" });
  check((await sendEvent("delivery_project", eventCacheTags.itemChanged({ collectionKey: "projects", itemId: "item_project_cafe" }))).status === 200, "the revalidate route accepts the project event");
  check(await eventually("/projects/riverside-cafe", (res) => text(res.html).includes("<h1>Riverside Cafe, renamed</h1>")), "after the webhook, the project page shows the edit");
  check(await eventually("/projects", (res) => text(res.html).includes("Riverside Cafe, renamed")), "after the webhook, the projects page shows the edit");
  await fetch(`${mock}/__mock/home?headline=${encodeURIComponent("Design for neighbourhood shops")}`, { method: "POST" });
  check((await sendEvent("delivery_home", eventCacheTags.itemChanged({ collectionKey: "home", itemId: "item_home" }))).status === 200, "the revalidate route accepts the home page event");
  check(await eventually("/", (res) => text(res.html).includes("<h1>Design for neighbourhood shops</h1>")), "after the webhook, the home page shows the new headline");

  if (i18n) {
    console.log("Languages");
    check((await page("/")).html.includes('<html lang="en"'), "the primary language is served at the root with <html lang>");
    const esHome = await page("/es");
    check(esHome.html.includes('<html lang="es"') && text(esHome.html).includes("<h1>Diseño para pequeños negocios</h1>"), "/es serves the Spanish home page, read with locale=es");
    const esPost = await page("/es/blog/primera-entrada");
    check(esPost.status === 200 && text(esPost.html).includes("<h1>Primera entrada</h1>"), "a translated post has its own slug and text under the language's prefix");
    check(esPost.html.includes('rel="canonical" href="https://www.example.com/es/blog/primera-entrada"'), "a translated page is its own canonical");
    check(/hrefLang="en" href="https:\/\/www\.example\.com\/blog\/first-post"/.test(esPost.html) && /hrefLang="es" href="https:\/\/www\.example\.com\/es\/blog\/primera-entrada"/.test(esPost.html), "hreflang lists the page in each language, with each language's own path");
    const wrongSlug = await raw("/es/blog/first-post");
    check(wrongSlug.status === 308 && wrongSlug.location?.endsWith("/es/blog/primera-entrada"), "the English slug under /es goes for good to the Spanish slug");
    const primaryPrefix = await raw("/en/projects");
    check(primaryPrefix.status === 301 && new URL(primaryPrefix.location, app).pathname === "/projects", "the primary language's code used as a prefix goes back to the root path");
    const esProject = await page("/es/projects/riverside-cafe");
    check(text(esProject.html).includes("<h1>Identidad del Café Riverside</h1>") && esProject.html.includes('rel="canonical" href="https://www.example.com/projects/riverside-cafe"'), "a page whose json body is not translated yet points at the primary page as canonical");
    const fallback = await page("/es/blog/third-post");
    check(fallback.status === 200 && fallback.html.includes('rel="canonical" href="https://www.example.com/blog/third-post"'), "a post without a translation renders in English under /es and points at the English page");
    const englishReads = await itemHits("first-post");
    await fetch(`${mock}/__mock/posts/first-post?locale=es&title=${encodeURIComponent("Entrada editada")}`, { method: "POST" });
    check((await sendEvent("delivery_translation", eventCacheTags.translationChanged({ entityType: "post", entityId: "item_first", locale: "es" }))).status === 200, "the revalidate route accepts the translation event");
    check(await eventually("/es/blog/primera-entrada", (res) => text(res.html).includes("<h1>Entrada editada</h1>")), "after the translation event, the Spanish page shows the new translation");
    await page("/blog/first-post");
    check((await itemHits("first-post")) === englishReads, "the English page stays in the cache: the event only carried Spanish tags");
  }

  console.log("Publishing a post");
  // A visitor opens a post before it is published (a link shared early): the front end caches the 404
  check((await page("/blog/fourth-post")).status === 404, "a post that is not published yet is a 404");
  await fetch(`${mock}/__mock/posts/fourth-post/publish`, { method: "POST" });
  const publishBody = JSON.stringify({
    version: "1",
    id: "delivery_example_publish",
    event: "collections.item.published",
    data: { cacheTags: eventCacheTags.itemChanged({ collectionKey: "blog", itemId: "item_fourth" }) },
  });
  const publishSigned = { "content-type": "application/json", "x-kanorio-signature": await buildWebhookSignatureHeader(SECRET, publishBody, Math.floor(Date.now() / 1000)) };
  check((await fetch(`${app}/api/revalidate`, { method: "POST", headers: publishSigned, body: publishBody })).status === 200, "the revalidate route accepts the publish event");
  let appeared = false;
  for (let attempt = 0; attempt < 10 && !appeared; attempt++) {
    const res = await page("/blog/fourth-post");
    appeared = res.status === 200 && text(res.html).includes("<h1>Fourth post</h1>");
    if (!appeared) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  check(appeared, "after the publish webhook, a post visited before it was published shows up");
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
