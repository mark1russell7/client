import { afterEach, describe, expect, it, vi } from "vitest";
import { testPace } from "../test/support.js";
import { InvocationError, ProcedureRegistry, createRegistry, invokePath, outputValue } from "@procedures/client";
import { drivingRoute, geocode, type FetchJson } from "./geo.js";
import { createGeoModule, geoModule } from "./module.js";
import { createGeoProcedures } from "./procedures.js";

// The procedures send with the global fetch of the time of the call, so each test stubs it
const registry = new ProcedureRegistry();
for (const procedure of createGeoProcedures({ pace: testPace() })) registry.register(procedure);
const call = async <T>(path: string[], input: unknown): Promise<T> =>
  (await outputValue(await invokePath(path, input, { registry }), path)) as T;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("geo.geocode", () => {
  it("sends the User-Agent of the caller and gives the first result", async () => {
    const fetchMock = vi.fn(async () => Response.json([{ lat: "10.5", lon: "-20.25", display_name: "Somewhere" }]));
    vi.stubGlobal("fetch", fetchMock);
    const result = await call(["geo", "geocode"], { query: "1 Test Road", userAgent: "my-app/1.0 (me@example.org)", countryCodes: "us" });
    expect(result).toEqual({ found: true, result: { lat: 10.5, lon: -20.25, displayName: "Somewhere" } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("q=1+Test+Road");
    expect(url).toContain("countrycodes=us");
    expect((init.headers as Record<string, string>)["user-agent"]).toBe("my-app/1.0 (me@example.org)");
  });

  it("says found: false when there is no result", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
    expect(await call(["geo", "geocode"], { query: "nowhere", userAgent: "my-app/1.0" })).toEqual({ found: false });
  });

  it("requires a User-Agent", async () => {
    await expect(call(["geo", "geocode"], { query: "x" })).rejects.toThrow(/userAgent/);
  });

  it("stops at the time limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason)))
      )
    );
    await expect(call(["geo", "geocode"], { query: "x", userAgent: "my-app/1.0", timeoutMs: 20 })).rejects.toThrow(/Nominatim gave no answer to the search of a place: no answer in 1 s/);
  });
});

