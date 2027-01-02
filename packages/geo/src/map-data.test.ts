import { InvocationError, createRegistry, invokePath, outputValue } from "@procedures/client";
import { realClock } from "polite-crawler/politeness";
import { afterEach, describe, expect, it, vi } from "vitest";
import { scriptedFetch, testPace } from "../test/support.js";
import { createGeoModule } from "./module.js";
import { DEFAULT_ATTEMPTS, TRANSIENT_STATUSES, fetchLikeOf, geoPace, geoSend, type GeoFetch, type GeoFetchResponse } from "./polite.js";
import { geoArcgisFeatures } from "./procedures/geo/arcgisFeatures.js";
import { geoOgcFeatures } from "./procedures/geo/ogcFeatures.js";
import { geoOsmFeatures } from "./procedures/geo/osmFeatures.js";
import { createGeoProcedures, geoProcedures } from "./procedures.js";

// Made-up places near the point at latitude 0 and longitude 0.
const box = { west: 0, south: 0, east: 0.01, north: 0.01 };
const userAgent = "test-app/1.0 (test@example.org)";
const layerUrl = "https://gis.example.org/arcgis/rest/services/Zones/FeatureServer/0";

const overpassAnswer = {
  osm3s: { timestamp_osm_base: "2026-01-01T00:00:00Z", copyright: "The data is from OpenStreetMap, ODbL 1.0." },
  elements: [{ type: "node", id: 1, lat: 0.001, lon: 0.002, tags: { amenity: "shelter" } }],
};

const feature = (id: number) => ({ type: "Feature", id, geometry: { type: "Point", coordinates: [0.001 * id, 0] }, properties: { ZONE: `Z${id}` } });
const page = (ids: number[], more: boolean) => ({ type: "FeatureCollection", features: ids.map(feature), ...(more ? { properties: { exceededTransferLimit: true } } : {}) });

describe("geo.osmFeatures", () => {
  it("sends one Overpass query with the User-Agent of the caller, and gives the features", async () => {
    const { fetch, urls, requests } = scriptedFetch([{ body: overpassAnswer }]);
    const output = await geoOsmFeatures({ bbox: box, selectors: [{ key: "amenity", values: ["shelter"] }], userAgent, baseUrl: "https://overpass.example.org/api/interpreter" }, { fetch, pace: testPace() });
    expect(urls).toHaveLength(1);
    expect(new URL(urls[0]!).host).toBe("overpass.example.org");
    expect(new URL(urls[0]!).searchParams.get("data")).toContain('nwr["amenity"="shelter"]');
    expect(requests.map(({ headers }) => headers["user-agent"])).toEqual([userAgent]);
    expect(output.collection.features).toEqual([{ type: "Feature", id: "node/1", geometry: { type: "Point", coordinates: [0.002, 0.001] }, properties: { amenity: "shelter" } }]);
    expect(output.attribution).toBe("The data is from OpenStreetMap, ODbL 1.0.");
  });

  it("sends the query again after a 429, when the pace ends the park of the host", async () => {
    const pace = testPace();
    const { fetch, urls } = scriptedFetch([{ status: 429, body: "busy", headers: { "retry-after": "120" } }, { body: overpassAnswer }]);
    const before = pace.now();
    const output = await geoOsmFeatures({ bbox: box, selectors: [{ key: "amenity" }], userAgent }, { fetch, pace });
    expect(urls).toHaveLength(2);
    expect(pace.now() - before).toBeGreaterThanOrEqual(120_000);
    expect(output.collection.features).toHaveLength(1);
  });

  it("sends the query again after a 502, and gives the status after the last attempt", async () => {
    const once = scriptedFetch([{ status: 502, body: "Bad Gateway" }, { body: overpassAnswer }]);
    const input = { bbox: box, selectors: [{ key: "amenity" }], userAgent };
    expect((await geoOsmFeatures(input, { fetch: once.fetch, pace: testPace() })).collection.features).toHaveLength(1);
    expect(once.urls).toHaveLength(2);
    const always = scriptedFetch([{ status: 504, body: "Gateway Timeout" }]);
    await expect(geoOsmFeatures(input, { fetch: always.fetch, pace: testPace() })).rejects.toThrow(/Overpass API gave 504/);
    expect(always.urls).toHaveLength(DEFAULT_ATTEMPTS);
  });

  it("gives the fetch a time limit with a margin over the time-out of the query", async () => {
    const { fetch, requests } = scriptedFetch([{ body: overpassAnswer }]);
    await geoOsmFeatures({ bbox: box, selectors: [{ key: "amenity" }], userAgent, timeoutSeconds: 60 }, { fetch, pace: testPace() });
    expect(requests.map(({ timeoutMs }) => timeoutMs)).toEqual([90_000]);
    expect(new URL(requests[0]!.url).searchParams.get("data")).toContain("[timeout:60]");
  });

  it("does not send the query again after an error that is not transient", async () => {
    const { fetch, urls } = scriptedFetch([{ status: 400, body: "syntax error" }, { body: overpassAnswer }]);
    await expect(geoOsmFeatures({ bbox: box, selectors: [{ key: "amenity" }], userAgent }, { fetch, pace: testPace() })).rejects.toThrow(/Overpass API gave 400/);
    expect(urls).toHaveLength(1);
  });

  it("refuses a body that is not JSON", async () => {
    const { fetch } = scriptedFetch([{ body: "<html>error</html>", headers: { "content-type": "text/html" } }]);
    await expect(geoOsmFeatures({ bbox: box, selectors: [{ key: "amenity" }], userAgent }, { fetch, pace: testPace() })).rejects.toThrow(/not JSON/);
  });
});

