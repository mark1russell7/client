/**
 * The coverage floors: one file `coverage-floor.json` in the folder of each package. The file has the
 * lowest permitted percent of each metric. Two branches that add two packages add two files, so they
 * merge with no conflict.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The file of the floor in the folder of a package. */
export const FLOOR_FILE = "coverage-floor.json";

/** The metrics of a coverage summary of vitest. */
export const METRICS = ["lines", "statements", "functions", "branches"] as const;

/** A metric of the coverage summary of vitest. */
export type Metric = (typeof METRICS)[number];

/** The coverage of a package: the percent of each metric. */
export type Totals = Record<Metric, number>;

/** The path of the floor of a package from the root of the repository. */
export function floorName(folder: string): string {
  return `packages/${folder}/${FLOOR_FILE}`;
}

/** This function gives the floor of each package that has one, by the folder in `packages/`. */
export function readFloors(root: string): Record<string, Totals> {
  const packages = join(root, "packages");
  if (!existsSync(packages)) return {};
  return Object.fromEntries(
    readdirSync(packages)
      .sort()
      .filter((folder) => existsSync(join(packages, folder, FLOOR_FILE)))
      .map((folder) => [folder, JSON.parse(readFileSync(join(packages, folder, FLOOR_FILE), "utf8")) as Totals]),
  );
}

/**
 * This function writes the floor of each package below the folder `root`. The paths are the paths of the
 * repository, so a person copies the folder `packages` of an artifact over the repository.
 */
export function writeFloors(root: string, floors: Readonly<Record<string, Partial<Totals>>>): void {
  for (const [folder, floor] of Object.entries(floors)) {
    mkdirSync(join(root, "packages", folder), { recursive: true });
    writeFileSync(join(root, "packages", folder, FLOOR_FILE), `${JSON.stringify(floor, null, 2)}\n`);
  }
}

/** This function gives a floor after a run: each metric goes up to the total, rounded down to one decimal. It never goes down. */
export function raisedFloor(floor: Partial<Totals> | undefined, totals: Totals): Totals {
  return Object.fromEntries(METRICS.map((metric) => [metric, Math.max(floor?.[metric] ?? 0, Math.floor(totals[metric] * 10) / 10)])) as Totals;
}

/** This function gives the name of each package of the repository with its folder. */
export function foldersByName(root: string): Map<string, string> {
  const packages = join(root, "packages");
  const folders = new Map<string, string>();
  for (const folder of readdirSync(packages).sort()) {
    const file = join(packages, folder, "package.json");
    if (existsSync(file)) folders.set((JSON.parse(readFileSync(file, "utf8")) as { readonly name: string }).name, folder);
  }
  return folders;
}
