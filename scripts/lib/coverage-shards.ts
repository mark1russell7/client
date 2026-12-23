/**
 * The shards of the coverage run. Each shard is one job of CI: it measures some of the packages and
 * writes a record. A last job reads the records, puts the reports together and compares each
 * package with its floor. A package that no shard measured is a problem, not a pass.
 */

import { cpSync, existsSync, globSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The file of the record in the folder of the reports of a shard. */
export const SHARD_FILE = "shard.json";

/** What a shard did with one package. */
export interface ShardPackage {
  readonly seconds: number;
  /** `measured`: the folder of the package has the summary. `skipped`: the package has no tests. */
  readonly state: "measured" | "skipped" | "failed";
  /** The problem and the end of the log, for `failed`. */
  readonly error?: string;
}

/** The record of one shard. */
export interface ShardRecord extends ShardNumber {
  readonly schema: "coverage-shard/1";
  /** The seconds from the start of the first package to the end of the last one. */
  readonly seconds: number;
  readonly packages: Readonly<Record<string, ShardPackage>>;
}

/** The start of Vitest and the report of a package cost as much as this number of test files. */
const START_WEIGHT = 3;

/**
 * The extra weight of a package whose tests wait for a server, in test files. The storage tests of
 * `client-mongo` took 209 s and 210 s in two runs of main. The other packages took 0.8 s for each unit.
 */
const EXTRA_WEIGHT: Readonly<Record<string, number>> = { "client-mongo": 245 };

/** This function gives the weight of a package from the number of its test files. The weight is near its time. */
export function weightOf(folder: string, testFiles: number): number {
  return testFiles + START_WEIGHT + (EXTRA_WEIGHT[folder] ?? 0);
}

/** This function counts the test files of a package. */
export function countTestFiles(dir: string): number {
  return globSync("**/*.test.{ts,tsx}", { cwd: dir, exclude: (name) => name === "node_modules" || name === "dist" }).length;
}

/**
 * This function divides the packages into shards of almost equal weight. The heaviest package goes
 * first, and each package goes to the shard with the lowest weight. The plan does not depend on the
 * order of the input, so each job of CI finds the same plan.
 */
export function planShards(weights: ReadonlyMap<string, number>, count: number): string[][] {
  const shards = Array.from({ length: count }, () => ({ weight: 0, folders: [] as string[] }));
  const heaviest = [...weights].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
  for (const [folder, weight] of heaviest) {
    const lightest = shards.reduce((least, shard) => (shard.weight < least.weight ? shard : least));
    lightest.weight += weight;
    lightest.folders.push(folder);
  }
  return shards.map((shard) => shard.folders);
}

/** The number of a shard, from 1, and the count of the shards. */
export interface ShardNumber {
  readonly shard: number;
  readonly shards: number;
}

/** This function reads the value of `--shard`, for example `2/3`. It gives undefined for a value of another form. */
export function readShard(value: string): ShardNumber | undefined {
  const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(value);
  const shard = Number(match?.[1]);
  const shards = Number(match?.[2]);
  return match && shard <= shards ? { shard, shards } : undefined;
}

/** This function writes the record of a shard into the folder of its reports. */
export function writeShard(reports: string, record: ShardRecord): void {
  mkdirSync(reports, { recursive: true });
  writeFileSync(join(reports, SHARD_FILE), `${JSON.stringify(record, null, 2)}\n`);
}

/** A record and the folder of its reports. */
export interface ReadShard {
  readonly dir: string;
  readonly record: ShardRecord;
}

/** This function reads the record of each folder of `root`. A folder with no record gives no entry. */
export function readShards(root: string): ReadShard[] {
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .sort()
    .map((name) => join(root, name))
    .filter((dir) => existsSync(join(dir, SHARD_FILE)))
    .map((dir) => ({ dir, record: JSON.parse(readFileSync(join(dir, SHARD_FILE), "utf8")) as ShardRecord }));
}

/**
 * This function gives each reason that the shards are not one full run of `folders`: a shard with no
 * record or with two, a different count of shards, and a package that is in no shard or in two.
 */
export function shardProblems(records: readonly ShardRecord[], folders: readonly string[]): string[] {
  if (records.length === 0) return ["No shard has a record. The check expected the reports of each coverage job."];
  const problems: string[] = [];
  const counts = [...new Set(records.map((record) => record.shards))];
  if (counts.length > 1) problems.push(`The shards do not agree on their count: ${counts.join(", ")}.`);
  for (let shard = 1; shard <= Math.max(...counts); shard++) {
    const found = records.filter((record) => record.shard === shard).length;
    if (found !== 1) problems.push(`Shard ${shard} of ${Math.max(...counts)} has ${found} records. It must have one: read the job of the shard.`);
  }
  const measured = records.flatMap((record) => Object.keys(record.packages));
  const known = new Set(folders);
  for (const folder of folders) {
    const found = measured.filter((name) => name === folder).length;
    if (found !== 1) problems.push(`${folder}: ${found} shards measured the package. One shard must measure it.`);
  }
  for (const folder of new Set(measured)) if (!known.has(folder)) problems.push(`${folder}: a shard measured the package, but the repository does not have it.`);
  return problems;
}

/** This function copies the reports of each package of the shards into one folder. */
export function joinReports(shards: readonly ReadShard[], reports: string): void {
  for (const { dir, record } of shards) {
    for (const folder of Object.keys(record.packages)) {
      const from = join(dir, folder);
      if (existsSync(from)) cpSync(from, join(reports, folder), { recursive: true });
    }
  }
}

/** The slowest shard can take this factor of the time of the fastest one before the run gives a warning. */
const UNEVEN = 1.75;

/** The shortest time of the slowest shard for the warning, in seconds. A short run is not worth a new plan. */
const SHORT_SECONDS = 60;

/** This function gives the text that tells about uneven shards, or undefined. */
export function unevenShards(records: readonly ShardRecord[]): string | undefined {
  const sorted = [...records].sort((a, b) => b.seconds - a.seconds);
  const slow = sorted[0];
  const fast = sorted.at(-1);
  if (!slow || !fast || slow.seconds < SHORT_SECONDS || slow.seconds <= fast.seconds * UNEVEN) return undefined;
  const [heavy] = Object.entries(slow.packages).sort(([, a], [, b]) => b.seconds - a.seconds);
  return (
    `Shard ${slow.shard} took ${Math.round(slow.seconds)} s and shard ${fast.shard} took ${Math.round(fast.seconds)} s. ` +
    `The slowest package is ${heavy[0]} (${Math.round(heavy[1].seconds)} s). Change its weight in scripts/lib/coverage-shards.ts.`
  );
}
