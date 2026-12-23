/**
 * The tests of the procedures of `@procedures/crawler`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "polite-crawler";
import * as api from "polite-crawler/api";
import * as classify from "polite-crawler/classify";
import * as hours from "polite-crawler/hours";
import * as html from "polite-crawler/html";
import * as pinned from "polite-crawler/pinned";
import * as politeness from "polite-crawler/politeness";
import * as robots from "polite-crawler/robots";
import * as signals from "polite-crawler/signals";
import * as text from "polite-crawler/text";
import * as urls from "polite-crawler/urls";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crawlerManifest, crawlerApiManifest, crawlerClassifyManifest, crawlerHoursManifest, crawlerHtmlManifest, crawlerPinnedManifest, crawlerPolitenessManifest, crawlerRobotsManifest, crawlerSignalsManifest, crawlerTextManifest, crawlerUrlsManifest, crawlerModule } from "./module.js";

const registry = createRegistry(crawlerModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["crawler", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`crawler: ${name}`), numRuns });

describe("the generated procedures of polite-crawler", () => {
  it("decides on each path as the home decides", async () => {
    const line = fc.record({ field: fc.constantFrom("Allow", "Disallow"), path: fc.stringMatching(/^\/[a-c]{0,3}[*]?[a-c]{0,2}[$]?$/) });
    const answers = new Set<boolean>();
    await fc.assert(
      fc.asyncProperty(fc.array(line, { maxLength: 6 }), fc.stringMatching(/^\/[a-c]{0,5}$/), async (lines, path) => {
        const text = ["User-agent: *", ...lines.map(({ field, path: rule }) => `${field}: ${rule}`)].join("\n");
        const rules = await call<robots.Robots>("robots.parseRobots", { input: text });
        expect(rules).toEqual(json(robots.parseRobots(text)));
        const decision = await call<robots.RobotsDecision>("robots.decide", { robots: rules, tokens: ["test-agent"], pathAndQuery: path });
        expect(decision).toEqual(json(robots.decide(robots.parseRobots(text), ["test-agent"], path)));
        answers.add(decision.allowed);
      }),
      params("decide"),
    );
    expect([...answers].toSorted()).toEqual([false, true]);
  });

  it("reads the hours of a text as the home reads them", async () => {
    const hour = fc.integer({ min: 1, max: 11 });
    const days = fc.constantFrom("Mon-Fri", "Sat", "Sunday", "Daily", "Mon, Wed");
    await fc.assert(
      fc.asyncProperty(days, hour, hour, async (day, open, close) => {
        const text = `${day} ${open} am - ${close} pm`;
        const read = await call<object>("hours.fromText", { text });
        expect(read).toEqual(json(hours.fromText(text)));
      }),
      params("fromText"),
    );
  });

  it("gives one address for the forms of a URL", async () => {
    await fc.assert(
      fc.asyncProperty(fc.webUrl({ withQueryParameters: true, withFragments: true }), async (url) => {
        const canonical = await call<string>("urls.canonicalUrl", { value: url });
        expect(canonical).toBe(urls.canonicalUrl(url));
        expect(await call("urls.canonicalUrl", { value: canonical })).toBe(canonical);
      }),
      params("canonicalUrl"),
    );
  });

  it("draws the wait of a retry with a sub-program", async () => {
    const random = { $proc: ["crawler", "durationMs"], input: { duration: 0.5 }, $when: "$never" };
    expect(await call("politeness.backoffMs", { attempt: 3, baseMs: 1000, capMs: 60_000, random })).toBe(politeness.backoffMs(3, 1000, 60_000, () => 0.5));
  });

  it("reads a page, its data and its signals", async () => {
    const body = '<html lang="en"><head><title>Shop</title><meta name="tdm-reservation" content="1"><script type="application/ld+json">{"@type":"Store","name":"Shop"}</script></head><body><p>Open today</p></body></html>';
    const read = await call<html.PageExtract>("html.extractPage", { html: body, pageUrl: "https://example.org/" });
    expect(read).toEqual(json(html.extractPage(body, "https://example.org/")));
    expect(read).toMatchObject({ title: "Shop" });
    expect(await call("signals.metaSignals", { html: body })).toEqual(signals.metaSignals(body));
    expect(await call("text.decodeBody", { bytes: [72, 105], contentType: "text/plain" })).toBe(text.decodeBody(new Uint8Array([72, 105]), "text/plain"));
    expect(await call("pinned.sha256Of", { bytes: [72, 105] })).toBe(pinned.sha256Of(new Uint8Array([72, 105])));
    expect(await call("classify.parseRetryAfter", { value: "120", now: 0 })).toBe(classify.parseRetryAfter("120", 0));
    expect(await call("api.isTextType", { contentType: "text/html; charset=latin1" })).toBe(api.isTextType("text/html; charset=latin1"));
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("urls.canonicalUrl", { value: 7 })).rejects.toThrow();
    await expect(call("durationMs", { duration: "a week" })).rejects.toThrow();
  });
});

describe("the coverage of the home", () => {
  it("has a procedure or an exemption for each function of each entry", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[crawlerManifest, home], [crawlerApiManifest, api], [crawlerClassifyManifest, classify], [crawlerHoursManifest, hours], [crawlerHtmlManifest, html], [crawlerPinnedManifest, pinned], [crawlerPolitenessManifest, politeness], [crawlerRobotsManifest, robots], [crawlerSignalsManifest, signals], [crawlerTextManifest, text], [crawlerUrlsManifest, urls]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["crawler", "locate"];
  const NAME = PATH.join(".");
  const INPUT = { text: SECRET, quote: SECRET };
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives a client span and a server span, with no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual(json(home.locate(SECRET, SECRET)));
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === NAME);
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe(NAME);
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
