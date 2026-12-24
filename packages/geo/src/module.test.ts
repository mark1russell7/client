import * as home from "@mark1russell7/geo";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { createGeoModule, geoAdmin1Manifest, geoFipsManifest, geoHomeProcedures, geoManifest, geoModule, geoProjectionManifest, geoShapefileManifest } from "./module.js";

const registry = createRegistry(geoModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["geo", name], input, { registry }), ["geo", name])) as T;

/**
 * The functions of the home with an output that is not JSON. Each entry gives the reason, and the procedures that give
 * the same result as JSON. An empty list tells that the home has no JSON form of the function.
 */
const NOT_JSON: Readonly<Record<string, { readonly why: string; readonly jsonForms: readonly string[] }>> = {
  simplifyRegionsSteps: { why: "The output is a Generator, so a caller can give the event loop a turn between steps.", jsonForms: ["simplifyRegions"] },
};

const boston = { lat: 42.3601, lon: -71.0589 };
const newYork = { lat: 40.7128, lon: -74.006 };

describe("the functions of the home that a hand-written procedure covers", () => {
  it("have the procedure that the list of the functions names", () => {
    const named = Object.values(unwrapped.homes["@mark1russell7/geo"]).flatMap((entry) => ("procedure" in entry ? [entry.procedure] : []));
    expect(named.length).toBeGreaterThan(0);
    const paths = geoModule.procedures.map((procedure) => procedure.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(named));
  });
});

describe("the generated procedures of @procedures/geo", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("distanceKm", { a: boston, b: newYork })).toBe(home.distanceKm(boston, newYork));
    expect(await call("initialBearing", { from: boston, to: newYork })).toBe(home.initialBearing(boston, newYork));
    expect(await call("destinationKm", { from: boston, bearingDegrees: 225, distance: 300 })).toEqual(home.destinationKm(boston, 225, 300));
    expect(await call("bboxOfPoints", { points: [boston, newYork] })).toEqual(home.bboxOfPoints([boston, newYork]));
    expect(await call("decodeGeohash", { hash: "drt2z" })).toEqual(home.decodeGeohash("drt2z"));
  });

  it("calls the function that pointLocator and regionSimplifier give, with the inputs of the two calls", async () => {
    const square: home.Polygon = { type: "Polygon", coordinates: [[[-72, 41], [-70, 41], [-70, 43], [-72, 43], [-72, 41]]] };
    for (const point of [boston, newYork]) {
      expect(await call("pointLocator", { polygon: square, point })).toEqual(home.locatePoint(point, square));
    }
    const regions = [square];
    expect(await call("regionSimplifier", { regions, toleranceKm: 5 })).toEqual(home.simplifyRegions(regions, 5));
    expect(await call("regionSimplifier", { regions, radiusKm: 6371, toleranceKm: 5 })).toEqual(home.simplifyRegions(regions, 5, 6371));
  });

  it("gives the value of geo.distance from geo.distanceKm with the radius 6371", async () => {
    const old = await call<{ km: number }>("distance", { from: boston, to: newYork });
    expect(await call("distanceKm", { a: boston, b: newYork, radiusKm: 6371 })).toBe(old.km);
    const deprecated = registry.get(["geo", "distance"]);
    expect(deprecated?.metadata.deprecated).toBe(true);
  });

  it("keeps the hand-written geo.geohash, and exempts the function of the home with that name", async () => {
    expect(await call<{ hash: string }>("geohash", { point: boston, precision: 5 })).toMatchObject({ hash: home.geohash(boston, 5) });
    expect(geoManifest.procedures.map((procedure) => procedure.name)).not.toContain("geohash");
    expect(geoManifest.exempt.find((exemption) => exemption.name === "geohash")?.reason).toBe("overlay");
  });

  it("names the functions with an output that is not JSON as exemptions", () => {
    // The generator exempts each function of the home with an output that is not JSON. This test fails for a new
    // exemption with no entry in NOT_JSON: give the function a JSON form in the home, or add its reason here.
    for (const exemption of geoManifest.exempt.filter((item) => item.reason === "output-not-json")) {
      expect(NOT_JSON, `${exemption.name} (${exemption.detail}) has an output that is not JSON and no entry in NOT_JSON`).toHaveProperty(exemption.name);
    }
  });

  it("gives the JSON form of each function with an output that is not JSON as a procedure", () => {
    const procedures = geoManifest.procedures.map((procedure) => procedure.name);
    const exempt = new Map(geoManifest.exempt.map((exemption) => [exemption.name, exemption.reason]));
    // An entry for a function that the installed home does not have yet stays, so a new home can go in a later update.
    for (const [name, entry] of Object.entries(NOT_JSON).filter(([name]) => name in home)) {
      expect(exempt.get(name), `${name} is in NOT_JSON, but it is not an exemption of the type`).toBe("output-not-json");
      for (const form of entry.jsonForms) expect(procedures, `the JSON form of ${name}`).toContain(form);
    }
  });

  it("has a procedure with no effect for each other function of the home", () => {
    // The count comes from the home, not from a pinned number: each function of @mark1russell7/geo is a generated
    // procedure or an exemption, so a new function of the home needs no edit of this test (client#766 pinned 45 of 58).
    // A class (for example GeoError) is a function to typeof, but it is no procedure and no exemption.
    const isFunction = (value: unknown): boolean => typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value));
    const functions = Object.keys(home).filter((name) => isFunction((home as Record<string, unknown>)[name]));
    const covered = [...geoManifest.procedures.map((procedure) => procedure.name), ...geoManifest.exempt.map((exemption) => exemption.name)];
    expect([...covered].sort()).toEqual([...functions].sort());
    const entries = [geoManifest, geoAdmin1Manifest, geoFipsManifest, geoProjectionManifest, geoShapefileManifest];
    expect(geoHomeProcedures).toHaveLength(entries.reduce((sum, manifest) => sum + manifest.procedures.length, 0));
    for (const procedure of geoManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
  });

  it("gives the generated procedures also in the module with the settings of the host", () => {
    const hosted = createRegistry(createGeoModule({ fetch: async () => Response.json([]) }));
    expect(hosted.get(["geo", "distanceKm"])).toBeDefined();
    expect(hosted.get(["geo", "geocode"])).toBeDefined();
  });
});
