/**
 * The tool surface of the assistant bundle (roadmap R48). The list of tools is what Claude can
 * call when a host opts in, so this test pins it: change it only on purpose.
 */

import { describe, expect, it } from "vitest";
import { createRegistry, effectsOf, invokePath, jsonSchemaOf, outputValue, registerModules, surfaceRule, type AnyProcedure } from "@procedures/client";
import { proceduresWithoutText } from "@procedures/compiler";
import { isHostNotAllowed } from "@procedures/http";
import geoModule, { geoAdmin1Manifest, geoFipsManifest, geoManifest, geoProjectionManifest, geoShapefileManifest } from "@procedures/geo/module";
import icsModule from "@procedures/ics/module";
import { bundleAssistantModule, mcpExclude, mcpHostModules, mcpNamespaces } from "./module.js";

const TOOLS = [
  "exif.read",
  "geo.archivedAlerts",
  "geo.areaSquareMeters",
  "geo.bboxCenter",
  "geo.bboxContains",
  "geo.bboxGrowKm",
  "geo.bboxGrowMeters",
  "geo.bboxIntersects",
  "geo.bboxOfGeoJson",
  "geo.bboxOfPoints",
  "geo.beamRatio",
  "geo.bufferKm",
  "geo.bufferMeters",
  "geo.centralAngleRadians",
  "geo.circleKm",
  "geo.circleMeters",
  "geo.commonAreaSquareMeters",
  "geo.compassPoint",
  "geo.decodeGeohash",
  "geo.densify",
  "geo.destinationKm",
  "geo.destinationMeters",
  "geo.distance",
  "geo.distanceBetweenGeometriesKm",
  "geo.distanceBetweenGeometriesMeters",
  "geo.distanceKm",
  "geo.distanceMeters",
  "geo.distanceToGeometryKm",
  "geo.distanceToGeometryMeters",
  "geo.earthquakes",
  "geo.elevation",
  "geo.followsRightHandRule",
  "geo.fromGeoJsonBBox",
  "geo.fromPosition",
  "geo.fromUnitVector",
  "geo.geocode",
  "geo.geodesicDirect",
  "geo.geodesicInverse",
  "geo.geohash",
  "geo.geohashNeighbor",
  "geo.geohashNeighbors",
  "geo.geohashesInBBox",
  "geo.gridRegion",
  "geo.groupsWithinKm",
  "geo.horizonAngle",
  "geo.horizonAt",
  "geo.horizonShade",
  "geo.initialBearing",
  "geo.intermediatePoint",
  "geo.joinLines",
  "geo.latLon",
  "geo.lengthNearLines",
  "geo.lineOfSight",
  "geo.locatePoint",
  "geo.nearestNode",
  "geo.nearestOnLine",
  "geo.normalizeLon",
  "geo.overlapAreaSquareMeters",
  "geo.places",
  "geo.planeFit",
  "geo.pointAlongLine",
  "geo.polygonIntersectsBBox",
  "geo.polygonsIntersect",
  "geo.rewind",
  "geo.ringWinding",
  "geo.roadGraph",
  "geo.route",
  "geo.routeLine",
  "geo.routeSteps",
  "geo.simplifyLines",
  "geo.simplifyRegions",
  "geo.slopeAspect",
  "geo.snapToRoad",
  "geo.soilAtPoint",
  "geo.solarAtPoint",
  "geo.sunDay",
  "geo.sunPath",
  "geo.sunPosition",
  "geo.table",
  "geo.toGeoJsonBBox",
  "geo.toPosition",
  "geo.toUnitVector",
  "geo.trip",
  "geo.usState",
  "geo.usStateBox",
  "geo.usStatesNear",
  "geo.viewshed",
  "geo.wayAccess",
  "geo.weatherAlerts",
  "ics.occurrences",
  "ics.parse",
  "ics.write",
  "mail.parse",
  "weather.forecast",
];

/** The manifest of each entry of `geo`. The gates below read all of them. */
const GEO_MANIFESTS = [geoManifest, geoAdmin1Manifest, geoFipsManifest, geoProjectionManifest, geoShapefileManifest];

/** The fields of the input, and of an object output, of a registered procedure with no description, as the MCP server lists them. */
function fieldsWithoutDescription(procedure: AnyProcedure): string[] {
  const missing = (schema: Record<string, unknown> | undefined, side: string): string[] => {
    if (schema === undefined || schema["type"] !== "object") return [];
    const properties = (schema["properties"] ?? {}) as Record<string, { description?: string }>;
    return Object.entries(properties)
      .filter(([, property]) => !property.description)
      .map(([name]) => `${side}.${name}`);
  };
  return [...missing(jsonSchemaOf(procedure.input), "input"), ...missing(jsonSchemaOf(procedure.output, { io: "output" }), "output")];
}

