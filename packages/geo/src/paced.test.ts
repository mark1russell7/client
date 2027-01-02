/**
 * geo.geocode and geo.route at the pace of the host: the requests, the rest between two requests, the new send after a
 * transient status, and the pure parts of the two requests.
 */
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import type { Pace } from "polite-crawler/api";
import { HostScheduler } from "polite-crawler/politeness";
import { describe, expect, it } from "vitest";
import { NOMINATIM_URL, OSRM_URL, nominatimFirst, nominatimSearchUrl, osrmRouteResult, osrmRouteUrl } from "./geo.js";
import { createGeoModule } from "./module.js";
import { OSRM_ATTRIBUTION } from "./osrm.js";
import type { GeoFetch } from "./polite.js";
import { geoGeocode } from "./procedures/geo/geocode.js";
import { geoRoute } from "./procedures/geo/route.js";

const userAgent = "test-app/1.0 (test@example.org)";
const from = { lat: 52.5163, lon: 13.3777 };
const to = { lat: 52.5219, lon: 13.4132 };

/** A pace on a test clock: each rest moves the clock, and no test waits. The test reads the clock at each request. */
function testPace(): Pace {
  let time = 1_000_000;
  const clock = { now: () => time, sleep: async (ms: number) => void (time += ms) };
  return { scheduler: new HostScheduler(clock, 4), now: clock.now };
}

/** A fetch that gives the answers in turn (the last one again after the end), and records each request with the time of the pace. */
function scriptedFetch(pace: Pace, answers: readonly { readonly status: number; readonly body: unknown }[]) {
  const requests: { url: string; headers: Record<string, string>; at: number }[] = [];
  const fetch: GeoFetch = async (url, init) => {
    requests.push({ url, headers: init.headers, at: pace.now() });
    const answer = answers[Math.min(requests.length - 1, answers.length - 1)] ?? { status: 200, body: {} };
    const text = typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body);
    return {
      ok: answer.status === 200,
      status: answer.status,
      headers: { "content-type": "application/json" },
      text: async () => text,
      json: async () => JSON.parse(text) as unknown,
    };
  };
  return { fetch, requests };
}

const place = [{ lat: "52.5163", lon: "13.3777", display_name: "Brandenburger Tor, Berlin" }];
const route = { code: "Ok", routes: [{ distance: 2_960, duration: 410 }] };

describe("geoGeocode", () => {
  it("sends one GET with the User-Agent of the input, and rests at least one second before the next request to the host", async () => {
    const pace = testPace();
    const { fetch, requests } = scriptedFetch(pace, [{ status: 200, body: place }]);
    const first = await geoGeocode({ query: "Brandenburger Tor", userAgent, timeoutMs: 1_000 }, { fetch, pace });
    await geoGeocode({ query: "Alexanderplatz", userAgent, timeoutMs: 1_000 }, { fetch, pace });
    expect(first).toEqual({ lat: 52.5163, lon: 13.3777, displayName: "Brandenburger Tor, Berlin" });
    expect(requests).toHaveLength(2);
    expect(requests[0]?.url).toBe(nominatimSearchUrl("Brandenburger Tor"));
    expect(requests[0]?.headers).toMatchObject({ "user-agent": userAgent, accept: "application/json" });
    expect((requests[1]?.at ?? 0) - (requests[0]?.at ?? 0)).toBeGreaterThanOrEqual(1_000);
  });

  it("sends the request again after a 503, and gives undefined when Nominatim finds nothing", async () => {
    const pace = testPace();
    const { fetch, requests } = scriptedFetch(pace, [
      { status: 503, body: "busy" },
      { status: 200, body: [] },
    ]);
    expect(await geoGeocode({ query: "nowhere", userAgent, timeoutMs: 1_000 }, { fetch, pace })).toBeUndefined();
    expect(requests).toHaveLength(2);
  });

  it("reports a status that is not 200 with no query in the text, and a body that is not JSON", async () => {
    const pace = testPace();
    const query = "12 Private Lane";
    const failing = scriptedFetch(pace, [{ status: 404, body: "no" }]);
    const request = geoGeocode({ query, userAgent, timeoutMs: 1_000 }, { fetch: failing.fetch, pace });
    await expect(request).rejects.toThrow("Nominatim gave 404");
    await expect(request).rejects.not.toThrow(query);
    const garbled = scriptedFetch(pace, [{ status: 200, body: "<html>" }]);
    await expect(geoGeocode({ query, userAgent, timeoutMs: 1_000 }, { fetch: garbled.fetch, pace })).rejects.toThrow("Nominatim gave a body that is not JSON");
  });
});

