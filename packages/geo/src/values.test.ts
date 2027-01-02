/**
 * The hand-written procedures of the functions of `@mark1russell7/geo` that the generator cannot
 * wrap: the three `parse*` functions and `lineReference`. Each gate compares the procedure with the
 * function of the home, through JSON, as a call over a transport gives it.
 */

import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { context, SpanKind } from "@opentelemetry/api";
import * as home from "@mark1russell7/geo";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGeoModule, geoManifest, geoModule } from "./module.js";

const registry = createRegistry(geoModule);
const call = async (name: string, input: unknown): Promise<unknown> =>
  JSON.parse(JSON.stringify(await outputValue(await invokePath(["geo", name], input, { registry }), ["geo", name]))) as unknown;

/** The JSON form of a `Result` of the home: an error becomes a record. */
function jsonForm(result: ReturnType<typeof home.parseLatLon | typeof home.parseGeoJson>): unknown {
  if (result.tag === "ok") return JSON.parse(JSON.stringify(result)) as unknown;
  const { name, code, path, message } = result.error;
  return { tag: "err", error: { name, code, path, message } };
}

const point: home.Point = { type: "Point", coordinates: [-71.06, 42.36] };
/** A Feature with a member that GeoJSON does not name. The parse keeps it. */
const feature = { type: "Feature", geometry: point, properties: { id: 7 }, foreign: "kept" };
const openRing = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] };

describe("geo.parseLatLon, geo.parseGeometry and geo.parseGeoJson", () => {
  it("gives the value of the function of the home, with each foreign member", async () => {
    expect(await call("parseLatLon", { value: { lat: 1, lon: 190 } })).toEqual({ tag: "ok", value: { lat: 1, lon: -170 } });
    expect(await call("parseGeometry", { value: point })).toEqual({ tag: "ok", value: point });
    expect(await call("parseGeoJson", { value: feature })).toEqual({ tag: "ok", value: feature });
  });

  it("gives each refusal as a record with the code and the path of the GeoError", async () => {
    expect(await call("parseLatLon", { value: { lat: 91, lon: 0 } })).toEqual({
      tag: "err",
      error: { name: "GeoError", code: "latitude-range", path: "", message: "The latitude 91 is not from -90 to 90" },
    });
    expect(await call("parseGeometry", { value: feature })).toEqual(jsonForm(home.parseGeometry(feature)));
    const nested = { type: "FeatureCollection", features: [{ type: "Feature", geometry: openRing, properties: null }] };
    const refused = await call("parseGeoJson", { value: nested });
    expect(refused).toEqual(jsonForm(home.parseGeoJson(nested)));
    expect(refused).toMatchObject({ tag: "err", error: { code: "ring-not-closed", path: expect.stringContaining("features[0]") } });
  });

  it("gives the result of the home for each JSON value", async () => {
    const latLonLike = fc.record({ lat: fc.double({ min: -200, max: 200, noNaN: true }), lon: fc.double({ min: -600, max: 600, noNaN: true }) });
    await fc.assert(
      fc.asyncProperty(fc.oneof(fc.jsonValue(), latLonLike), async (drawn) => {
        const value = JSON.parse(JSON.stringify(drawn)) as unknown;
        expect(await call("parseLatLon", { value })).toEqual(jsonForm(home.parseLatLon(value)));
        expect(await call("parseGeoJson", { value })).toEqual(jsonForm(home.parseGeoJson(value)));
      }),
      { seed: seedOf("geo: parse"), numRuns: 60 },
    );
  });
});

describe("geo.lineReference", () => {
  const line: home.Position[] = [[-71.06, 42.36], [-71.05, 42.37], [-71.03, 42.37]];
  const nearestTo = [{ lat: 42.365, lon: -71.05 }, { lat: 42.371, lon: -71.04 }];
  const pointsAt = [{ alongMeters: 100 }, { alongMeters: 1500, offsetMeters: -5 }];

  it("answers many queries of one line as the reference of the home does", async () => {
    const reference = home.lineReference(line);
    expect(await call("lineReference", { line, nearestTo, pointsAt })).toEqual({
      lengthMeters: reference.lengthMeters,
      nearest: nearestTo.map((query) => reference.nearest(query)),
      points: pointsAt.map((query) => reference.pointAt(query.alongMeters, query.offsetMeters)),
    });
  });

  it("gives the length with no query, and refuses a line of one position", async () => {
    expect(await call("lineReference", { line })).toEqual({ lengthMeters: home.lineReference(line).lengthMeters, nearest: [], points: [] });
    await expect(call("lineReference", { line: [line[0]] })).rejects.toThrow();
  });

  it("refuses a list over the limit, and a line with more work than one call can do", async () => {
    const along = (count: number): home.Position[] => Array.from({ length: count }, (_, index) => [index / 1_000, 42]);
    const queries = (count: number): { alongMeters: number }[] => Array.from({ length: count }, () => ({ alongMeters: 1 }));
    await expect(call("lineReference", { line: along(100_001) })).rejects.toThrow(/100000/);
    await expect(call("lineReference", { line, pointsAt: queries(100_001) })).rejects.toThrow(/100000/);
    await expect(call("lineReference", { line: along(20_001), pointsAt: queries(1_000) })).rejects.toThrow(/give fewer queries/);
  });
});

describe("the hand-written forms in the modules and the manifest", () => {
  const NAMES = ["parseGeoJson", "parseGeometry", "parseLatLon", "lineReference"];

  it("exempts each of these functions from the generator, so no two procedures have one path", () => {
    for (const name of NAMES) expect(geoManifest.exempt.find((exemption) => exemption.name === name)?.reason).toBe("overlay");
  });

  it("has them with no effect, also in the module with the settings of the host", () => {
    const hosted = createRegistry(createGeoModule({ fetch: async () => Response.json([]) }));
    for (const name of NAMES) {
      expect(registry.get(["geo", name])?.metadata.effects).toEqual({ reads: [], writes: [] });
      expect(hosted.get(["geo", name])).toBeDefined();
    }
  });
});

describe("the telemetry of a call", () => {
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

  it("gives one server span for each call, with no value of the input", async () => {
    const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
    const traced = async (name: string, input: unknown): Promise<unknown> => outputValue(await invokePath(["geo", name], input, { registry, interceptors }));
    await traced("parseGeoJson", { value: { type: "secret-7919123" } });
    await traced("lineReference", { line: [[-71.7919123, 42.36], [-71.05, 42.37]] });

    const spans = await capture.spans();
    for (const name of ["parseGeoJson", "lineReference"]) {
      const named = spans.filter((span) => span.name === `geo.${name}` && span.kind === SpanKind.SERVER);
      expect(named).toHaveLength(1);
      expect(named[0]?.attributes["rpc.method"]).toBe(`geo.${name}`);
    }
    for (const span of spans) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain("7919123");
    }
  });
});
