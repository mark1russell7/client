/**
 * The tests of the procedures that take the handle of a crawler: the fetch, the store, the search,
 * the citation, the limits, the refusals and the spans. A scripted server of this host gives each
 * answer, so no test uses the network. A test clock moves at each rest, so no test waits.
 */

import { mkdtemp, readdir, readlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startScriptedServer, type ScriptedReply, type ScriptedServer } from "@mark1russell7/rigor-testkit/http";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, HandleScope, invokePath, isHandleRef, outputValue, tracingInterceptor, type HandleRef, type ProcedureModule } from "@procedures/client";
import { openCrawler } from "polite-crawler";
import { afterEach, describe, expect, it, onTestFinished } from "vitest";
import { createCrawlerModule, crawlerModule, CRAWLER_HANDLE } from "./module.js";

const page = (title: string, text: string, links: readonly string[] = []): ScriptedReply => ({
  fields: { "content-type": "text/html; charset=utf-8" },
  body: `<!doctype html><html lang="en"><head><title>${title}</title></head><body><main><h1>${title}</h1><p>${text}</p>${links.map((href) => `<a href="${href}">${href}</a>`).join(" ")}</main></body></html>`,
});
const robots = (body: string, path = "/robots.txt") => ({ path, replies: [{ fields: { "content-type": "text/plain" }, body }] });
const LONG = "The reading room opens at nine and closes at five on each working day of the week. ".repeat(4);

/** A clock that moves at each rest, so a pace needs no true time. */
function testClock() {
  let moved = 0;
  const now = () => Date.now() + moved;
  return { now, sleep: async (ms: number) => void (moved += ms), move: (ms: number) => void (moved += ms) };
}

/** This function gives the files below a folder that this process has open. Only Linux shows them, so another system gives none. */
async function openFilesIn(dir: string): Promise<string[]> {
  if (process.platform !== "linux") return [];
  const links = (await readdir("/proc/self/fd")).map((fd) => readlink(`/proc/self/fd/${fd}`).catch(() => ""));
  return (await Promise.all(links)).filter((path) => path.startsWith(`${dir}/`));
}

/**
 * This function makes a folder for one test. Windows does not remove a file that is open (`EBUSY`), and Linux does. Thus
 * an open file fails the test on Linux too.
 */
async function folder(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "procedures-crawler-"));
  onTestFinished(async () => {
    const open = await openFilesIn(dir);
    await rm(dir, { recursive: true, force: true });
    expect(open, "a crawler is open at the removal of its folder").toEqual([]);
  });
  return dir;
}

/** The handle scopes of the test. Vitest starts `afterEach` before each `onTestFinished`, so a crawler closes before its folder goes. */
const scopes: HandleScope[] = [];
afterEach(async () => void (await Promise.all(scopes.splice(0).map((scope) => scope.end()))));