describe("bundle-assistant", () => {
  const registry = createRegistry(bundleAssistantModule);
  const exposed = surfaceRule({ namespaces: mcpNamespaces, exclude: mcpExclude });
  const tools = registry
    .getAll()
    .filter((procedure) => procedure.handler && exposed(procedure.path))
    .map((procedure) => procedure.path.join("."))
    .sort();

  it("gives exactly the pinned tools", () => {
    expect(tools).toEqual(TOOLS);
  });

  it("keeps out the procedures that can carry data out, give a very large result or read a private mailbox", () => {
    for (const key of ["ics.fetch", "mail.headers", "geo.arcgisFeatures", "geo.ogcFeatures", "geo.osmFeatures"]) {
      expect(registry.get(key.split("."))?.handler, key).toBeDefined();
      expect(tools).not.toContain(key);
    }
    for (const key of ["notify.send", "restic.run", "tailscale.run"]) expect(registry.get(key.split("."))).toBeUndefined();
  });

  it("has the generated procedures of geo, and each one with text for each field is a tool", () => {
    const generated = GEO_MANIFESTS.flatMap((manifest) => manifest.procedures.map((procedure) => procedure.path.join(".")));
    const withoutText = new Set(GEO_MANIFESTS.flatMap(proceduresWithoutText));
    expect(generated).toEqual(expect.arrayContaining(["geo.distanceKm", "geo.admin1.admin1OfIso3166", "geo.fips.countryOfFips", "geo.projection.toStatePlane", "geo.shapefile.readShpHeader"]));
    for (const key of generated) {
      expect(registry.get(key.split("."))?.handler, key).toBeDefined();
      expect(tools.includes(key), key).toBe(!withoutText.has(key));
    }
  });

  // The gate: a generated procedure is a tool only when the model can read the text of each field.
  // It reads the schemas of the registered procedures, so it does not trust the rule of the bundle.
  it("refuses a generated procedure in the tools when a field of its input or of its object output has no description", () => {
    const generated = new Set(GEO_MANIFESTS.flatMap((manifest) => manifest.procedures.map((procedure) => procedure.path.join("."))));
    const undescribed: string[] = [];
    for (const key of tools.filter((tool) => generated.has(tool))) {
      undescribed.push(...fieldsWithoutDescription(registry.get(key.split("."))!).map((field) => `${key} ${field}`));
    }
    expect(undescribed).toEqual([]);
  });

  // Audit pass 2 (O55): before, these procedures fetched each URL of their caller with the global fetch
  it("sends the requests of its network procedures through the host policy, with mcpHostModules first", async () => {
    // The dev-tools server builds its registry so
    const host = createRegistry(...mcpHostModules, bundleAssistantModule);
    // geo.arcgisFeatures and geo.ogcFeatures have one host: geo examines the host policy before its pace, so a refusal does not wait
    const calls: Array<[string, unknown]> = [
      ["geo.geocode", { query: "x", userAgent: "test/1.0", baseUrl: "http://127.0.0.1:8080" }],
      ["geo.route", { from: { lat: 0, lon: 0 }, to: { lat: 1, lon: 1 }, baseUrl: "http://169.254.169.254" }],
      ["geo.osmFeatures", { bbox: { west: 0, south: 0, east: 0.01, north: 0.01 }, selectors: [{ key: "amenity" }], userAgent: "test/1.0", baseUrl: "http://127.0.0.1:8080/api/interpreter" }],
      ["geo.arcgisFeatures", { layerUrl: "http://10.0.0.5/arcgis/rest/services/Zones/FeatureServer/0", bbox: { west: 0, south: 0, east: 0.01, north: 0.01 }, userAgent: "test/1.0" }],
      ["geo.ogcFeatures", { itemsUrl: "http://10.0.0.5/collections/lakes/items", bbox: { west: 0, south: 0, east: 0.01, north: 0.01 }, userAgent: "test/1.0" }],
      ["weather.forecast", { lat: 0, lon: 0, baseUrl: "http://10.0.0.5" }],
      ["ics.fetch", { url: "http://[::1]:5232/calendar.ics" }],
    ];
    for (const [key, input] of calls) {
      const path = key.split(".");
      const error = await invokePath(path, input, { registry: host })
        .then((output) => outputValue(output, path))
        .then(
          () => undefined,
          (caught: unknown) => caught
        );
      expect(isHostNotAllowed(error), key).toBe(true);
    }
  });

  // mark registers the module of each package, one package at a time, in one registry
  it("registers next to the default modules of geo and ics, one package at a time", () => {
    const shared = createRegistry(bundleAssistantModule);
    expect(() => registerModules(shared, [geoModule])).not.toThrow();
    expect(() => registerModules(shared, [icsModule])).not.toThrow();
    expect(shared.get(["weather", "forecast"])?.handler).toBeDefined();
  });

  it("has tools that change nothing", () => {
    for (const key of TOOLS) {
      const effects = effectsOf(registry.get(key.split("."))!);
      expect(effects?.writes, key).toEqual([]);
    }
  });
});
