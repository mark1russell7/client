/**
 * The tests of the generated procedures of the entries `/admin1`, `/fips`, `/projection` and `/shapefile` of `@mark1russell7/geo`.
 * Each procedure gives the value of the function of its entry, through JSON.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as admin1 from "@mark1russell7/geo/admin1";
import * as fips from "@mark1russell7/geo/fips";
import * as projection from "@mark1russell7/geo/projection";
import * as shapefile from "@mark1russell7/geo/shapefile";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { geoAdmin1Manifest, geoFipsManifest, geoModule, geoProjectionManifest, geoShapefileManifest } from "./module.js";

const registry = createRegistry(geoModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["geo", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

const MANIFESTS = [geoAdmin1Manifest, geoFipsManifest, geoProjectionManifest, geoShapefileManifest];
const albany = { lat: 42.6526, lon: -73.7562 };
/** The zone of New York East in the State Plane Coordinate System. */
const zone = projection.statePlaneZone("3101")!;
const PLANE = projection.toStatePlane(zone, albany);
const DIVISION = admin1.ADMIN1.find(({ iso3166 }) => iso3166 === "US-NY")!;

/** A `.shp` file with one polygon: a square of 2 by 2 with its corner at (1, 1). The rings of a shapefile turn clockwise. */
function squareShp(): Uint8Array {
  const ring = [[1, 1], [1, 3], [3, 3], [3, 1], [1, 1]] as const;
  const bytes = new Uint8Array(shapefile.SHP_HEADER_BYTES + shapefile.SHP_RECORD_HEADER_BYTES + 48 + ring.length * 16);
  const view = new DataView(bytes.buffer);
  const box = (at: number): void => [1, 1, 3, 3].forEach((value, index) => view.setFloat64(at + index * 8, value, true));
  view.setInt32(0, 9994);
  view.setInt32(24, bytes.length / 2);
  view.setInt32(28, 1000, true);
  view.setInt32(32, shapefile.SHAPE_TYPES.polygon, true);
  box(36);
  view.setInt32(100, 1);
  view.setInt32(104, (bytes.length - 108) / 2);
  view.setInt32(108, shapefile.SHAPE_TYPES.polygon, true);
  box(112);
  view.setInt32(144, 1, true);
  view.setInt32(148, ring.length, true);
  ring.forEach(([x, y], index) => {
    view.setFloat64(156 + index * 16, x, true);
    view.setFloat64(164 + index * 16, y, true);
  });
  return bytes;
}

/** A `.dbf` file with the fields `NAME` (text of 6) and `POP` (number of 5), and one record. */
function onePlaceDbf(): Uint8Array {
  const bytes = new Uint8Array(97 + 12);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string): void => bytes.set(new TextEncoder().encode(value), at);
  bytes[0] = 3;
  view.setUint32(4, 1, true);
  view.setUint16(8, 97, true);
  view.setUint16(10, 12, true);
  text(32, "NAME");
  text(43, "C");
  bytes[48] = 6;
  text(64, "POP");
  text(75, "N");
  bytes[80] = 5;
  bytes[96] = 0x0d;
  text(97, " Albany  101");
  return bytes;
}

const SHP = squareShp();
const SHP_RECORD = shapefile.readShpRecord(SHP, 100);
const DBF = onePlaceDbf();
const DBF_HEADER = shapefile.readDbfHeader(DBF);
const bytesOf = (bytes: Uint8Array): number[] => [...bytes];

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  "admin1.admin1OfGeonameId": [{ geonameId: DIVISION.geonameId }, DIVISION],
  "admin1.admin1OfIso3166": [{ code: "us-ny" }, admin1.admin1OfIso3166("US-NY")],
  "fips.countryOfFips": [{ code: "gm" }, fips.countryOfFips("GM")],
  "fips.fipsOfCountry": [{ code: "DE" }, fips.fipsOfCountry("DE")],
  "projection.fromStatePlane": [{ zone, point: PLANE }, projection.fromStatePlane(zone, PLANE)],
  "projection.statePlaneZone": [{ fips: "3101" }, zone],
  "projection.toStatePlane": [{ zone, point: albany }, PLANE],
  "shapefile.dbfRecordOffset": [{ header: DBF_HEADER, index: 2 }, 121],
  "shapefile.readDbfHeader": [{ bytes: bytesOf(DBF) }, DBF_HEADER],
  "shapefile.readDbfRecord": [{ bytes: bytesOf(DBF), header: DBF_HEADER, offset: 97 }, { NAME: "Albany", POP: 101 }],
  "shapefile.readShpHeader": [{ bytes: bytesOf(SHP) }, { shapeType: 5, fileBytes: SHP.length, bbox: [1, 1, 3, 3] }],
  "shapefile.readShpRecord": [{ bytes: bytesOf(SHP), offset: 100 }, SHP_RECORD],
  "shapefile.shapeGeometry": [{ record: SHP_RECORD }, shapefile.shapeGeometry(SHP_RECORD)],
  "shapefile.shapeKind": [{ shapeType: 15 }, "polygon"],
  "shapefile.shpRecordBytes": [{ bytes: bytesOf(SHP), offset: 100 }, SHP.length - 100],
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
    const functions = [admin1, fips, projection, shapefile].flatMap((entry) => Object.entries(entry).filter(([, value]) => typeof value === "function").map(([name]) => name));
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

  it("read a polygon and its attributes from the bytes of a shapefile, with only calls", async () => {
    const record = await call<{ number: number }>("shapefile.readShpRecord", { bytes: bytesOf(SHP), offset: 100 });
    const geometry = await call<{ type: string; coordinates: number[][][] }>("shapefile.shapeGeometry", { record });
    expect(geometry.type).toBe("Polygon");
    expect(geometry.coordinates[0]).toHaveLength(5);
    const header = await call("shapefile.readDbfHeader", { bytes: bytesOf(DBF) });
    const offset = await call<number>("shapefile.dbfRecordOffset", { header, index: record.number - 1 });
    expect(await call("shapefile.readDbfRecord", { bytes: bytesOf(DBF), header, offset })).toEqual({ NAME: "Albany", POP: 101 });
  });

  it("refuse the bytes of another format, and a value that is no byte", async () => {
    await expect(call("shapefile.readShpHeader", { bytes: Array.from({ length: 100 }, () => 0) })).rejects.toThrow(/9994/);
    await expect(call("shapefile.readShpHeader", { bytes: [256] })).rejects.toThrow(/bytes/);
    expect(await call("shapefile.shpRecordBytes", { bytes: [0, 0], offset: 0 })).toBeNull();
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
      { path: ["geo", "shapefile", "shapeKind"], input: { shapeType: 5 } },
    ],
  },
);
