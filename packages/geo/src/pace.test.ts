import { fakeClock, type FakeClock } from "@mark1russell7/algebra/clock";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { InvocationError } from "@procedures/client";
import type { Clock } from "polite-crawler/politeness";
import { describe, expect, it, vi } from "vitest";
import { waitingFetch } from "../test/support.js";
import { createGeoPace, geoSend, type GeoFetch, type MapDataContext } from "./polite.js";
import { geoAddressPoint } from "./procedures/geo/addressPoint.js";
import { geoProcedures } from "./procedures.js";
import { geoArcgisFeatures } from "./procedures/geo/arcgisFeatures.js";
import { geoArchivedAlerts } from "./procedures/geo/archivedAlerts.js";
import { geoEarthquakes } from "./procedures/geo/earthquakes.js";
import { geoGeocode } from "./procedures/geo/geocode.js";
import { geoOgcFeatures } from "./procedures/geo/ogcFeatures.js";
import { geoOsmFeatures } from "./procedures/geo/osmFeatures.js";
import { geoPlaces } from "./procedures/geo/places.js";
import { geoRoute } from "./procedures/geo/route.js";
import { geoSoilAtPoint } from "./procedures/geo/soilAtPoint.js";
import { geoSolarAtPoint } from "./procedures/geo/solarAtPoint.js";
import { geoTable } from "./procedures/geo/table.js";
import { geoTrip } from "./procedures/geo/trip.js";
import { geoWeatherAlerts } from "./procedures/geo/weatherAlerts.js";

// The probe of one class of fault: a request that the host policy refuses must take no turn of the pace.
// The pace runs on the test clock of @mark1russell7/algebra. The clock moves only when a test advances it,
// so a request that waits for the pace does not settle, and the clock has a timer.

const box = { west: 0, south: 0, east: 0.01, north: 0.01 };
const userAgent = "test-app/1.0 (test@example.org)";
const layerUrl = "http://10.0.0.5/arcgis/rest/services/Zones/FeatureServer/0";
const itemsUrl = "http://10.0.0.5/collections/lakes/items";

/** This function gives the clock of the pace over a test clock: a sleep is a timer of the test clock. */
function paceClock(clock: FakeClock): Clock {
  return {
    now: () => clock.now(),
    sleep: (ms, signal) =>
      new Promise<void>((resolve) => {
        if (!(ms > 0) || signal?.aborted === true) {
          resolve();
          return;
        }
        const stop = (): void => {
          cancel();
          resolve();
        };
        const cancel = clock.after(ms, () => {
          signal?.removeEventListener("abort", stop);
          resolve();
        });
        signal?.addEventListener("abort", stop, { once: true });
      }),
  };
}

/** A pace on a test clock, and the clock. */
function testPace(): { readonly clock: FakeClock; readonly pace: MapDataContext["pace"] } {
  const clock = fakeClock(1_000_000);
  return { clock, pace: createGeoPace(paceClock(clock)) };
}

/** A fetch with a host policy that refuses no host. It gives each request the same JSON answer. */
function openFetch(body: unknown = { type: "FeatureCollection", features: [] }) {
  const urls: string[] = [];
  const text = JSON.stringify(body);
  const fetch: GeoFetch = Object.assign(
    async (url: string) => {
      urls.push(url);
      return { ok: true, status: 200, headers: { "content-type": "application/json" }, text: async () => text, json: async () => JSON.parse(text) as unknown };
    },
    { check: async () => undefined }
  );
  return { fetch, urls };
}

/** A fetch with a host policy that refuses each host, before a request and in the request, as `createHostFetch()` does. */
function refusingFetch() {
  const checked: { url: string; method: string | undefined }[] = [];
  const refusal = (url: string) => new InvocationError("FORBIDDEN", `the host of the URL is not allowed: ${new URL(url).hostname} is a private address`, ["http", "request"], "host-not-allowed");
  const send = vi.fn(async (url: string) => Promise.reject(refusal(url)));
  const fetch: GeoFetch = Object.assign(send, {
    check: async (url: string, init?: { readonly method?: "GET" | "POST" | undefined }) => {
      checked.push({ url, method: init?.method });
      throw refusal(url);
    },
  });
  return { fetch, send, checked };
}

