/**
 * The limits of a request: the time limit of the full call, the fault of a host and the choice of a caller, the limit of a body, the pages
 * that repeat, the reason of a server in an error, and the telemetry of each procedure that uses the network.
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { SpanKind } from "@opentelemetry/api";
import { faultPlan, type Fault } from "@mark1russell7/rigor-chaos";
import { startFaultProxy, type FaultProxy } from "@mark1russell7/rigor-proxy";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import type { Exchange, Pace } from "polite-crawler/api";
import { HostScheduler } from "polite-crawler/politeness";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_REASON } from "./answer-error.js";
import { createGeoModule } from "./module.js";
import { createGeoPace, geoSend, type GeoFetch } from "./polite.js";
import type { GeoProceduresOptions } from "./procedures.js";
import { GEO_DURATION_METRIC, GEO_FAILURE_EVENT, GEO_REQUEST_METRIC, GEO_WAIT_METRIC } from "./telemetry.js";

const userAgent = "test-app/1.0 (test@example.org)";
const box = { west: 0, south: 0, east: 0.01, north: 0.01 };
const layerUrl = "https://maps.example/arcgis/rest/services/Zones/FeatureServer/0";
const itemsUrl = "https://maps.example/collections/lakes/items";
const exchange: Exchange = { method: "GET", url: "https://maps.example/a", headers: { "user-agent": userAgent }, body: null };
const aMap = { source: "Test server", what: "a map", exchange };

/** A pace on a test clock: each rest moves the clock, and no test waits. `rests` has the length of each rest. */
function testPace(): { readonly pace: Pace; readonly rests: number[]; readonly advance: (ms: number) => void } {
  let time = 1_000_000;
  const rests: number[] = [];
  const clock = { now: () => time, sleep: async (ms: number) => void (rests.push(ms), (time += ms)) };
  return { pace: { scheduler: new HostScheduler(clock, 4), now: clock.now }, rests, advance: (ms) => void (time += ms) };
}

/** A fetch with one answer for each request, or the answer of a function of the number of the request. */
function answers(body: unknown | ((request: number) => unknown), status = 200, headers: Record<string, string> = {}) {
  const urls: string[] = [];
  const fetch: GeoFetch = async (url, init) => {
    new Headers(init.headers); // The global fetch throws for a bad header too
    urls.push(url);
    const value = typeof body === "function" ? (body as (request: number) => unknown)(urls.length) : body;
    return new Response(typeof value === "string" ? value : JSON.stringify(value), { status, headers });
  };
  return { fetch, urls };
}

/** A fetch that gives no answer before its signal stops it. */
const silent: GeoFetch = (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error), { once: true }));

async function call(name: string, input: unknown, options: GeoProceduresOptions): Promise<unknown> {
  const path = ["geo", name];
  return outputValue(await invokePath(path, input, { registry: createRegistry(createGeoModule(options)) }), path);
}

afterEach(() => {
  vi.useRealTimers();
});

describe("the pages of a layer", () => {
  const feature = (id: number | undefined, lon = 0) => ({ type: "Feature", ...(id === undefined ? {} : { id }), geometry: { type: "Point", coordinates: [lon, 0] }, properties: {} });

  it.each([
    ["with ids", [feature(1), feature(2)]],
    ["with no ids", [feature(undefined), feature(undefined, 1)]],
  ])("stop with an error when the layer gives the same page for each offset, %s", async (_name, features) => {
    const { fetch, urls } = answers({ type: "FeatureCollection", properties: { exceededTransferLimit: true }, exceededTransferLimit: true, features });
    await expect(call("arcgisFeatures", { layerUrl, bbox: box, userAgent }, { fetch, pace: testPace().pace })).rejects.toThrow("The ArcGIS layer gave a page again");
    expect(urls).toHaveLength(2);
  });

  it("stop with an error when an OGC server gives the same items at each new link", async () => {
    const { fetch, urls } = answers((request: number) => ({ type: "FeatureCollection", features: [feature(1)], links: [{ rel: "next", href: `${itemsUrl}?page=${request + 1}` }] }));
    await expect(call("ogcFeatures", { itemsUrl, bbox: box, userAgent }, { fetch, pace: testPace().pace })).rejects.toThrow("The OGC API Features server gave a page again");
    expect(urls).toHaveLength(2);
  });

  it("can give a feature again on the other side of the antimeridian", async () => {
    const { fetch, urls } = answers({ type: "FeatureCollection", features: [feature(1)] });
    const wide = { west: 179, south: 0, east: -179, north: 1 };
    await expect(call("arcgisFeatures", { layerUrl, bbox: wide, userAgent }, { fetch, pace: testPace().pace })).resolves.toMatchObject({ requests: 2, truncated: false, collection: { features: [{ id: 1 }] } });
    expect(urls).toHaveLength(2);
  });

  it("have one time limit for the full call", async () => {
    const { pace, advance } = testPace();
    const { fetch, urls } = answers((request: number) => {
      advance(20_000);
      return { type: "FeatureCollection", exceededTransferLimit: true, features: [feature(request)] };
    });
    await expect(call("arcgisFeatures", { layerUrl, bbox: box, userAgent, timeoutMs: 50_000 }, { fetch, pace })).rejects.toThrow(/more pages after \d, and the time limit of the call ended \(50000 ms\)/);
    expect(urls.length).toBeLessThanOrEqual(3);
  });
});