describe("geoSend", () => {
  const exchange = { method: "GET" as const, url: "https://overpass.example.org/api/interpreter?data=x", headers: { "user-agent": userAgent }, body: null };
  it("sends one time with one attempt, and gives the transient status", async () => {
    const { fetch, urls } = scriptedFetch([{ status: 503, body: "busy" }, { body: overpassAnswer }]);
    const reply = await geoSend({ fetch, pace: testPace() }, { source: "Overpass API", what: "a test", exchange, timeoutMs: 1000, attempts: 1 });
    expect(reply.status).toBe(503);
    expect(urls).toHaveLength(1);
    expect(TRANSIENT_STATUSES.has(reply.status)).toBe(true);
  });

  it("refuses a number of attempts that is not a whole number from 1", async () => {
    const { fetch, urls } = scriptedFetch([{ body: overpassAnswer }]);
    for (const attempts of [0, 1.5, Number.NaN]) {
      await expect(geoSend({ fetch, pace: testPace() }, { source: "Overpass API", what: "a test", exchange, timeoutMs: 1000, attempts })).rejects.toThrow(RangeError);
    }
    expect(urls).toHaveLength(0);
  });

  it("gives the bytes of the body for an exchange that reads bytes", async () => {
    const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
    let textReads = 0;
    const fetch: GeoFetch = async () => ({
      ok: true,
      status: 200,
      headers: { "content-type": "image/png" },
      json: async () => ({}),
      text: async () => {
        textReads += 1;
        return "";
      },
      arrayBuffer: async () => image.slice().buffer,
    });
    const reply = await geoSend({ fetch, pace: testPace() }, { source: "Tile server", what: "a test", exchange: { ...exchange, read: "bytes" }, timeoutMs: 1000 });
    expect(reply.status).toBe(200);
    expect(reply.bytes).toEqual(image);
    expect(textReads).toBe(0);
  });

  it("refuses an exchange that reads bytes when the fetch gives no arrayBuffer()", async () => {
    const { fetch } = scriptedFetch([{ body: "an image" }]);
    await expect(geoSend({ fetch, pace: testPace() }, { source: "Tile server", what: "a test", exchange: { ...exchange, read: "bytes" }, timeoutMs: 1000 })).rejects.toThrow(/arrayBuffer/);
  });
});