describe("geo.route", () => {
  it("gives the kilometres and the minutes of the first route", async () => {
    const fetchMock = vi.fn(async (_url: string) => Response.json({ code: "Ok", routes: [{ distance: 12_345, duration: 1_234 }] }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await call(["geo", "route"], { from: { lat: 1, lon: 2 }, to: { lat: 3, lon: 4 } });
    expect(result).toEqual({ km: 12.3, minutes: 21, meters: 12_345, seconds: 1_234 });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/route/v1/driving/2,1;4,3?overview=false");
  });

  it("refuses a point off the map, and reports no route", async () => {
    const fetchMock = vi.fn(async () => Response.json({ code: "NoRoute" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(call(["geo", "route"], { from: { lat: 91, lon: 0 }, to: { lat: 0, lon: 0 } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(call(["geo", "route"], { from: { lat: 0, lon: 0 }, to: { lat: 1, lon: 1 } })).rejects.toThrow(/no route \(NoRoute\)/);
  });
});

describe("the fetch option", () => {
  it("gives the fetch the time limit of the request", async () => {
    const limits: (number | undefined)[] = [];
    const fetchJson: FetchJson = async (_url, init) => {
      limits.push(init.timeoutMs);
      return { ok: true, status: 200, json: async () => [] };
    };
    await geocode("x", { userAgent: "my-app/1.0", timeoutMs: 1_000, fetch: fetchJson });
    expect(limits).toEqual([1_000]);
  });

  it("uses the fetch of the caller in place of the global fetch", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("the global fetch was used"))));
    const urls: string[] = [];
    const fetchJson = async (url: string) => {
      urls.push(url);
      return url.includes("/search?")
        ? { ok: true, status: 200, json: async () => [{ lat: "1.5", lon: "2.5", display_name: "Made-up Place" }] }
        : { ok: true, status: 200, json: async () => ({ code: "Ok", routes: [{ distance: 2_000, duration: 120 }] }) };
    };
    expect(await geocode("x", { userAgent: "my-app/1.0", timeoutMs: 1_000, fetch: fetchJson })).toEqual({ lat: 1.5, lon: 2.5, displayName: "Made-up Place" });
    expect(await drivingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, { timeoutMs: 1_000, fetch: fetchJson })).toEqual({ km: 2, minutes: 2, meters: 2_000, seconds: 120 });
    expect(urls).toHaveLength(2);
  });

  it("keeps the error of the fetch as the cause", async () => {
    const failure = Object.assign(new Error("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    const request = geocode("x", { userAgent: "my-app/1.0", timeoutMs: 1_000, fetch: async () => Promise.reject(failure) });
    await expect(request).rejects.toThrow(/Nominatim did not answer: the request failed/);
    await expect(request).rejects.toHaveProperty("cause", failure);
  });
});

describe("the answers of the services", () => {
  const answer = (status: number, body: unknown) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });

  it("reports an HTTP error of Nominatim and of OSRM", async () => {
    await expect(geocode("x", { userAgent: "my-app/1.0", timeoutMs: 1_000, fetch: answer(503, {}) })).rejects.toThrow("Nominatim gave HTTP 503");
    await expect(drivingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, { timeoutMs: 1_000, fetch: answer(429, {}) })).rejects.toThrow("OSRM gave HTTP 429");
  });

  it("gives undefined for a body that is not a list, and the query as the name of a row with no name", async () => {
    expect(await geocode("x", { userAgent: "my-app/1.0", timeoutMs: 1_000, fetch: answer(200, { error: "no list" }) })).toBeUndefined();
    const row = await geocode("1 Test Road", { userAgent: "my-app/1.0", timeoutMs: 1_000, fetch: answer(200, [{ lat: "1", lon: "2" }]) });
    expect(row).toEqual({ lat: 1, lon: 2, displayName: "1 Test Road" });
  });

  it("reports a route answer with no code", async () => {
    const request = drivingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, { timeoutMs: 1_000, fetch: answer(200, {}) });
    await expect(request).rejects.toThrow("OSRM found no route (no code)");
  });

  it("gives the line of the route only when the call asks for it", async () => {
    const urls: string[] = [];
    const geometry = { type: "LineString", coordinates: [[0, 0], [0.5, 0.4], [1, 1]] };
    const fetchJson = async (url: string) => {
      urls.push(url);
      return { ok: true, status: 200, json: async () => ({ code: "Ok", routes: [{ distance: 2_000, duration: 120, geometry }] }) };
    };
    expect(await drivingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, { timeoutMs: 1_000, fetch: fetchJson })).toEqual({ km: 2, minutes: 2, meters: 2_000, seconds: 120 });
    const full = await drivingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, { timeoutMs: 1_000, fetch: fetchJson, line: "full" });
    expect(full.line).toEqual([{ lat: 0, lon: 0 }, { lat: 0.4, lon: 0.5 }, { lat: 1, lon: 1 }]);
    await drivingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, { timeoutMs: 1_000, fetch: fetchJson, line: "simplified" });
    expect(urls[0]).toContain("?overview=false");
    expect(urls[1]).toContain("?overview=full&geometries=geojson");
    expect(urls[2]).toContain("?overview=simplified&geometries=geojson");
  });

  it("reports a route with no line, or a line with a bad position, when the call asks for the line", async () => {
    const route = (coordinates: unknown) => answer(200, { code: "Ok", routes: [{ distance: 2_000, duration: 120, geometry: { coordinates } }] });
    for (const coordinates of [undefined, [[0, 0]], [[0, 0], "no"], [[0, 0], [1, Number.NaN]], [[0, 0], ["1", 1]]]) {
      const request = drivingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, { timeoutMs: 1_000, fetch: route(coordinates), line: "full" });
      await expect(request).rejects.toThrow("OSRM gave no line for the route");
    }
  });

  it("stops when the signal of the caller aborts", async () => {
    const controller = new AbortController();
    const fetchJson: FetchJson = (_url, init) =>
      new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason)));
    const request = geocode("x", { userAgent: "my-app/1.0", timeoutMs: 60_000, signal: controller.signal, fetch: fetchJson });
    controller.abort(new Error("the caller stopped"));
    // The service has no fault, so the error is the reason of the caller
    await expect(request).rejects.toThrow("the caller stopped");
  });

  it("names the service when the body is not JSON, and when a fetch rejects with no error object", async () => {
    const html: FetchJson = async () => ({ ok: true, status: 200, json: async () => JSON.parse("<html>") as unknown });
    await expect(geocode("x", { userAgent: "my-app/1.0", timeoutMs: 1_000, fetch: html })).rejects.toThrow("Nominatim gave a body that is not JSON");
    const empty: FetchJson = async () => Promise.reject(null);
    await expect(geocode("x", { userAgent: "my-app/1.0", timeoutMs: 1_000, fetch: empty })).rejects.toThrow("Nominatim did not answer: the request failed");
  });
});

// A host gives the module the fetch of its host policy, so a request cannot go to a private address
describe("createGeoModule", () => {
  const refusal = new InvocationError("FORBIDDEN", "the host of the URL is not allowed: 127.0.0.1 is a loopback address", ["geo", "route"], "host-not-allowed");

  it("sends the requests of geo.geocode and geo.route with the fetch of the module", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("the global fetch was used"))));
    const urls: string[] = [];
    const fetch = async (url: string) => {
      urls.push(url);
      return { ok: true, status: 200, json: async () => ({ code: "Ok", routes: [{ distance: 1_000, duration: 60 }] }) };
    };
    const registry = createRegistry(createGeoModule({ fetch }));
    const output = await invokePath(["geo", "route"], { from: { lat: 0, lon: 0 }, to: { lat: 1, lon: 1 }, baseUrl: "https://osrm.example.org" }, { registry });
    expect(await outputValue(output, ["geo", "route"])).toMatchObject({ km: 1, minutes: 1 });
    expect(urls[0]).toMatch(/^https:\/\/osrm\.example\.org\/route\/v1\/driving\//);
    expect(createGeoModule()).toBe(geoModule);
  });

  it("keeps the refusal of the host policy, with its code and its reason", async () => {
    const registry = createRegistry(createGeoModule({ fetch: async () => Promise.reject(refusal) }));
    const output = invokePath(["geo", "geocode"], { query: "x", userAgent: "my-app/1.0", baseUrl: "http://127.0.0.1:8080" }, { registry });
    await expect(output.then((result) => outputValue(result, ["geo", "geocode"]))).rejects.toMatchObject({ code: "FORBIDDEN", reason: "host-not-allowed" });
  });
});