type Settled = { readonly done: false } | { readonly done: true; readonly value: unknown } | { readonly done: true; readonly error: unknown };

/**
 * This function gives the state of a promise after the queued jobs of the event loop. The test clock does not move.
 * A promise that waits for the pace is not done.
 */
async function settledWithoutTime(promise: Promise<unknown>): Promise<Settled> {
  let state: Settled = { done: false };
  promise.then(
    (value: unknown) => void (state = { done: true, value }),
    (error: unknown) => void (state = { done: true, error })
  );
  for (let turn = 0; turn < 5; turn += 1) await new Promise<void>((resolve) => setImmediate(resolve));
  return state;
}

const arcgis = (context: MapDataContext) => geoArcgisFeatures({ layerUrl, bbox: box, userAgent }, context);
const ogc = (context: MapDataContext) => geoOgcFeatures({ itemsUrl, bbox: box, userAgent }, context);

describe("the pace and a refusal of the host policy", () => {
  it("lets the next request to a host wait for the rest of an allowed request", async () => {
    // This test shows that the probe sees a wait: the pace gives a rest after a request that the host got.
    const { clock, pace } = testPace();
    await ogc({ fetch: openFetch().fetch, pace });
    const next = ogc({ fetch: openFetch().fetch, pace });
    expect((await settledWithoutTime(next)).done).toBe(false);
    expect(clock.pending).toBe(1);
    await clock.advance(60_000);
    expect(await settledWithoutTime(next)).toMatchObject({ done: true, value: { requests: 1 } });
  });

  it("gives a refusal with no wait, also when the host rests, and sends nothing", async () => {
    const { clock, pace } = testPace();
    await ogc({ fetch: openFetch().fetch, pace });
    const before = clock.now();
    const refused = refusingFetch();
    const state = await settledWithoutTime(arcgis({ fetch: refused.fetch, pace }));
    expect(state).toMatchObject({ done: true, error: { code: "FORBIDDEN", reason: "host-not-allowed" } });
    expect(refused.checked).toHaveLength(1);
    expect(refused.send).not.toHaveBeenCalled();
    expect(clock.now()).toBe(before);
  });

  it("lets the next allowed request to the host go at once after a refusal", async () => {
    // Two procedures to one host: a refusal of geo.arcgisFeatures, then geo.ogcFeatures with a policy that lets the host through
    const { clock, pace } = testPace();
    const refused = refusingFetch();
    const first = await settledWithoutTime(arcgis({ fetch: refused.fetch, pace }));
    expect(first).toMatchObject({ done: true, error: { code: "FORBIDDEN" } });
    const open = openFetch();
    const second = await settledWithoutTime(ogc({ fetch: open.fetch, pace }));
    expect(second).toMatchObject({ done: true, value: { requests: 1 } });
    expect(open.urls).toHaveLength(1);
    expect(clock.pending).toBe(0);
    expect(clock.now()).toBe(1_000_000);
  });

  it("gives two refusals to one host with no wait", async () => {
    const { clock, pace } = testPace();
    const refused = refusingFetch();
    const both = await settledWithoutTime(Promise.allSettled([ogc({ fetch: refused.fetch, pace }), arcgis({ fetch: refused.fetch, pace })]));
    expect(both.done).toBe(true);
    expect(refused.checked).toHaveLength(2);
    expect(refused.send).not.toHaveBeenCalled();
    expect(clock.pending).toBe(0);
  });

  // Each procedure of the module that reads the network. The next test compares this list with the module.
  const procedures: readonly [string, (context: MapDataContext) => Promise<unknown>, "GET" | "POST"][] = [
    ["geo.osmFeatures", (context) => geoOsmFeatures({ bbox: box, selectors: [{ key: "amenity" }], userAgent, baseUrl: "http://10.0.0.5/api/interpreter" }, context), "GET"],
    ["geo.arcgisFeatures", arcgis, "GET"],
    ["geo.ogcFeatures", ogc, "GET"],
    ["geo.soilAtPoint", (context) => geoSoilAtPoint({ lat: 44.9, lon: -69.2, userAgent }, context), "POST"],
    ["geo.addressPoint", (context) => geoAddressPoint({ street: "12 Made Up Rd", city: "Sometown", state: "VT", userAgent }, context), "GET"],
    ["geo.solarAtPoint", (context) => geoSolarAtPoint({ lat: 39.05, lon: -95.68, userAgent }, context), "GET"],
    ["geo.table", (context) => geoTable({ points: [{ lat: 52.52, lon: 13.38 }, { lat: 52.51, lon: 13.41 }], userAgent }, context), "GET"],
    ["geo.trip", (context) => geoTrip({ points: [{ lat: 52.52, lon: 13.38 }, { lat: 52.51, lon: 13.41 }], userAgent }, context), "GET"],
    ["geo.geocode", (context) => geoGeocode({ query: "Exampleton", userAgent, timeoutMs: 1_000 }, context), "GET"],
    ["geo.route", (context) => geoRoute({ from: { lat: 52.52, lon: 13.38 }, to: { lat: 52.51, lon: 13.41 }, timeoutMs: 1_000 }, context), "GET"],
    ["geo.places", (context) => geoPlaces({ center: { lat: 52.52, lon: 13.38 }, radiusKm: 1, selectors: [{ key: "shop" }], userAgent }, context), "GET"],
    ["geo.weatherAlerts", (context) => geoWeatherAlerts({ lat: 39.05, lon: -95.68, userAgent }, context), "GET"],
    ["geo.earthquakes", (context) => geoEarthquakes({ lat: 39.05, lon: -95.68, userAgent }, context), "GET"],
    ["geo.archivedAlerts", (context) => geoArchivedAlerts({ lat: 39.05, lon: -95.68, userAgent }, context), "GET"],
  ];

  it("has each procedure of the module that reads the network in the list of the next tests", () => {
    const network = geoProcedures.filter((procedure) => procedure.metadata.effects?.reads?.includes("network") === true).map((procedure) => procedure.path.join("."));
    expect(procedures.map(([name]) => name).sort()).toEqual(network.sort());
  });

  it.each(procedures)("%s examines the host policy before the pace", async (_name, call, method) => {
    const { clock, pace } = testPace();
    // An allowed request first, so the host of the procedure rests. The answer can be wrong for the procedure.
    const prime = openFetch({});
    await call({ fetch: prime.fetch, pace }).catch(() => undefined);
    expect(prime.urls).toHaveLength(1);
    const before = clock.now();
    const refused = refusingFetch();
    const state = await settledWithoutTime(call({ fetch: refused.fetch, pace }));
    expect(state).toMatchObject({ done: true, error: { code: "FORBIDDEN", reason: "host-not-allowed" } });
    expect(refused.checked).toEqual([{ url: expect.any(String) as string, method }]);
    expect(refused.send).not.toHaveBeenCalled();
    expect(clock.now()).toBe(before);
  });

  it("stops an examination that waits, at the abort of the call", async () => {
    // The check of createHostFetch() can look a host up again after a wait. The signal of the call ends that wait.
    const { pace } = testPace();
    const send = vi.fn(async () => Promise.reject(new Error("no request")));
    const check = (_url: string, init?: { readonly signal?: AbortSignal | undefined }) =>
      new Promise<void>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason as Error), { once: true }));
    const caller = new AbortController();
    const call = ogc({ fetch: Object.assign(send, { check }), pace, signal: caller.signal });
    expect((await settledWithoutTime(call)).done).toBe(false);
    const reason = new Error("the caller went away");
    caller.abort(reason);
    expect(await settledWithoutTime(call)).toEqual({ done: true, error: reason });
    expect(send).not.toHaveBeenCalled();
  });

  it("stops a request that waits for the rest of the host, at the abort of the call, and sends nothing", async () => {
    const { pace } = testPace();
    await ogc({ fetch: openFetch().fetch, pace });
    const caller = new AbortController();
    const open = openFetch();
    const call = ogc({ fetch: open.fetch, pace, signal: caller.signal });
    expect((await settledWithoutTime(call)).done).toBe(false);
    caller.abort(new Error("the caller went away"));
    expect(await settledWithoutTime(call)).toMatchObject({ done: true, error: { message: "the caller went away" } });
    expect(open.urls).toHaveLength(0);
  });

  it("stops a request in progress at the abort of the call, and the host gets the next request", async () => {
    const { clock, pace } = testPace();
    const caller = new AbortController();
    const call = ogc({ fetch: waitingFetch(), pace, signal: caller.signal });
    expect((await settledWithoutTime(call)).done).toBe(false);
    caller.abort(new Error("the caller went away"));
    expect(await settledWithoutTime(call)).toMatchObject({ done: true, error: { message: "the caller went away" } });
    const next = ogc({ fetch: openFetch().fetch, pace });
    await clock.advance(60_000);
    expect(await settledWithoutTime(next)).toMatchObject({ done: true, value: { requests: 1 } });
  });

  it("keeps the points of a drive out of the span of the request", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const points = [{ lat: 52.52, lon: 13.38 }, { lat: 52.51, lon: 13.41 }];
      const calls = [
        (context: MapDataContext) => geoRoute({ from: points[0]!, to: points[1]!, timeoutMs: 1_000 }, context),
        (context: MapDataContext) => geoTable({ points, userAgent }, context),
        (context: MapDataContext) => geoTrip({ points, userAgent }, context),
      ];
      const sent: string[] = [];
      for (const each of calls) {
        const { fetch, urls } = openFetch({});
        await each({ fetch, pace: testPace().pace }).catch(() => undefined);
        sent.push(...urls);
      }
      // The requests have the points, and no attribute of a span has them
      expect(sent.filter((url) => url.includes("13.38"))).toHaveLength(3);
      const spans = await capture.spans();
      expect(spans.length).toBeGreaterThanOrEqual(3);
      const written = JSON.stringify(spans.map((span) => [span.name, span.attributes, span.status, span.events]));
      // The brackets have their form in a URL
      expect(written).toContain("/driving/%7Bpoints%7D");
      expect(written).not.toContain("13.38");
      expect(written).not.toContain("52.51");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("gives the examination the time limit of the request", async () => {
    const { pace } = testPace();
    const send = vi.fn(async () => Promise.reject(new Error("no request")));
    const check = vi.fn(async (_url: string, _init?: { readonly timeoutMs?: number | undefined }) => Promise.reject(new Error("refused")));
    const exchange = { method: "GET", url: "https://maps.example/a", headers: {}, body: null };
    await expect(geoSend({ fetch: Object.assign(send, { check }), pace }, { source: "maps", what: "a map", exchange, timeoutMs: 5_000 })).rejects.toThrow("refused");
    expect(check.mock.calls[0]![1]).toMatchObject({ timeoutMs: 5_000 });
  });

  it("refuses a method that the fetch does not send before the pace", async () => {
    const { clock, pace } = testPace();
    const open = openFetch();
    await ogc({ fetch: open.fetch, pace });
    const exchange = { method: "POST", url: `${itemsUrl}?f=json`, headers: {}, body: "{}" };
    const state = await settledWithoutTime(geoSend({ fetch: open.fetch, pace }, { source: "Test server", what: "a query", exchange, timeoutMs: 1_000 }));
    expect(state).toMatchObject({ done: true, error: { message: expect.stringMatching(/sends only GET requests/) as string } });
    expect(open.urls).toHaveLength(1);
    expect(clock.pending).toBe(0);
  });

  it("gives the fetch the time limit of the request", async () => {
    const { pace } = testPace();
    const limits: (number | undefined)[] = [];
    const plain: GeoFetch = async (_url, init) => {
      limits.push(init.timeoutMs);
      return { ok: true, status: 200, headers: {}, text: async () => "{}", json: async () => ({}) };
    };
    await geoSend({ fetch: plain, pace }, { source: "Test server", what: "a page", exchange: { method: "GET", url: itemsUrl, headers: {}, body: null }, timeoutMs: 1_000 });
    expect(limits).toEqual([1_000]);
  });

  it("keeps the pace of a fetch with no check", async () => {
    const { clock, pace } = testPace();
    const plain: GeoFetch = async () => ({ ok: true, status: 200, headers: {}, text: async () => "{}", json: async () => ({}) });
    const reply = await geoSend({ fetch: plain, pace }, { source: "Test server", what: "a page", exchange: { method: "GET", url: itemsUrl, headers: {}, body: null }, timeoutMs: 1_000 });
    expect(reply.status).toBe(200);
    expect(clock.pending).toBe(0);
  });
});