describe("geo.arcgisFeatures", () => {
  it("asks for the pages in sequence until the last page, and keeps each feature with an id one time", async () => {
    const { fetch, urls } = scriptedFetch([{ body: page([1, 2], true) }, { body: page([2, 3], false) }]);
    const output = await geoArcgisFeatures({ layerUrl, bbox: box, userAgent, pageSize: 2 }, { fetch, pace: testPace() });
    expect(output.requests).toBe(2);
    expect(output.truncated).toBe(false);
    expect(output.collection.features.map((item) => item.id)).toEqual([1, 2, 3]);
    expect(urls.map((url) => new URL(url).searchParams.get("resultOffset"))).toEqual(["0", "2"]);
  });

  it("gives returnGeometry and maxAllowableOffset to each query", async () => {
    const { fetch, urls } = scriptedFetch([{ body: page([1], false) }]);
    await geoArcgisFeatures({ layerUrl, bbox: box, userAgent, returnGeometry: true, maxAllowableOffset: 0.00001 }, { fetch, pace: testPace() });
    expect(new URL(urls[0]!).searchParams.get("maxAllowableOffset")).toBe("0.00001");
  });

  it("stops at maxFeatures, and tells that the output is truncated", async () => {
    const { fetch, urls } = scriptedFetch([{ body: page([1, 2], true) }]);
    const output = await geoArcgisFeatures({ layerUrl, bbox: box, userAgent, pageSize: 5, maxFeatures: 2 }, { fetch, pace: testPace() });
    expect(output).toMatchObject({ requests: 1, truncated: true });
    expect(new URL(urls[0]!).searchParams.get("resultRecordCount")).toBe("2");
  });

  it("stops when the layer tells of more features but gives none", async () => {
    const { fetch } = scriptedFetch([{ body: page([], true) }]);
    expect(await geoArcgisFeatures({ layerUrl, bbox: box, userAgent }, { fetch, pace: testPace() })).toMatchObject({ requests: 1, truncated: true });
  });

  it("sends one query for each part of a box across the antimeridian", async () => {
    const { fetch, urls } = scriptedFetch([{ body: page([1], false) }, { body: page([1, 2], false) }]);
    const output = await geoArcgisFeatures({ layerUrl, bbox: { west: 179.9, south: 0, east: -179.9, north: 0.1 }, userAgent }, { fetch, pace: testPace() });
    expect(urls.map((url) => new URL(url).searchParams.get("geometry"))).toEqual(["179.9,0,180,0.1", "-180,0,-179.9,0.1"]);
    expect(output.collection.features.map((item) => item.id)).toEqual([1, 2]);
  });

  it("keeps each feature with no id", async () => {
    const noId = { type: "Feature", geometry: null, properties: null };
    const { fetch } = scriptedFetch([{ body: { type: "FeatureCollection", features: [noId, noId] } }]);
    const output = await geoArcgisFeatures({ layerUrl, bbox: box, userAgent }, { fetch, pace: testPace() });
    expect(output.collection.features).toEqual([noId, noId]);
  });

  it("gives at most maxFeatures features, also when the layer gives more than the query asks for", async () => {
    const { fetch } = scriptedFetch([{ body: page([1, 2, 3, 4], false) }]);
    const output = await geoArcgisFeatures({ layerUrl, bbox: box, userAgent, maxFeatures: 2 }, { fetch, pace: testPace() });
    expect(output.collection.features.map((item) => item.id)).toEqual([1, 2]);
    expect(output).toMatchObject({ truncated: true, stopped: "the output has maxFeatures (2) features" });
  });

  it("keeps the features of the pages before a page that fails, and throws the error of the first page", async () => {
    const later = scriptedFetch([{ body: page([1, 2], true) }, { status: 404, body: "gone" }]);
    const output = await geoArcgisFeatures({ layerUrl, bbox: box, userAgent, pageSize: 2 }, { fetch: later.fetch, pace: testPace() });
    expect(output.collection.features.map((item) => item.id)).toEqual([1, 2]);
    expect(output).toMatchObject({ requests: 2, truncated: true, stopped: expect.stringMatching(/request 2 failed: .*404/) as string });
    const first = scriptedFetch([{ status: 404, body: "gone" }]);
    await expect(geoArcgisFeatures({ layerUrl, bbox: box, userAgent }, { fetch: first.fetch, pace: testPace() })).rejects.toThrow(/gave 404/);
  });

  it("gives the abort of the caller on a later page, not a part of the features", async () => {
    const caller = new AbortController();
    const pages = scriptedFetch([{ body: page([1, 2], true) }]);
    const fetch: GeoFetch = async (url, init) => {
      if (pages.urls.length === 1) caller.abort(new Error("the caller went away"));
      init.signal?.throwIfAborted();
      return pages.fetch(url, init);
    };
    await expect(geoArcgisFeatures({ layerUrl, bbox: box, userAgent, pageSize: 2 }, { fetch, pace: testPace(), signal: caller.signal })).rejects.toThrow("the caller went away");
  });

  it("does not stop the host for its other callers after a 401 or a 403 of one layer", async () => {
    const pace = testPace();
    for (const status of [401, 403]) {
      const refused = scriptedFetch([{ status, body: "no" }]);
      await expect(geoArcgisFeatures({ layerUrl, bbox: box, userAgent }, { fetch: refused.fetch, pace })).rejects.toThrow(new RegExp(`gave ${status}`));
    }
    const open = scriptedFetch([{ body: page([1], false) }]);
    expect((await geoArcgisFeatures({ layerUrl, bbox: box, userAgent }, { fetch: open.fetch, pace })).collection.features).toHaveLength(1);
  });

  it("gives the error of the layer", async () => {
    const { fetch } = scriptedFetch([{ body: { error: { code: 498, message: "Invalid token." } } }]);
    await expect(geoArcgisFeatures({ layerUrl, bbox: box, userAgent }, { fetch, pace: testPace() })).rejects.toThrow(/refused the query: 498 Invalid token/);
  });
});