/** This function gives a caller of the procedures of a module, in one handle scope. */
function callerOf(module: ProcedureModule) {
  const registry = createRegistry(module);
  const handles = new HandleScope();
  scopes.push(handles);
  const call = async (name: string, input: object, signal?: AbortSignal): Promise<Record<string, any>> => {
    const path = ["crawler", name];
    return (await outputValue(await invokePath(path, input, { registry, handles, signal, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), path)) as Record<string, any>;
  };
  return { call, handles };
}

/** This function opens a crawler over a scripted site, with private addresses permitted for the test. */
async function site(routes: Readonly<Record<string, readonly ScriptedReply[]>>, port = 0) {
  const dir = await folder();
  const server: ScriptedServer = await startScriptedServer({
    listen: { port },
    routes: [robots("User-agent: *\nDisallow: /private\n"), ...Object.entries(routes).map(([path, replies]) => ({ path, replies }))],
    unmatched: { status: 404, fields: { "content-type": "text/html" }, body: "<p>Not found</p>" },
  });
  onTestFinished(() => server.close());
  const clock = testClock();
  const { call, handles } = callerOf(createCrawlerModule({ open: (options) => openCrawler({ ...options, clock, egress: { allowPrivate: true } }) }));
  const crawler = (await call("open", { dir, contact: "ops@example.org" })) as unknown as HandleRef;
  const paths = () => server.requests.map(({ target }) => target);
  return { call, handles, crawler, clock, paths, server, at: (path: string) => server.url.replace(/\/$/, "") + path };
}

describe("crawler.open", () => {
  it("gives a handle of the crawler, and the close of the handle closes the crawler", async () => {
    let closed = 0;
    const { call, handles } = callerOf(
      createCrawlerModule({
        open: (options) => {
          const crawler = openCrawler(options);
          return Object.assign(Object.create(crawler) as typeof crawler, { close: async () => { closed += 1; await crawler.close(); } });
        },
      }),
    );
    const crawler = await call("open", { dir: await folder() });
    expect(isHandleRef(crawler)).toBe(true);
    expect(await call("find", { crawler, q: "anything" })).toEqual({ hits: [], snippets: [] });
    await handles.close(crawler as unknown as HandleRef);
    expect(closed).toBe(1);
    await expect(call("find", { crawler, q: "anything" })).rejects.toThrow();
  });

  it("gives the folder, the contact and the use of the browser to the function of the host", async () => {
    const seen: object[] = [];
    const { call } = callerOf(createCrawlerModule({ open: ({ onEvent: _, ...options }) => (seen.push(options), openCrawler(options)) }));
    const [first, second] = [await folder(), await folder()];
    await call("open", { dir: first, contact: "ops@example.org" });
    await call("open", { dir: second, render: true });
    expect(seen).toEqual([{ dir: first, contact: "ops@example.org", renderer: false }, { dir: second }]);
  });

  it("refuses the address of the own host with the defaults, and sends nothing", async () => {
    const server = await startScriptedServer({ routes: [robots("User-agent: *\nAllow: /\n"), { path: "/", replies: [page("Inside", LONG)] }] });
    onTestFinished(() => server.close());
    const { call } = callerOf(crawlerModule);
    const crawler = await call("open", { dir: await folder() });
    const result = await call("fetch", { crawler, url: server.url }).catch((error: unknown) => ({ refused: String(error) }));
    expect(result).not.toMatchObject({ outcome: "ok" });
    expect(server.requests).toEqual([]);
  });
});

describe("crawler.fetch and the store", () => {
  it("fetches a page one time, and reads, finds and cites it with no more requests", async () => {
    const { call, crawler, paths, at } = await site({ "/hours": [page("Opening hours", LONG, ["/more"])] });
    const url = at("/hours");
    const first = await call("fetch", { crawler, url });
    expect(first).toMatchObject({ outcome: "ok", status: 200, title: "Opening hours", from_cache: false, held_back: false, links: 1 });
    expect(await call("fetch", { crawler, url })).toMatchObject({ doc: first["doc"], capture: first["capture"], from_cache: true });
    expect(paths()).toEqual(["/robots.txt", "/hours"]);

    const read = await call("read", { crawler, doc: first["doc"], from: 0, length: 40 });
    expect(read["text"]).toHaveLength(40);
    expect(read).toMatchObject({ doc: first["doc"], capture: first["capture"], title: "Opening hours", from: 0, to: 40 });

    const found = await call("find", { crawler, q: "reading room" });
    expect(found["hits"]).toMatchObject([{ doc: first["doc"], capture: first["capture"] }]);
    expect(found["snippets"]).toMatchObject([{ text: expect.stringContaining("Opening hours"), source: { capture: first["capture"] } }]);
    expect(await call("find", { crawler, q: "reading room", kind: "pdf" })).toEqual({ hits: [], snippets: [] });

    expect(await call("verify", { crawler, doc: first["doc"], quote: "closes at five" })).toMatchObject({ found: true, count: 4, capture: first["capture"], stale: false });
    expect(await call("verify", { crawler, doc: first["doc"], quote: "closes at six" })).toMatchObject({ found: false, count: 0, start: null, excerpt: "" });
    expect(paths()).toHaveLength(2);
  });

  it("keeps each version, and compares two of them", async () => {
    const { call, crawler, clock, at } = await site({ "/news": [page("News", `${LONG} The price is ten.`), page("News", `${LONG} The price is twelve.`)] });
    const url = at("/news");
    const old = await call("fetch", { crawler, url });
    clock.move(60_000);
    const next = await call("fetch", { crawler, url, maxAge: "0s" });
    const { versions } = await call("versions", { crawler, doc: old["doc"] });
    expect(versions.map(({ capture }: { capture: string }) => capture)).toEqual([next["capture"], old["capture"]]);
    expect((await call("versions", { crawler, doc: old["doc"], limit: 1 }))["versions"]).toHaveLength(1);
    const diff = await call("diff", { crawler, doc: old["doc"] });
    expect(diff).toMatchObject({ same: false, from: old["capture"], to: next["capture"], truncated: false });
    expect(diff["diff"]).toContain("twelve");
    expect((await call("read", { crawler, doc: old["doc"], capture: old["capture"] }))["text"]).toContain("ten");
  });

  it("obeys robots.txt, and gives the refusal as data", async () => {
    const { call, crawler, paths, at } = await site({ "/private": [page("Private", LONG)] });
    const result = await call("fetch", { crawler, url: at("/private") });
    expect(result["outcome"]).not.toBe("ok");
    expect(result["note"]).toBeTruthy();
    expect(paths()).toEqual(["/robots.txt"]);
  });

  it("holds back a page that asked not to be AI input", async () => {
    const { call, crawler, at } = await site({ "/closed": [{ ...page("Closed", LONG), fields: { "content-type": "text/html", "content-signal": "ai-input=no" } }] });
    const result = await call("fetch", { crawler, url: at("/closed") });
    expect(result["held_back"]).toBe(true);
    expect(await call("read", { crawler, doc: result["doc"] })).toMatchObject({ held_back: true, text: "" });
    expect(JSON.stringify(await call("find", { crawler, q: "reading room" }))).not.toContain("opens at nine");
  });

  it("gives an error for a document that the crawler does not have", async () => {
    const { call, crawler } = await site({});
    for (const name of ["read", "diff"]) await expect(call(name, { crawler, doc: "https://example.org/none" })).rejects.toThrow(/example\.org\/none/);
  });

  it("refuses an address that is not of the web, and an input that is not in the schema", async () => {
    const { call, crawler, paths } = await site({});
    await expect(call("fetch", { crawler, url: "file:///etc/hosts" })).rejects.toThrow();
    await expect(call("find", { crawler, q: "a", limit: 0 })).rejects.toThrow();
    await expect(call("fetch", { crawler: { handle: "none" }, url: "https://example.org/" })).rejects.toThrow();
    expect(paths()).toEqual([]);
  });
});

describe("crawler.crawl and crawler.discover", () => {
  const pages = { "/": [page("Home", LONG, ["/a", "/b"])], "/a": [page("A", LONG, ["/c"])], "/b": [page("B", LONG)], "/c": [page("C", LONG)] };

  it("stops at the limit of pages and at the limit of depth", async () => {
    const two = await site(pages);
    const short = await two.call("crawl", { crawler: two.crawler, seeds: [two.at("/")], maxPages: 2 });
    expect(short["pages"]).toHaveLength(2);
    const near = await site(pages);
    const all = await near.call("crawl", { crawler: near.crawler, seeds: [near.at("/")], maxDepth: 1 });
    expect(all["pages"].map(({ url, depth }: { url: string; depth: number }) => [new URL(url).pathname, depth])).toEqual([["/", 0], ["/a", 1], ["/b", 1]]);
    expect(all["pages"][0]).not.toHaveProperty("title");
    expect(near.paths()).not.toContain("/c");
  });

  it("finds the pages of a sitemap, and leaves out a path that robots.txt closes", async () => {
    // The addresses of a sitemap hold the port, so the test takes a free one before the site starts
    const probe = await startScriptedServer({ routes: [robots("")] });
    const { port, url } = probe;
    await probe.close();
    const map = (urls: readonly string[]) => `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((url) => `<url><loc>${url}</loc></url>`).join("")}</urlset>`;
    const addresses = ["/a", "/private/b", "/c"].map((path) => new URL(path, url).href);
    const { call, crawler, paths } = await site({ "/sitemap.xml": [{ fields: { "content-type": "application/xml" }, body: map(addresses) }] }, port);
    const result = await call("discover", { crawler, site: url });
    expect(result["site"]).toBe(new URL(url).origin);
    expect(result["urls"].map((entry: { url: string }) => entry.url).toSorted()).toEqual([addresses[0], addresses[2]]);
    expect(paths()).toContain("/sitemap.xml");
    expect((await call("discover", { crawler, site: url, maxUrls: 1 }))["urls"]).toHaveLength(1);
  });
});

it("gives the signal of the call to the crawler", async () => {
  const controller = new AbortController();
  let aborted: boolean | undefined;
  const { call } = callerOf(
    createCrawlerModule({
      open: (options) => {
        const crawler = openCrawler(options);
        const fetch: typeof crawler.fetch = async (_url, given) => {
          controller.abort();
          aborted = given?.signal?.aborted;
          throw new Error("The test stops here");
        };
        return Object.assign(Object.create(crawler) as typeof crawler, { fetch, close: () => crawler.close() });
      },
    }),
  );
  const crawler = await call("open", { dir: await folder(), contact: "ops@example.org" });
  await expect(call("fetch", { crawler, url: "https://example.org/" }, controller.signal)).rejects.toThrow();
  expect(aborted).toBe(true);
});

describe("the telemetry of a crawler", () => {
  it("gives the outcome as the error type of a request that got no answer", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const { call, crawler, at, server } = await site({ "/hours": [page("Opening hours", LONG)] });
      await call("fetch", { crawler, url: at("/hours") });
      await server.close();
      await call("fetch", { crawler, url: at("/late") }).catch(() => undefined);
      const span = (await capture.spans()).filter((one) => one.instrumentationScope.name === "@procedures/crawler").at(-1)!;
      expect(span.name).toBe("GET /late");
      expect(span.attributes["http.response.status_code"]).toBe(0);
      expect(span.attributes["error.type"]).toBe(span.attributes["crawler.outcome"]);
      expect(span.status.code).toBe(SpanStatusCode.ERROR);
    } finally {
      unregister();
    }
  });

  it("gives a client span for each request below the span of the call, with no query and no text of the page", async () => {
    const manager = new AsyncLocalStorageContextManager().enable();
    context.setGlobalContextManager(manager);
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const { call, crawler, at } = await site({ "/hours?q=secret-word": [page("Opening hours", LONG)] });
      await call("fetch", { crawler, url: at("/hours?q=secret-word") });
      await call("fetch", { crawler, url: at("/none") });
      const all = await capture.spans();
      const requests = all.filter((span) => span.instrumentationScope.name === "@procedures/crawler");
      expect(requests.map(({ name, kind }) => ({ name, kind }))).toEqual(["/robots.txt", "/hours", "/none"].map((path) => ({ name: `GET ${path}`, kind: SpanKind.CLIENT })));
      expect(requests[1]!.attributes).toEqual({ "http.request.method": "GET", "server.address": "127.0.0.1", "http.response.status_code": 200, "crawler.outcome": "ok" });
      expect(requests[2]!.attributes).toMatchObject({ "http.response.status_code": 404, "error.type": "404" });
      expect(requests.map(({ status }) => status.code)).toEqual([SpanStatusCode.UNSET, SpanStatusCode.UNSET, SpanStatusCode.ERROR]);
      const calls = all.filter((span) => span.name.includes("fetch") && span.instrumentationScope.name !== "@procedures/crawler");
      expect(calls).toHaveLength(2);
      expect(requests.map((span) => span.parentSpanContext?.spanId)).toEqual([0, 0, 1].map((index) => calls[index]!.spanContext().spanId));
      for (const span of all) expect(JSON.stringify([span.name, span.attributes, span.events, span.status])).not.toMatch(/secret-word|reading room/);
    } finally {
      unregister();
      context.disable();
    }
  });
});

it("names the kind of the handle", () => {
  expect(CRAWLER_HANDLE).toBe("polite-crawler#HybridCrawler");
});
