/**
 * The tests of the generated procedures of the entries `/admin1`, `/fips` and `/projection` of `@mark1russell7/geo`.
 * Each procedure gives the value of the function of its entry, through JSON.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as admin1 from "@mark1russell7/geo/admin1";
import * as fips from "@mark1russell7/geo/fips";
import * as projection from "@mark1russell7/geo/projection";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { geoAdmin1Manifest, geoFipsManifest, geoModule, geoProjectionManifest } from "./module.js";

const registry = createRegistry(geoModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["geo", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

const MANIFESTS = [geoAdmin1Manifest, geoFipsManifest, geoProjectionManifest];
const albany = { lat: 42.6526, lon: -73.7562 };
/** The zone of New York East in the State Plane Coordinate System. */
const zone = projection.statePlaneZone("3101")!;
const PLANE = projection.toStatePlane(zone, albany);
const DIVISION = admin1.ADMIN1.find(({ iso3166 }) => iso3166 === "US-NY")!;

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  "admin1.admin1OfGeonameId": [{ geonameId: DIVISION.geonameId }, DIVISION],
  "admin1.admin1OfIso3166": [{ code: "us-ny" }, admin1.admin1OfIso3166("US-NY")],
  "fips.countryOfFips": [{ code: "gm" }, fips.countryOfFips("GM")],
  "fips.fipsOfCountry": [{ code: "DE" }, fips.fipsOfCountry("DE")],
  "projection.fromStatePlane": [{ zone, point: PLANE }, projection.fromStatePlane(zone, PLANE)],
  "projection.statePlaneZone": [{ fips: "3101" }, zone],
  "projection.toStatePlane": [{ zone, point: albany }, PLANE],
};

describe("the generated procedures of the entries of @mark1russell7/geo", () => {
  it.each(Object.entries(CASES))("geo.%s gives the value of its function", async (name, [input, value]) => {
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a case for each procedure, and each procedure has no effect", () => {
    const procedures = MANIFESTS.flatMap((manifest) => manifest.procedures);
    expect(procedures.map(({ path }) => path.slice(1).join(".")).sort()).toEqual(Object.keys(CASES).sort());
    for (const procedure of procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
  });

  it("have a procedure or a decision for each function of the entries", () => {
    const functions = [admin1, fips, projection].flatMap((entry) => Object.entries(entry).filter(([, value]) => typeof value === "function").map(([name]) => name));
    const decided = Object.keys(unwrapped.homes["@mark1russell7/geo/projection"]);
    expect([...MANIFESTS.flatMap((manifest) => manifest.procedures.map(({ name }) => name)), ...decided].sort()).toEqual(functions.sort());
    expect(MANIFESTS.flatMap((manifest) => manifest.exempt.map(({ name }) => name)).sort()).toEqual(decided.sort());
  });

  it("give a point of a zone back from its plane, with only calls", async () => {
    const named = await call("projection.statePlaneZone", { fips: "3101" });
    await fc.assert(
      fc.asyncProperty(fc.double({ min: 41, max: 45, noNaN: true }), fc.double({ min: -75.5, max: -73.3, noNaN: true }), async (lat, lon) => {
        const point = await call("projection.toStatePlane", { zone: named, point: { lat, lon } });
        const back = await call<{ lat: number; lon: number }>("projection.fromStatePlane", { zone: named, point });
        expect(back.lat).toBeCloseTo(lat, 9);
        expect(back.lon).toBeCloseTo(lon, 9);
      }),
      { seed: seedOf("geo: state plane"), numRuns: 100 },
    );
  });

  it("give null for a code that no list has, and refuse an input that does not match the schema", async () => {
    expect(await call("fips.countryOfFips", { code: "??" })).toBeNull();
    expect(await call("projection.statePlaneZone", { fips: "0000" })).toBeNull();
    expect(await call("admin1.admin1OfIso3166", { code: "??" })).toEqual([]);
    await expect(call("projection.toStatePlane", { zone, point: { lat: "42", lon: -73 } })).rejects.toThrow(/lat/);
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/geo, the other entries",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["geo", "admin1", "admin1OfIso3166"], input: { code: "secret-code" }, secret: "secret-code" },
      { path: ["geo", "projection", "statePlaneZone"], input: { fips: 7654321 }, error: "VALIDATION_ERROR", secret: "7654321" },
    ],
  },
);
