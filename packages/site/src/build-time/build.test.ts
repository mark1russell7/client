import { readFile } from "node:fs/promises";
import { describe, it, expect } from "vitest";
import { colorTokens, headTags, pageHtml, PRERENDERED_ATTRIBUTE, prerenderMode } from "@mark1russell7/site-pages";
import { PRERENDERED_ATTRIBUTE as APP_PRERENDERED_ATTRIBUTE } from "../lib/readiness";
import { SITE_URL, type PageMeta } from "../lib/seo";
import { llmsTxt } from "./llms";
import { ogCard, ogImageAlt } from "./og-image";
import { prerenderDefault } from "./prerender-default";
import { siteFacts, siteHeadOptions, STATIC_SITE } from "./static-routes";

const site = siteFacts({ version: "1.0.0", author: "A. Author <author@example.com> (https://example.com/author)" }, "https://example.github.io/client");

const home: PageMeta = { path: "", title: "Typed procedures | client", heading: "Typed procedures", description: "The home <page>.", section: "" };
const procedure: PageMeta = {
  path: "catalog/git.status",
  title: "git.status: Get git status | client",
  heading: "git.status: Get git status",
  description: "Get git status.",
  section: "Procedures",
};
const routes = [home, procedure];
const TEMPLATE = `<html><head><title>Old</title><meta name="description" content="old" /></head><body><div id="root"></div></body></html>`;

function jsonLd(tags: string): { "@graph": Array<Record<string, unknown>> } {
  return JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(tags)?.[1] ?? "{}");
}

describe("the facts of the site", () => {
  it("takes the URL from SITE_URL, and the version and the name of the author from the package of the library", () => {
    expect(site).toMatchObject({ url: "https://example.github.io/client/", name: "client", libraryName: "@procedures/client", version: "1.0.0", author: "A. Author" });
    expect(siteFacts({}, undefined)).toMatchObject({ url: SITE_URL, license: "MIT" });
    expect(siteFacts({}, undefined).author).toBeUndefined();
  });
});

describe("the head of a page", () => {
  it("gives the canonical URL with a slash at the end, the image, the section and the breadcrumbs of the section", () => {
    const tags = headTags(procedure, routes, site, siteHeadOptions(true));
    expect(tags).toContain('<link rel="canonical" href="https://example.github.io/client/catalog/git.status/" />');
    expect(tags).toContain('<meta property="og:image" content="https://example.github.io/client/og/catalog/git.status.png" />');
    expect(tags).toContain('<meta property="og:image:alt" content="git.status: Get git status, a page of the client site. A program of procedure calls as a tree on graph paper." />');
    expect(tags).toContain('<meta property="article:section" content="Procedures" />');
    expect(tags).toContain('<meta name="twitter:card" content="summary_large_image" />');
    const graph = jsonLd(tags)["@graph"];
    expect(graph.map((node) => node["@type"])).toEqual(["TechArticle", "BreadcrumbList"]);
    const crumbs = graph[1]?.["itemListElement"] as Array<{ name: string; item: string }>;
    expect(crumbs.map((crumb) => crumb.name)).toEqual(["client", "Procedures", "git.status: Get git status"]);
    expect(crumbs[1]?.item).toBe("https://example.github.io/client/catalog/");
  });

  it("gives the library its platforms and its author on the home page", () => {
    const library = jsonLd(headTags(home, routes, site, siteHeadOptions(true)))["@graph"][1];
    expect(library).toMatchObject({ name: "@procedures/client", alternateName: "client", runtimePlatform: ["Node.js", "Web browsers"], author: { "@type": "Person", name: "A. Author" } });
  });

  it("names no image when the build makes no images", () => {
    const tags = headTags(procedure, routes, site, siteHeadOptions(false));
    expect(tags).not.toContain("og:image");
    expect(tags).toContain('<meta name="twitter:card" content="summary" />');
  });
});

describe("the options of the static site", () => {
  it("takes the prerender mode of the computer or of CI, and SITE_PRERENDER can turn it off or make it necessary", () => {
    expect(STATIC_SITE.prerenderFallback).toBe(prerenderDefault(process.env));
    expect(prerenderMode("0", STATIC_SITE.prerenderFallback)).toBe("off");
    expect(prerenderMode("1", STATIC_SITE.prerenderFallback)).toBe("on");
  });

  it("opens each page at its URL with a slash at the end, and stops the build when a page has another title", () => {
    expect(STATIC_SITE.trailingSlash).toBe(true);
    expect(STATIC_SITE.prerender).toMatchObject({ loadingSelector: "[data-loading]", titleMismatch: "fail", pagePerRoute: false });
  });

  it("hides the theme button of a prerendered page until the app shows its own HTML", () => {
    const html = pageHtml(TEMPLATE, { route: procedure, head: "<!-- head -->", snapshot: { body: "<h1>git.status</h1>", links: [], colorAttributes: [] } }, STATIC_SITE.page);
    expect(html).toContain(":root[data-theme] [data-prerendered] .theme-toggle{visibility:hidden}");
    expect(html).toContain('<div id="root" data-prerendered="catalog/git.status"><h1>git.status</h1></div>');
  });

  // The app finds the HTML of the build through this attribute (refer to `lib/prerender-handoff.ts`).
  it("marks a prerendered page with the attribute that the app reads", () => {
    expect(APP_PRERENDERED_ATTRIBUTE).toBe(PRERENDERED_ATTRIBUTE);
  });

  it("finds the accent color of styles/tokens.css, so the prerendered HTML follows the dark theme", async () => {
    const tokens = colorTokens(await readFile(new URL("../styles/tokens.css", import.meta.url), "utf8"));
    expect(tokens).toContainEqual(["#2346c4", "--color-accent"]);
  });
});

describe("the Open Graph image", () => {
  it("gives the card of a page its section and the address of the site", () => {
    expect(ogCard(procedure, site)).toEqual({ eyebrow: "Procedures", title: "git.status: Get git status", description: "Get git status.", siteName: "client", address: "example.github.io/client" });
    expect(ogCard(home, site).eyebrow).toBe("TypeScript library · MIT license");
    expect(ogCard({ ...procedure, path: "architecture/client-git", heading: "@procedures/git" }, site)).toMatchObject({ eyebrow: "Architecture / package", title: "@procedures/\u200bgit" });
  });

  it("describes the image of the home page and of each other page", () => {
    expect(ogImageAlt(home, site)).toBe("client: Typed procedures. A program of procedure calls as a tree on graph paper.");
    expect(ogImageAlt(procedure, site)).toBe("git.status: Get git status, a page of the client site. A program of procedure calls as a tree on graph paper.");
  });
});

describe("the files for crawlers", () => {
  it("links each page in llms.txt", () => {
    const text = llmsTxt([home, procedure, { ...procedure, path: "lab", heading: "Lab", section: "Lab" }], site);
    expect(text).toContain("# @procedures/client");
    expect(text).toContain("- [Lab](https://example.github.io/client/lab/)");
    expect(text).toContain("## Procedures\n\n- [git.status: Get git status](https://example.github.io/client/catalog/git.status/): Get git status.");
  });
});
