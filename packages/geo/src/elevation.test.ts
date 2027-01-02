/**
 * The procedure geo.elevation: GET requests to the image service of 3DEP, at the pace of its host.
 */
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MAX_URL_LENGTH } from "./features.js";
import { ELEVATION_ATTRIBUTION, ELEVATION_URL } from "./image.js";
import { createGeoModule } from "./module.js";
import { createGeoPace, type GeoFetch } from "./polite.js";

const userAgent = "test-app/1.0 (test@example.org)";
const path = ["geo", "elevation"];

/** An image service that gives the latitude of each point as its elevation, and no data at the latitude 0. `kept` is the count of samples of an answer. */
function service(status = 200, kept = 1000) {
  let time = 1_000_000;
  const pace = createGeoPace({ now: () => time, sleep: async (ms) => void (time += ms) });
  const requests: { url: URL; at: number; headers: Record<string, string> }[] = [];
  const fetch: GeoFetch = async (address, init) => {
    const url = new URL(address);
    requests.push({ url, at: time, headers: init.headers });
    const { points } = JSON.parse(url.searchParams.get("geometry") ?? "") as { points: [number, number][] };
    const body = { samples: points.map(([, lat], locationId) => ({ locationId, value: lat === 0 ? "NoData" : String(lat), resolution: 1 })).slice(0, kept) };
    return { ok: status === 200, status, headers: {}, text: async () => JSON.stringify(body), json: async () => body };
  };
  const registry = createRegistry(createGeoModule({ fetch, pace }));
  return { registry, requests, call: async (input: unknown) => outputValue(await invokePath(path, input, { registry }), path) };
}

describe("geo.elevation", () => {
  it("gives the elevation of each point and the citation of the data", async () => {
    const { requests, call } = service();
    const points = [{ lat: 42.5, lon: -71.25 }, { lat: 0, lon: 0 }];
    expect(await call({ points, userAgent, interpolation: "nearest" })).toEqual({
      points: [
        { lat: 42.5, lon: -71.25, meters: 42.5, resolution: 1 },
        { lat: 0, lon: 0, meters: null, resolution: 1 },
      ],
      attribution: ELEVATION_ATTRIBUTION,
    });
    expect(requests).toHaveLength(1);
    expect(`${requests[0]?.url.origin}${requests[0]?.url.pathname}`).toBe(`${ELEVATION_URL}/getSamples`);
    expect(requests[0]?.url.searchParams.get("interpolation")).toBe("RSP_NearestNeighbor");
    expect(requests[0]?.headers["user-agent"]).toBe(userAgent);
  });

  it("sends one request for each 100 points, at the pace of the host, and keeps the order", async () => {
    const { requests, call } = service();
    const points = Array.from({ length: 250 }, (_, index) => ({ lat: -89.123456 + index / 10, lon: -179.123456 }));
    const output = (await call({ points, userAgent })) as { points: { lat: number; meters: number }[] };
    expect(output.points.map(({ lat }) => lat)).toEqual(points.map(({ lat }) => lat));
    for (const { lat, meters } of output.points) expect(meters).toBeCloseTo(lat, 5);
    expect(requests).toHaveLength(3);
    for (const { url } of requests) expect(url.href.length).toBeLessThan(MAX_URL_LENGTH);
    expect((requests[1]?.at ?? 0) - (requests[0]?.at ?? 0)).toBeGreaterThanOrEqual(1_000);
  });

  it("tells which points the answer has no sample for, because their elevation is not known", async () => {
    const points = [{ lat: 0, lon: 1 }, { lat: 42.5, lon: -71.25 }];
    expect(await service(200, 1).call({ points, userAgent })).toMatchObject({
      points: [{ meters: null, resolution: 1 }, { meters: null, resolution: null, noSample: true }],
    });
    const { points: none } = (await service(200, 0).call({ points, userAgent })) as { points: { noSample?: boolean }[] };
    expect(none.map(({ noSample }) => noSample)).toEqual([true, true]);
    const { points: all } = (await service().call({ points, userAgent })) as { points: object[] };
    for (const point of all) expect(point).not.toHaveProperty("noSample");
  });

  it("refuses a point that is not on the map, no point and more than 1000 points, and reports a status", async () => {
    const { requests, call } = service(404);
    for (const points of [[{ lat: 91, lon: 0 }], [], Array.from({ length: 1001 }, () => ({ lat: 1, lon: 1 }))]) {
      await expect(call({ points, userAgent })).rejects.toThrow();
    }
    expect(requests).toHaveLength(0);
    await expect(call({ points: [{ lat: 1, lon: 1 }], userAgent })).rejects.toThrow(/USGS elevation service gave 404/);
  });
});

/** A point of a user. Its coordinates are in the URL of the request, and no signal of the call has them. */
const secretPoint = { points: [{ lat: 42.123457, lon: -71.25 }], userAgent };

for (const [name, status, error] of [["a good answer", 200, undefined], ["a status of an error", 404, "HANDLER_ERROR"]] as const) {
  describeCallTelemetry(
    { describe, it, beforeAll, afterAll, expect },
    {
      name: `@procedures/geo, geo.elevation with ${name}`,
      registry: service(status).registry,
      capture: captureTelemetry(),
      cases: [{ path, input: secretPoint, secret: "42.123457", ...(error === undefined ? {} : { error }) }],
    },
  );
}
