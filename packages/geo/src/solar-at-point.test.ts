/**
 * The procedure geo.solarAtPoint: one GET to the PVGIS API, at the pace of its host.
 */
import { InvocationError, createRegistry, invokePath, outputValue } from "@procedures/client";
import type { Pace } from "polite-crawler/api";
import { HostScheduler } from "polite-crawler/politeness";
import { describe, expect, it, vi } from "vitest";
import { pvgisAnswer, pvgisPlaneAnswer } from "../test/fixtures/pvgis.js";
import { createGeoModule } from "./module.js";
import type { GeoFetch } from "./polite.js";
import { geoSolarAtPoint } from "./procedures/geo/solarAtPoint.js";
import { PVGIS_ATTRIBUTION, PVGIS_HOST } from "./solar.js";

const userAgent = "test-app/1.0 (test@example.org)";
const topeka = { lat: 39.05, lon: -95.68, userAgent };

/** A pace on a test clock: each rest moves the clock, and no test waits. */
function testPace(): Pace {
  let time = 1_000_000;
  const clock = { now: () => time, sleep: async (ms: number) => void (time += ms) };
  return { scheduler: new HostScheduler(clock, 4), now: clock.now };
}

/** A fetch that records each request, and gives one answer. */
function recordingFetch(body: unknown, status = 200) {
  const requests: { url: string; method: string | undefined; headers: Record<string, string> }[] = [];
  const fetch: GeoFetch = async (url, init) => {
    requests.push({ url, method: init.method, headers: init.headers });
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return { ok: status === 200, status, headers: { "content-type": "application/json" }, text: async () => text, json: async () => JSON.parse(text) as unknown };
  };
  return { fetch, requests };
}

describe("geo.solarAtPoint", () => {
  it("sends one GET of the point to PVGIS, and gives the rows, the means and the yearly total", async () => {
    const { fetch, requests } = recordingFetch(pvgisAnswer);
    const output = await geoSolarAtPoint(topeka, { fetch, pace: testPace() });
    expect(requests).toHaveLength(1);
    const url = new URL(requests[0]?.url ?? "");
    expect(url.hostname).toBe(PVGIS_HOST);
    expect(url.pathname).toBe("/api/v5_2/MRcalc");
    expect(url.searchParams.get("raddatabase")).toBe("PVGIS-NSRDB");
    expect(url.searchParams.has("selectrad")).toBe(false);
    expect(requests[0]?.method ?? "GET").toBe("GET");
    expect(requests[0]?.headers).toMatchObject({ "user-agent": userAgent });
    expect(output.rows).toHaveLength(24);
    expect(output.means).toHaveLength(12);
    expect(output.yearly).toEqual({ horizontal: 1625.09, optimal: 1888.39, plane: null });
    expect(output.attribution).toBe(PVGIS_ATTRIBUTION);
  });

  it("asks for the plane at the angle of the input, and fails for a status other than 200", async () => {
    const { fetch, requests } = recordingFetch(pvgisPlaneAnswer);
    const output = await geoSolarAtPoint({ ...topeka, angle: 30 }, { fetch, pace: testPace() });
    expect(new URL(requests[0]?.url ?? "").searchParams.get("angle")).toBe("30.00");
    expect(output.planeAngle).toBe(30);
    expect(output.yearly.plane).toBe(1882.09);
    const missing = recordingFetch(pvgisAnswer).fetch;
    await expect(geoSolarAtPoint({ ...topeka, angle: 30 }, { fetch: missing, pace: testPace() })).rejects.toThrow(/H\(i\)_m/);
    const status = { message: "Location over the sea. Please, check your input.", status: 400 };
    await expect(geoSolarAtPoint(topeka, { fetch: recordingFetch(status, 400).fetch, pace: testPace() })).rejects.toThrow(/PVGIS gave 400/);
  });

  it("is a procedure of the module that reads the network, and keeps the refusal of the host policy", async () => {
    const registry = createRegistry(createGeoModule({ fetch: recordingFetch(pvgisAnswer).fetch, pace: testPace() }));
    const path = ["geo", "solarAtPoint"];
    expect(registry.get(path)?.metadata.effects).toEqual({ reads: ["network"], writes: [] });
    const output = (await outputValue(await invokePath(path, topeka, { registry }), path)) as { database: string; means: unknown[] };
    expect(output.database).toBe("PVGIS-NSRDB");
    expect(output.means).toHaveLength(12);
    const refusal = new InvocationError("FORBIDDEN", "the host is not allowed", ["http", "request"], "host-not-allowed");
    const refused = createRegistry(createGeoModule({ fetch: vi.fn<GeoFetch>(async () => Promise.reject(refusal)), pace: testPace() }));
    await expect(invokePath(path, topeka, { registry: refused }).then((result) => outputValue(result, path))).rejects.toMatchObject({ code: "FORBIDDEN", reason: "host-not-allowed" });
  });

  it("refuses a point off the map and a database that the version does not have, before a request", async () => {
    const fetch = vi.fn<GeoFetch>();
    const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
    const path = ["geo", "solarAtPoint"];
    const call = (input: unknown) => invokePath(path, input, { registry }).then((result) => outputValue(result, path));
    await expect(call({ ...topeka, lat: 91 })).rejects.toThrow(/lat/);
    await expect(call({ ...topeka, version: "5.3" })).rejects.toThrow(/database/);
    await expect(call({ ...topeka, database: "PVGIS-SARAH3" })).rejects.toThrow(/database/);
    await expect(call({ ...topeka, angle: 120 })).rejects.toThrow(/angle/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