describe("a fault of one caller", () => {
  it("is a bad User-Agent: geo.geocode and geo.route refuse it at the input", async () => {
    const { fetch, urls } = answers([]);
    const options = { fetch, pace: testPace().pace };
    for (const bad of ["my app\n/1.0", "karte-überall/1.0", "x".repeat(301)]) {
      await expect(call("geocode", { query: "x", userAgent: bad }, options)).rejects.toThrow(/userAgent/);
      await expect(call("route", { from: { lat: 0, lon: 0 }, to: { lat: 1, lon: 1 }, userAgent: bad }, options)).rejects.toThrow(/userAgent/);
    }
    expect(urls).toEqual([]);
  });

  it.each([{ "user-agent": "a\nb" }, { "user-agent": "überall" }, { "x y": "1" }, { accept: "\u{1F30D}" }])("is the bad header %j, and the host stays open for the other callers", async (headers) => {
    const { pace, rests } = testPace();
    const { fetch, urls } = answers({});
    for (let i = 0; i < 6; i += 1) await expect(geoSend({ fetch, pace }, { ...aMap, exchange: { ...exchange, headers }, timeoutMs: 60_000 })).rejects.toThrow(/User-Agent|header/);
    expect(rests).toEqual([]);
    await expect(geoSend({ fetch, pace }, { ...aMap, timeoutMs: 60_000 })).resolves.toMatchObject({ status: 200 });
    expect(urls).toHaveLength(1);
  });

  it("is a short time limit, and the host stays open for the other callers", async () => {
    const { pace } = testPace();
    for (let i = 0; i < 6; i += 1) await expect(geoSend({ fetch: silent, pace }, { ...aMap, timeoutMs: 5 })).rejects.toThrow("Test server gave no answer to a map: no answer in 1 s");
    await expect(geoSend({ fetch: answers({}).fetch, pace }, { ...aMap, timeoutMs: 60_000 })).resolves.toMatchObject({ status: 200 });
  });

  it("is not a host that gives no answer for a long time: the pace stops that host", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { pace } = testPace();
    for (let i = 0; i < 5; i += 1) {
      const sent = expect(geoSend({ fetch: silent, pace }, { ...aMap, timeoutMs: 600_000 })).rejects.toThrow("no answer in 600 s");
      await vi.advanceTimersByTimeAsync(600_000);
      await sent;
    }
    const { fetch, urls } = answers({});
    await expect(geoSend({ fetch, pace }, { ...aMap, timeoutMs: 60_000 })).rejects.toThrow("The client of Test server did not send a map");
    expect(urls).toEqual([]);
  });
});

describe("the time limit of the full call", () => {
  it("does not wait for a Retry-After that is longer than the time that is left, and tells it", async () => {
    const { pace, rests } = testPace();
    const { fetch, urls } = answers("busy", 503, { "retry-after": "3500" });
    await expect(call("geocode", { query: "x", userAgent, timeoutMs: 1_000 }, { fetch, pace })).rejects.toThrow("Nominatim gave 503: busy (the server asks to wait: Retry-After 3500)");
    expect(urls).toHaveLength(1);
    expect(rests.filter((ms) => ms > 1_000)).toEqual([]);
  });

  it("covers the time in the queue of the host, and the request in the queue is not sent", async () => {
    const pace = createGeoPace();
    const first = geoSend({ fetch: silent, pace }, { ...aMap, timeoutMs: 400 });
    const { fetch, urls } = answers({});
    const started = performance.now();
    await expect(geoSend({ fetch, pace }, { ...aMap, timeoutMs: 40 })).rejects.toThrow("Test server gave no answer to a map: no answer in 1 s");
    expect(performance.now() - started).toBeLessThan(350);
    await expect(first).rejects.toThrow("no answer");
    expect(urls).toEqual([]);
  });

  it("keeps the reason of a caller that stops the call", async () => {
    const caller = new AbortController();
    const reason = new Error("the page closed");
    const sent = geoSend({ fetch: silent, pace: testPace().pace, signal: caller.signal }, { ...aMap, timeoutMs: 60_000 });
    setTimeout(() => caller.abort(reason), 5);
    await expect(sent).rejects.toBe(reason);
  });
});