describe("geoRoute", () => {
  it("gives the route, with the User-Agent of the input or of the transport", async () => {
    const pace = testPace();
    const { fetch, requests } = scriptedFetch(pace, [{ status: 200, body: route }]);
    expect(await geoRoute({ from, to, userAgent, timeoutMs: 1_000 }, { fetch, pace })).toEqual({ km: 3, minutes: 7 });
    expect(await geoRoute({ from, to, timeoutMs: 1_000 }, { fetch, pace })).toEqual({ km: 3, minutes: 7 });
    expect(requests[0]?.url).toBe(osrmRouteUrl(from, to));
    expect(requests[0]?.headers["user-agent"]).toBe(userAgent);
    expect(requests[1]?.headers["user-agent"]).toBe("@procedures/geo");
    expect((requests[1]?.at ?? 0) - (requests[0]?.at ?? 0)).toBeGreaterThanOrEqual(1_000);
  });

  it("reads a fault of the query from HTTP 400, and reports another status or a body that is not JSON", async () => {
    const pace = testPace();
    const noRoute = scriptedFetch(pace, [{ status: 400, body: { code: "NoRoute", message: "Impossible route" } }]);
    await expect(geoRoute({ from, to, timeoutMs: 1_000 }, { fetch: noRoute.fetch, pace })).rejects.toThrow("OSRM found no route (NoRoute)");
    const failing = scriptedFetch(pace, [{ status: 500, body: "down" }]);
    await expect(geoRoute({ from, to, timeoutMs: 1_000 }, { fetch: failing.fetch, pace })).rejects.toThrow("OSRM gave HTTP 500");
    const garbled = scriptedFetch(pace, [{ status: 200, body: "<html>" }]);
    await expect(geoRoute({ from, to, timeoutMs: 1_000 }, { fetch: garbled.fetch, pace })).rejects.toThrow("OSRM gave HTTP 200 with a body that is not JSON");
  });

  it("is the procedure geo.route of a module with a pace, and the input gives the line and the User-Agent", async () => {
    const pace = testPace();
    const geometry = { type: "LineString", coordinates: [from, to].map((point) => [point.lon, point.lat]) };
    const { fetch, requests } = scriptedFetch(pace, [{ status: 200, body: { code: "Ok", routes: [{ ...route.routes[0], geometry }] } }]);
    const registry = createRegistry(createGeoModule({ fetch, pace }));
    const output = await invokePath(["geo", "route"], { from, to, line: "full", userAgent }, { registry });
    expect(await outputValue(output, ["geo", "route"])).toEqual({ km: 3, minutes: 7, line: [from, to], attribution: OSRM_ATTRIBUTION });
    expect(requests[0]?.url).toContain("?overview=full&geometries=geojson");
    expect(requests[0]?.headers["user-agent"]).toBe(userAgent);
  });
});

describe("the pure parts of geo.geocode and geo.route", () => {
  it("build the URLs with the default servers or the base URL of the input", () => {
    expect(nominatimSearchUrl("a b", { countryCodes: "de" })).toBe(`${NOMINATIM_URL}/search?format=jsonv2&limit=1&q=a+b&countrycodes=de`);
    expect(nominatimSearchUrl("x", { baseUrl: "https://nominatim.example.org" })).toBe("https://nominatim.example.org/search?format=jsonv2&limit=1&q=x");
    expect(osrmRouteUrl({ lat: 1, lon: 2 }, { lat: 3, lon: 4 })).toBe(`${OSRM_URL}/route/v1/driving/2,1;4,3?overview=false`);
    expect(osrmRouteUrl({ lat: 1, lon: 2 }, { lat: 3, lon: 4 }, { line: "simplified" })).toContain("?overview=simplified&geometries=geojson");
  });

  it("read the first place, or undefined for an answer with no valid place", () => {
    expect(nominatimFirst([{ lat: "1", lon: "2", display_name: "P" }], "q")).toEqual({ lat: 1, lon: 2, displayName: "P" });
    expect(nominatimFirst([{ lat: "1", lon: "2", display_name: 7 }], "q")).toEqual({ lat: 1, lon: 2, displayName: "q" });
    for (const rows of [[], [null], ["row"], [{ lat: "x", lon: "2" }], { lat: "1" }, null]) expect(nominatimFirst(rows, "q")).toBeUndefined();
  });

  it("read the first route, and report an answer with no route", () => {
    expect(osrmRouteResult(route)).toEqual({ km: 3, minutes: 7 });
    expect(osrmRouteResult({ code: "Ok", routes: [{ distance: 10, duration: 5 }] })).toEqual({ km: 0, minutes: 1 });
    for (const body of [null, "Ok", { code: "Ok" }, { code: "Ok", routes: [{ distance: "1", duration: 2 }] }, { code: 7, routes: [] }]) {
      expect(() => osrmRouteResult(body)).toThrow(/OSRM found no route/);
    }
    expect(() => osrmRouteResult(route, "full")).toThrow("OSRM gave no line for the route");
  });
});
