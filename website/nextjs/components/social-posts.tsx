// components/social-posts.tsx
"use client";

// Posts from X, Instagram, Threads and Facebook in an article. Kanorio gives the platform's own embed markup
// (`contentHtml`) or the post URL (`segments`); the platform's script turns it into the post. Until the script
// runs, and when it cannot load, the markup is a link to the post. TikTok needs no script: it is an iframe.
// If your site sends a Content-Security-Policy, allow these hosts in script-src and frame-src:
// https://platform.twitter.com https://www.instagram.com https://www.threads.com https://connect.facebook.net https://www.facebook.com
import { useEffect, useId, useRef } from "react";

type ScriptPlatform = "x" | "instagram" | "threads" | "facebook";

const SCRIPTS: Record<ScriptPlatform, string> = {
  x: "https://platform.twitter.com/widgets.js",
  instagram: "https://www.instagram.com/embed.js",
  threads: "https://www.threads.com/embed.js",
  facebook: "https://connect.facebook.net/en_US/sdk.js#xfbml=1&version=v26.0",
};

declare global {
  interface Window {
    twttr?: { widgets?: { load?: (element?: HTMLElement) => void } };
    instgrm?: { Embeds?: { process?: () => void } };
    FB?: { XFBML?: { parse?: (element?: HTMLElement) => void } };
  }
}

const loading = new Map<string, Promise<boolean>>();

/** Add a platform script once; resolves false when it cannot load (the link stays) */
function loadScript(src: string): Promise<boolean> {
  const existing = loading.get(src);
  if (existing) return existing;
  const promise = new Promise<boolean>((resolve) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      loading.delete(src);
      resolve(false);
    };
    document.body.appendChild(script);
  });
  loading.set(src, promise);
  return promise;
}

/** Ask a loaded script to draw the posts under `root` (the scripts only scan the page by themselves when they first load) */
function render(platform: ScriptPlatform, root: HTMLElement) {
  try {
    if (platform === "x") window.twttr?.widgets?.load?.(root);
    else if (platform === "facebook") window.FB?.XFBML?.parse?.(root);
    else window.instgrm?.Embeds?.process?.();
  } catch {
    // A platform script error leaves the link to the post
  }
}

const hasPosts = (scope: ParentNode, platform: ScriptPlatform) => scope.querySelector(`.kanorio-embed[data-embed-type="${platform}"]`) !== null;

/** Turn the social posts under `root` into the posts themselves, loading only the scripts the article needs */
export function mountSocialPosts(root: HTMLElement) {
  for (const platform of ["x", "instagram", "threads"] as const) {
    if (hasPosts(root, platform)) void loadScript(SCRIPTS[platform]).then((loaded) => loaded && render(platform, root));
  }
  if (!hasPosts(root, "facebook")) return;
  // Facebook's SDK must come after Instagram's and Threads' embed.js: loaded first (or at the same time), it stops them
  // from starting and none of their posts appear. So wait for those scripts when the page has their posts.
  const first = (["instagram", "threads"] as const).filter((platform) => hasPosts(document, platform)).map((platform) => loadScript(SCRIPTS[platform]));
  void Promise.all(first)
    .then(() => loadScript(SCRIPTS.facebook))
    .then((loaded) => loaded && render("facebook", root));
}

const isScriptPlatform = (type: string): type is ScriptPlatform => type in SCRIPTS;

// A post URL on each platform. The markup below is written as HTML, so only a URL that matches is used
const POST_URL: Record<ScriptPlatform, RegExp> = {
  x: /^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/\w{1,15}\/status(?:es)?\/\d{1,25}(?:[/?#]|$)/,
  instagram: /^https:\/\/(?:www\.)?instagram\.com\/(?:p|reels?)\/[\w-]+\/?(?:[?#]|$)/,
  threads: /^https:\/\/(?:www\.)?threads\.(?:com|net)\/(?:@[\w.]+\/post|t)\/[\w-]+\/?(?:[?#]|$)/,
  facebook: /^https:\/\/(?:www\.|m\.)?facebook\.com\/[^\s"'<>]+$/,
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The platform's embed markup for a post URL (what `contentHtml` has), for posts drawn from `segments` */
function postMarkup(platform: ScriptPlatform, url: string, id: string): string {
  // X's script identifies a post by its twitter.com address
  const postUrl = platform === "x" ? url.replace(/^https:\/\/(?:www\.|mobile\.)?x\.com\//, "https://twitter.com/") : url;
  const href = escapeHtml(postUrl);
  const link = `<a href="${href}">${href}</a>`;
  switch (platform) {
    case "x":
      return `<blockquote class="twitter-tweet">${link}</blockquote>`;
    case "instagram":
      return `<blockquote class="instagram-media" data-instgrm-permalink="${href}" data-instgrm-version="14">${link}</blockquote>`;
    case "threads":
      // Threads' script matches its post to the blockquote by id; without one the link stays visible under the post
      return `<blockquote class="text-post-media" id="${id}" data-text-post-permalink="${href}" data-text-post-version="0">${link}</blockquote>`;
    case "facebook": {
      const video = /\/(?:videos|reel|watch)\b|video\.php/.test(url);
      return `<div class="${video ? "fb-video" : "fb-post"}" data-href="${href}"><blockquote cite="${href}">${link}</blockquote></div>`;
    }
  }
}

/** One social post from a `segments` embed block; a link when the URL is not a post on that platform */
export function SocialPost({ url, embedType }: { url: string; embedType: string }) {
  const figure = useRef<HTMLElement>(null);
  const id = `ig-tp-${useId().replace(/[^\w-]/g, "")}`;
  useEffect(() => {
    if (figure.current) mountSocialPosts(figure.current);
  }, [url, embedType]);
  if (!isScriptPlatform(embedType) || !POST_URL[embedType].test(url)) {
    return url.startsWith("https://") ? <a href={url}>{url}</a> : null;
  }
  return (
    <figure
      ref={figure}
      className="kanorio-embed"
      data-embed-type={embedType}
      style={{ margin: "1.5em auto", maxWidth: 550 }}
      // The platform's script replaces this markup with the post; React never re-renders it
      dangerouslySetInnerHTML={{ __html: postMarkup(embedType, url, id) }}
    />
  );
}