describe("geo.ogcFeatures", () => {
  // A made-up server, and a box in Kansas.
  const itemsUrl = "https://ogc.example.org/collections/springs/items";
  const kansas = { west: -97.4, south: 38.8, east: -97.3, north: 38.9 };
  const ogcPage = (ids: number[], next: string | null) => ({
    type: "FeatureCollection",
    features: ids.map(feature),
    links: next === null ? [] : [{ rel: "next", type: "application/geo+json", href: next }],
  });

  it("asks for the first page, follows each next link, and keeps each feature with an id one time", async () => {
    const { fetch, urls, requests } = scriptedFetch([{ body: ogcPage([1, 2], "?offset=2&limit=2") }, { body: ogcPage([2, 3], null) }]);
    const output = await geoOgcFeatures({ itemsUrl, bbox: kansas, params: { site_type: "spring" }, properties: ["name"], userAgent, pageSize: 2 }, { fetch, pace: testPace() });
    expect(output.requests).toBe(2);
    expect(output.truncated).toBe(false);
    expect(output.collection.features.map((item) => item.id)).toEqual([1, 2, 3]);
    expect(Object.fromEntries(new URL(urls[0]!).searchParams)).toEqual({ site_type: "spring", bbox: "-97.4,38.8,-97.3,38.9", properties: "name", limit: "2" });
    expect(urls[1]).toBe(`${itemsUrl}?offset=2&limit=2`);
    expect(requests.map(({ headers }) => headers["user-agent"])).toEqual([userAgent, userAgent]);
  });

  it("stops at maxFeatures, and tells that the output is truncated", async () => {
    const { fetch, urls } = scriptedFetch([{ body: ogcPage([1, 2, 3], `${itemsUrl}?offset=3`) }]);
    const output = await geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent, pageSize: 5, maxFeatures: 2 }, { fetch, pace: testPace() });
    expect(output).toMatchObject({ requests: 1, truncated: true });
    expect(output.collection.features).toHaveLength(2);
    expect(new URL(urls[0]!).searchParams.get("limit")).toBe("2");
    const full = scriptedFetch([{ body: ogcPage([1, 2], `${itemsUrl}?offset=2`) }]);
    expect(await geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent, maxFeatures: 2 }, { fetch: full.fetch, pace: testPace() })).toMatchObject({ requests: 1, truncated: true });
  });

  it("stops when a page tells of a next page but gives no feature, or when a next link comes again", async () => {
    const empty = scriptedFetch([{ body: ogcPage([], `${itemsUrl}?offset=0`) }]);
    expect(await geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent }, { fetch: empty.fetch, pace: testPace() })).toMatchObject({ requests: 1, truncated: true });
    const loop = scriptedFetch([{ body: ogcPage([1], `${itemsUrl}?offset=1`) }, { body: ogcPage([2], `${itemsUrl}?offset=1`) }]);
    expect(await geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent }, { fetch: loop.fetch, pace: testPace() })).toMatchObject({ requests: 2, truncated: true });
  });

  it("stops at a next link to another origin, and sends nothing to it", async () => {
    const { fetch, urls } = scriptedFetch([{ body: ogcPage([1], "https://other.example.org/collections/springs/items?offset=1") }]);
    const output = await geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent }, { fetch, pace: testPace() });
    expect(output).toMatchObject({ requests: 1, truncated: true, stopped: expect.stringContaining("another origin: https://other.example.org") as string });
    expect(output.collection.features).toHaveLength(1);
    expect(urls).toHaveLength(1);
  });

  it("does not follow a next link that it does not need, to another origin or to an empty page", async () => {
    const { fetch, urls } = scriptedFetch([{ body: ogcPage([1, 2], "https://other.example.org/items?offset=2") }]);
    const output = await geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent, maxFeatures: 2 }, { fetch, pace: testPace() });
    expect(output).toMatchObject({ requests: 1, truncated: true });
    expect(output.collection.features).toHaveLength(2);
    expect(urls).toHaveLength(1);
  });

  it("stops a server whose pages never end, with new links to the same features", async () => {
    let asked = 0;
    const fetch: GeoFetch = async () => {
      asked += 1;
      const body = ogcPage([1, 2], `${itemsUrl}?page=${asked}`);
      return { ok: true, status: 200, headers: { "content-type": "application/json" }, text: async () => JSON.stringify(body), json: async () => body };
    };
    const output = await geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent }, { fetch, pace: testPace() });
    expect(output).toMatchObject({ requests: 2, truncated: true, stopped: expect.stringContaining("no new feature") as string });
    expect(output.collection.features).toHaveLength(2);
  });

  it("stops at maxRequests, with the features of the pages that it read", async () => {
    const { fetch, urls } = scriptedFetch([{ body: ogcPage([1], "?offset=1") }, { body: ogcPage([2], "?offset=2") }, { body: ogcPage([3], null) }]);
    const output = await geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent, maxRequests: 2 }, { fetch, pace: testPace() });
    expect(output).toMatchObject({ requests: 2, truncated: true, stopped: "the call sent maxRequests (2) requests" });
    expect(output.collection.features).toHaveLength(2);
    expect(urls).toHaveLength(2);
  });

  it("gives the exception of the server", async () => {
    const { fetch } = scriptedFetch([{ body: { code: "InvalidParameterValue", description: "The bbox is not valid" } }]);
    await expect(geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent }, { fetch, pace: testPace() })).rejects.toThrow(/refused the query: InvalidParameterValue/);
    const withStatus = scriptedFetch([{ status: 400, body: { code: "InvalidParameterValue", description: "The bbox is not valid" } }]);
    await expect(geoOgcFeatures({ itemsUrl, bbox: kansas, userAgent }, { fetch: withStatus.fetch, pace: testPace() })).rejects.toThrow(/gave 400.*The bbox is not valid/);
  });
});