describe("the body of an answer", () => {
  it("stops during the read when it is above the limit", async () => {
    let pulled = 0;
    const part = new Uint8Array(1_000);
    const fetch: GeoFetch = async () =>
      new Response(new ReadableStream<Uint8Array>({ pull: (controller) => (pulled += 1) > 1_000 ? controller.close() : controller.enqueue(part) }, { highWaterMark: 0 }));
    await expect(geoSend({ fetch, pace: testPace().pace }, { ...aMap, exchange: { ...exchange, maxBytes: 10_000 }, timeoutMs: 60_000 })).rejects.toThrow("larger than the limit of 10000 bytes");
    expect(pulled).toBeLessThan(20);
  });
});

describe("the error of a refused query", () => {
  const cases: readonly (readonly [string, object, string, string])[] = [
    ["ogcFeatures", { itemsUrl, bbox: box, userAgent }, JSON.stringify({ code: "InvalidParameterValue", description: "unknown property 'nme'" }), "unknown property 'nme'"],
    ["arcgisFeatures", { layerUrl, bbox: box, userAgent }, JSON.stringify({ error: { message: "'where' is not valid" } }), "'where' is not valid"],
    ["osmFeatures", { bbox: box, selectors: [{ key: "amenity" }], userAgent }, "<html><head><title>OSM3S</title></head><body><p>Error: line 1: parse error</p></body></html>", "Error: line 1: parse error"],
    ["weatherAlerts", { lat: 39, lon: -95, userAgent }, JSON.stringify({ detail: "the point is out of bounds" }), "the point is out of bounds"],
    ["table", { points: [{ lat: 0, lon: 0 }, { lat: 1, lon: 1 }], userAgent }, JSON.stringify({ code: "TooBig", message: "Too many table coordinates" }), "Too many table coordinates"],
    ["soilAtPoint", { lat: 39, lon: -95, userAgent }, "Invalid query: near line 1", "Invalid query: near line 1"],
  ];

  it.each(cases)("has the words of the server for geo.%s, and no telemetry has them", async (name, input, body, words) => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await expect(call(name, input, { fetch: answers(body, 400).fetch, pace: testPace().pace })).rejects.toThrow(words);
      const spans = (await capture.spans()).map(({ name: span, attributes, events, status }) => ({ span, attributes, events, status }));
      const logs = (await capture.logRecords()).map(({ body: text, attributes }) => ({ text, attributes }));
      expect(spans.length).toBeGreaterThan(0);
      expect(logs.length).toBeGreaterThan(0);
      expect(JSON.stringify([spans, logs])).not.toContain(words);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("has at most 300 characters of the server", async () => {
    const failure = await call("soilAtPoint", { lat: 39, lon: -95, userAgent }, { fetch: answers("w".repeat(5_000), 400).fetch, pace: testPace().pace }).catch((error: unknown) => error);
    const text = String((failure as Error).message);
    expect(text.replace(/[^w]/g, "").length).toBeGreaterThan(200);
    expect(text.replace(/[^w]/g, "").length).toBeLessThanOrEqual(MAX_REASON);
  });

  it("has no address of the caller", async () => {
    const query = "12 Private Lane";
    const { fetch } = answers({ error: { message: `no search for ${query}` } }, 400);
    const failure = await call("geocode", { query, userAgent }, { fetch, pace: testPace().pace }).catch((error: unknown) => error);
    expect(String((failure as Error).message)).toContain("no search for");
    expect(String((failure as Error).message)).not.toContain(query);
  });
});

describe("the telemetry of the procedures that use the network", () => {
  const point = { lat: 39, lon: -95, userAgent };
  const two = { points: [{ lat: 0, lon: 0 }, { lat: 1, lon: 1 }], userAgent };
  const inputs: Readonly<Record<string, object>> = {
    geocode: { query: "x", userAgent },
    route: { from: { lat: 0, lon: 0 }, to: { lat: 1, lon: 1 } },
    osmFeatures: { bbox: box, selectors: [{ key: "amenity" }], userAgent },
    arcgisFeatures: { layerUrl, bbox: box, userAgent },
    ogcFeatures: { itemsUrl, bbox: box, userAgent },
    soilAtPoint: point,
    addressPoint: { street: "1 Test Road", zip: "66603", userAgent },
    places: { center: { lat: 0, lon: 0 }, radiusKm: 1, selectors: [{ key: "shop" }], userAgent },
    table: two,
    trip: two,
    solarAtPoint: point,
    weatherAlerts: point,
    earthquakes: point,
    archivedAlerts: point,
  };

  it("has an input for each procedure that reads the network", () => {
    const names = createGeoModule({}).procedures.filter(({ metadata }) => (metadata as { effects?: { reads?: string[] } } | undefined)?.effects?.reads?.includes("network")).map(({ path }) => path[1]);
    expect(names.sort()).toEqual(Object.keys(inputs).sort());
  });

  it.each(Object.entries(inputs))("gives the duration, the error and one CLIENT span for geo.%s", async (name, input) => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await expect(call(name, input, { fetch: answers("no", 418).fetch, pace: testPace().pace })).rejects.toThrow();
      const points = await capture.metricPoints();
      const of = (metric: string) => points.filter((each) => each.name === metric).map((each) => each.attributes);
      expect(of(GEO_DURATION_METRIC)).toEqual([expect.objectContaining({ "rpc.method": `geo.${name}`, "error.type": expect.any(String) as string })]);
      expect(of(GEO_REQUEST_METRIC)).toEqual([{ "server.address": expect.any(String) as string, "http.response.status_code": 418, "error.type": "418" }]);
      expect(of(GEO_WAIT_METRIC)).toHaveLength(1);
      const spans = await capture.spans();
      expect(spans.filter((span) => span.kind === SpanKind.CLIENT)).toHaveLength(1);
      expect(spans.filter((span) => span.name === `geo.${name}`)).toHaveLength(1);
      expect((await capture.logRecords()).filter((each) => each.eventName === GEO_FAILURE_EVENT)).toHaveLength(1);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("gives a point with no error for a call that succeeds", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await call("geocode", { query: "x", userAgent }, { fetch: answers([]).fetch, pace: testPace().pace });
      const [only, ...others] = (await capture.metricPoints()).filter((each) => each.name === GEO_DURATION_METRIC);
      expect(others).toEqual([]);
      expect(only?.attributes).toEqual({ "rpc.system.name": "procedures", "rpc.method": "geo.geocode" });
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});

describe("a server behind a network with faults", () => {
  const place = [{ lat: "1", lon: "2", display_name: "Made-up Place" }];
  const open: { server?: Server; proxy?: FaultProxy } = {};

  afterEach(async () => {
    await open.proxy?.close();
    await new Promise<void>((done) => (open.server === undefined ? done() : open.server.close(() => done())));
    delete open.proxy;
    delete open.server;
  });

  /** This function starts a server that gives one place, and a proxy with the faults in front of it. */
  async function behind(faults: readonly Fault[]): Promise<string> {
    const server = createServer((_request, response) => void response.setHeader("content-type", "application/json").end(JSON.stringify(place)));
    open.server = server;
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const plan = { ...faultPlan({ connections: 1, perConnection: 1, kinds: { cut: 1 }, within: { frame: 1 } }, 1), faults };
    open.proxy = await startFaultProxy({ target: { port: (server.address() as AddressInfo).port }, plan, protocol: "http" });
    return `http://127.0.0.1:${open.proxy.port}`;
  }
  const geocode = (baseUrl: string, timeoutMs: number) => call("geocode", { query: "x", userAgent, baseUrl, timeoutMs }, { fetch: (url, init) => fetch(url, init), pace: testPace().pace });

  it("gives the answer after a delay that is in the time limit", async () => {
    await expect(geocode(await behind([{ connection: 0, direction: "down", at: { frame: 0 }, kind: "delay", ms: 60, forMs: 1_000 }]), 5_000)).resolves.toMatchObject({ found: true });
  });

  it("stops at the time limit when the delay is longer", async () => {
    const url = await behind([{ connection: 0, direction: "down", at: { frame: 0 }, kind: "delay", ms: 3_000, forMs: 5_000 }]);
    const started = performance.now();
    await expect(geocode(url, 150)).rejects.toThrow("Nominatim gave no answer to the search of a place: no answer in 1 s");
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it.each(["cut", "reset"] as const)("gives an error of the request after a %s, before the time limit", async (kind) => {
    const url = await behind([{ connection: 0, direction: "down", at: { byte: 20 }, kind }]);
    await expect(geocode(url, 20_000)).rejects.toThrow(/^(?=.*Nominatim gave no answer to the search of a place)(?!.*no answer in)/);
  });
});
