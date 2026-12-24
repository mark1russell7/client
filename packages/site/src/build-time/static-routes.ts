/// <reference types="node" />
/**
 * The static pages of the site and the options of the static site plugin of `@mark1russell7/site-pages`. After the
 * build, the plugin writes these files:
 *
 * - An HTML file for each page (refer to `lib/seo.ts`), with the head tags of the page and, from Chromium, the full
 *   HTML of the page. Search engines and link previews read it with no JavaScript. The app replaces it with no
 *   flash (refer to `lib/prerender-handoff.ts`).
 * - `404.html`: the app with an empty root element. For any other path, GitHub Pages serves this file, and the
 *   router shows the page.
 * - An Open Graph image for each page, in `og/`.
 * - `sitemap.xml` and `llms.txt`.
 *
 * `SITE_URL` sets the absolute URL of the site. `SITE_PRERENDER=0` builds without Chromium (no page HTML and no
 * images). `SITE_PRERENDER=1` makes Chromium necessary, and the site config of CI sets it. Without the variable, a build on a
 * computer prerenders when Chromium starts, and warns when it does not. A build in CI does not prerender (`prerenderDefault`).
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  colorTokens,
  headTags,
  ogImageFile,
  resolveSiteUrl,
  siteFonts,
  type HeadOptions,
  type PrerenderBrowser,
  type SiteFacts,
  type StaticSiteBuild,
  type StaticSiteOptions,
  type StaticSitePages,
} from "@mark1russell7/site-pages";
import { errorMessage } from "@mark1russell7/text";
import { allProcedures } from "../data/all-procedures";
import { packages } from "../data/packages";
import { build } from "../data/site";
import { docs } from "../data/docs";
import { LOADING_SELECTOR } from "../lib/readiness";
import { LIBRARY_NAME, REPOSITORY_URL, SITE_NAME, SITE_TAGLINE, SITE_URL, registerDocDescriptions, staticPages } from "../lib/seo";
import { llmsTxt } from "./llms";
import { ogCard, ogImageAlt, ogImageHtml } from "./og-image";
import { prerenderDefault } from "./prerender-default";

/** The fields of `packages/client/package.json` that the site reads. */
export interface LibraryPackage {
  version?: string;
  /** The author in the npm form `Name <email> (url)`. */
  author?: string;
}

/** The facts of the site and the library. `SITE_URL` sets the absolute URL of the site. */
export function siteFacts(library: LibraryPackage, siteUrl: string | undefined): SiteFacts {
  // The structured data gives the name of the author only, with no email address and no URL.
  const author = library.author?.replace(/\s*[<(].*$/, "").trim();
  return {
    url: resolveSiteUrl(siteUrl, SITE_URL),
    name: SITE_NAME,
    libraryName: LIBRARY_NAME,
    softwareDescription: `${SITE_TAGLINE}. One procedure registry for your code, a CLI, HTTP, WebSocket and the MCP tools of Claude Code, with streaming, middleware and a visual composer.`,
    repository: REPOSITORY_URL,
    license: "MIT",
    ...(library.version === undefined ? {} : { version: library.version }),
    ...(author === undefined || author === "" ? {} : { author }),
    keywords: ["typescript", "rpc", "procedures", "json", "mcp", "model context protocol", "claude code", "cli", "websocket", "streaming", "middleware", "workflow"],
  };
}

/**
 * The options of the head tags. `images` is false when the build makes no Open Graph images. The library operates in
 * Node.js and in browsers. The URL of each page except the home page has a slash at the end, as the links of the app.
 * The breadcrumbs are the home page, the section and the page.
 */
export function siteHeadOptions(images: boolean): HeadOptions {
  return { images, imageAlt: ogImageAlt, runtimePlatforms: ["Node.js", "Web browsers"], trailingSlash: true, breadcrumbs: "section" };
}

async function launchChromium(): Promise<PrerenderBrowser & { close(): Promise<unknown> }> {
  const { chromium } = await import("@playwright/test");
  const { launchChromium: launchBrowser } = await import("@procedures/browser");
  try {
    return await launchBrowser(chromium);
  } catch (error) {
    throw new Error(
      [
        "The site build renders each page in Chromium, but Chromium did not start.",
        'Install it with "pnpm --filter @procedures/site exec playwright install chromium", or set SITE_PRERENDER=0 to build without prerendered pages.',
        errorMessage(error),
      ].join("\n"),
    );
  }
}

/** This function gives the facts, the pages, the color tokens, the head tags and the Open Graph images of one build. */
async function sitePages(output: StaticSiteBuild): Promise<StaticSitePages> {
  const library = JSON.parse(await readFile(path.resolve(output.root, "..", "client", "package.json"), "utf8")) as LibraryPackage;
  const site = siteFacts(library, output.env["SITE_URL"]);
  // The head tags of the docs pages get their real descriptions (the main bundle has none)
  registerDocDescriptions(docs.map((doc) => [doc.slug, doc.description] as const));
  const routes = staticPages({ procedures: allProcedures, packages });
  const tokens = colorTokens(await readFile(path.join(output.root, "src", "styles", "tokens.css"), "utf8"));
  return {
    site,
    routes,
    tokens,
    head: (route, { images }) => headTags(route, routes, site, siteHeadOptions(images)),
    images: async () => ({
      page: ogImageHtml(await siteFonts(output.root)),
      jobs: routes.map((route) => ({ file: ogImageFile(route), card: ogCard(route, site) })),
    }),
  };
}

/** The options of the static site plugin. */
export const STATIC_SITE: StaticSiteOptions = {
  name: "client-site:static-site",
  pages: sitePages,
  launch: launchChromium,
  prerenderFallback: prerenderDefault(process.env),
  prerender: {
    loadingSelector: LOADING_SELECTOR,
    // A page with another title than its route stops the build.
    titleMismatch: "fail",
    // Each worker opens one page and renders its routes in it, one after the other.
    pagePerRoute: false,
  },
  trailingSlash: true,
  // The HTML of the theme button shows the system theme. A prerendered page hides it until the app shows its own HTML.
  page: { themeToggle: ".theme-toggle" },
  sitemap: { lastModified: build.date ?? undefined },
  done: (result) => result.write("llms.txt", llmsTxt(result.routes, result.site)),
};