describe("the transport over the fetch of the module", () => {
  it("reads the headers of a Headers and of a record, and refuses a method that is not GET", async () => {
    const headers = new Headers({ "Retry-After": "5" });
    const like = fetchLikeOf(async () => ({ ok: true, status: 200, headers, json: async () => ({}), text: async () => "{}" }));
    const response = await like("https://example.org/", { method: "GET", headers: {}, redirect: "manual", signal: new AbortController().signal });
    const seen: string[] = [];
    response.headers.forEach((value, name) => seen.push(`${name}=${value}`));
    expect(seen).toEqual(["retry-after=5"]);
    await expect(like("https://example.org/", { method: "POST", headers: {}, redirect: "manual", signal: new AbortController().signal })).rejects.toThrow(/only GET/);
  });

  it("reads a response with no headers, and a header with a list of values", async () => {
    const read = async (headers: GeoFetchResponse["headers"]) => {
      const response = await fetchLikeOf(async () => ({ ok: true, status: 200, headers, json: async () => ({}), text: async () => "{}" }))("https://example.org/", {
        method: "GET",
        headers: {},
        redirect: "manual",
        signal: new AbortController().signal,
      });
      const seen: string[] = [];
      response.headers.forEach((value, name) => seen.push(`${name}=${value}`));
      return seen;
    };
    expect(await read(undefined)).toEqual([]);
    expect(await read({ Vary: ["accept", "user-agent"] })).toEqual(["vary=accept, user-agent"]);
  });

  it("gives an error of the API for a fetch that fails", async () => {
    const fetch: GeoFetch = async () => Promise.reject(new TypeError("fetch failed"));
    await expect(geoOsmFeatures({ bbox: box, selectors: [{ key: "amenity" }], userAgent }, { fetch, pace: testPace() })).rejects.toThrow(/Overpass API gave no answer/);
  });

  it("reads the body of a fetch with no text() through json()", async () => {
    // A FetchJson has only json(): the transport reads the body as JSON text. An empty object is not an Overpass answer
    const jsonOnly: GeoFetch = async (): Promise<GeoFetchResponse> => ({ ok: true, status: 200, json: async () => ({}) });
    await expect(geoOsmFeatures({ bbox: box, selectors: [{ key: "amenity" }], userAgent }, { fetch: jsonOnly, pace: testPace() })).rejects.toThrow(/not an Overpass answer/);
  });

  it("gives one pace for the process, on the real clock", () => {
    expect(geoPace()).toBe(geoPace());
    const before = realClock.now();
    expect(geoPace().now()).toBeGreaterThanOrEqual(before);
  });
});

