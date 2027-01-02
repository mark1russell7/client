import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as root from "./index.js";
import { geoModule } from "./module.js";

describe("the package root", () => {
  it("gives the module, the procedures and the plain functions", () => {
    expect(root.geoModule).toBe(geoModule);
    expect(root.geoProcedures.length).toBeGreaterThan(0);
    for (const name of ["createGeoModule", "geocode", "drivingRoute", "greatCircleKm", "geohash", "decodeGeohash", "project", "fitZoom", "tilesFor", "nwsAlert", "usgsEarthquake", "ipawsAlert"] as const) {
      expect(typeof root[name], name).toBe("function");
    }
    expect(root.EARTH_RADIUS_KM).toBe(6371);
    const cell = root.decodeGeohash(root.geohash({ lat: 10, lon: 20 }));
    expect(cell.south <= 10 && 10 <= cell.north && cell.west <= 20 && 20 <= cell.east).toBe(true);
  });
});

/** The folder of the source. */
const source = dirname(fileURLToPath(import.meta.url));

/** This function gives the packages that an entry loads at run time, over all its local modules. A type import loads nothing. */
async function packagesOf(entry: string): Promise<string[]> {
  const packages = new Set<string>();
  const seen = new Set<string>();
  const open = [join(source, entry)];
  for (let file = open.pop(); file !== undefined; file = open.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const [, typeOnly, name = ""] of (await readFile(file, "utf8")).matchAll(/^(?:import|export) (type )?[^;]*?from "([^"]+)";/gm)) {
      if (typeOnly !== undefined) continue;
      if (name.startsWith(".")) open.push(resolve(dirname(file), name.replace(/\.js$/, ".ts")));
      else packages.add(name);
    }
  }
  return [...packages].sort();
}

describe("the small entries", () => {
  it("load no procedure and no schema library", async () => {
    // The root loads them, so the probe sees them
    expect(await packagesOf("index.ts")).toEqual(expect.arrayContaining(["zod"]));
    for (const entry of ["mercator.ts", "us.ts"]) {
      const packages = await packagesOf(entry);
      expect(packages.length, entry).toBeGreaterThan(0);
      expect(packages.filter((name) => name === "zod" || name.startsWith("@procedures/client") || name.startsWith("polite-crawler")), entry).toEqual([]);
    }
  });

  it("have a path in the exports of the package, and their names are also in the root", async () => {
    const { exports } = JSON.parse(await readFile(join(source, "../package.json"), "utf8")) as { exports: Record<string, unknown> };
    for (const [path, entry] of [["./mercator", await import("./mercator.js")], ["./us", await import("./us.js")]] as const) {
      expect(exports, path).toHaveProperty([path]);
      expect(root).toMatchObject(entry);
    }
  });
});

describe("the deprecated names", () => {
  it("go in the version that their texts give: this test fails at that version", async () => {
    const [major = 0, minor = 0] = (JSON.parse(await readFile(join(source, "../package.json"), "utf8")) as { version: string }).version.split(".").map(Number);
    const texts = await Promise.all(["distance.ts", "geo.ts", "geohash.ts", "procedures.ts"].map((file) => readFile(join(source, file), "utf8")));
    const removals = texts.flatMap((text) => text.split("@deprecated").slice(1).map((part) => /goes in version (\d+)\.(\d+)\.0/.exec(part.split("*/")[0] ?? "")));
    expect(removals.length).toBeGreaterThan(8);
    for (const removal of removals) {
      expect(removal).not.toBeNull();
      expect(major * 1000 + minor).toBeLessThan(Number(removal?.[1]) * 1000 + Number(removal?.[2]));
    }
  });
});