describe("the map data procedures in a module", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("use the global fetch and the pace of the process by default", async () => {
    const { fetch, urls } = scriptedFetch([{ body: overpassAnswer }, { body: page([1], false) }, { body: page([1], false) }]);
    vi.stubGlobal("fetch", fetch);
    expect(createGeoProcedures()).toBe(geoProcedures);
    const registry = createRegistry(createGeoModule());
    const calls: Array<[string[], unknown]> = [
      [["geo", "osmFeatures"], { bbox: box, selectors: [{ key: "amenity" }], userAgent, baseUrl: "https://overpass.default.example.org/api/interpreter" }],
      [["geo", "arcgisFeatures"], { layerUrl: "https://gis.default.example.org/arcgis/rest/services/Zones/FeatureServer/0", bbox: box, userAgent }],
      [["geo", "ogcFeatures"], { itemsUrl: "https://ogc.default.example.org/collections/lakes/items", bbox: box, params: { kind: "pond" }, userAgent }],
    ];
    for (const [path, input] of calls) await outputValue(await invokePath(path, input, { registry }), path);
    expect(urls.map((url) => new URL(url).host)).toEqual(["overpass.default.example.org", "gis.default.example.org", "ogc.default.example.org"]);
  });

  it("use the global fetch with the pace of the host", async () => {
    const { fetch, urls } = scriptedFetch([{ body: overpassAnswer }]);
    vi.stubGlobal("fetch", fetch);
    const procedures = createGeoProcedures({ pace: testPace() });
    expect(procedures).not.toBe(geoProcedures);
    const registry = createRegistry(createGeoModule({ pace: testPace() }));
    const path = ["geo", "osmFeatures"];
    await outputValue(await invokePath(path, { bbox: box, selectors: [{ key: "amenity" }], userAgent }, { registry }), path);
    expect(urls).toHaveLength(1);
  });

  it("use the fetch and the pace of the host", async () => {
    const { fetch, urls } = scriptedFetch([{ body: overpassAnswer }]);
    const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
    const path = ["geo", "osmFeatures"];
    const output = (await outputValue(await invokePath(path, { bbox: box, selectors: [{ key: "amenity", values: ["shelter"] }], userAgent }, { registry }), path)) as { collection: { features: unknown[] } };
    expect(output.collection.features).toHaveLength(1);
    expect(urls).toHaveLength(1);
    expect(registry.get(["geo", "arcgisFeatures"])?.metadata.effects).toEqual({ reads: ["network"], writes: [] });
    expect(registry.get(["geo", "ogcFeatures"])?.metadata.effects).toEqual({ reads: ["network"], writes: [] });
  });

  it("keep the refusal of the host policy, with its code and its reason", async () => {
    const refusal = new InvocationError("FORBIDDEN", "the host of the URL is not allowed: 10.0.0.5 is a private address", ["geo", "arcgisFeatures"], "host-not-allowed");
    const fetch = vi.fn<GeoFetch>(async () => Promise.reject(refusal));
    const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
    const calls: Array<[string[], unknown]> = [
      [["geo", "osmFeatures"], { bbox: box, selectors: [{ key: "amenity" }], userAgent, baseUrl: "http://10.0.0.5/api/interpreter" }],
      [["geo", "arcgisFeatures"], { layerUrl: "http://10.0.0.5/arcgis/rest/services/Zones/FeatureServer/0", bbox: box, userAgent }],
      [["geo", "ogcFeatures"], { itemsUrl: "http://10.0.0.5/collections/lakes/items", bbox: box, userAgent }],
    ];
    for (const [path, input] of calls) {
      await expect(invokePath(path, input, { registry }).then((output) => outputValue(output, path))).rejects.toMatchObject({ code: "FORBIDDEN", reason: "host-not-allowed" });
    }
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("refuse an input with no User-Agent, a box with its south north of its north, and too many params", async () => {
    const fetch = vi.fn<GeoFetch>();
    const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
    const path = ["geo", "osmFeatures"];
    await expect(invokePath(path, { bbox: box, selectors: [{ key: "amenity" }] }, { registry }).then((output) => outputValue(output, path))).rejects.toThrow(/userAgent/);
    await expect(
      invokePath(path, { bbox: { ...box, south: 0.02 }, selectors: [{ key: "amenity" }], userAgent }, { registry }).then((output) => outputValue(output, path))
    ).rejects.toThrow(/south/);
    const many = Object.fromEntries(Array.from({ length: 31 }, (_, index) => [`p${index}`, "1"]));
    const ogc = ["geo", "ogcFeatures"];
    await expect(
      invokePath(ogc, { itemsUrl: "https://ogc.example.org/collections/lakes/items", bbox: box, params: many, userAgent }, { registry }).then((output) => outputValue(output, ogc))
    ).rejects.toThrow(/more than 30 parameters/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
