/**
 * The speed gate of `parseCsv`, `diffJson`, `applyPatch` and `queryPath` at three sizes. It counts block
 * executions and reads no clock, so the load of the computer does not change its result.
 *
 * - The growth: for 10 times the size, the work is at most 10.5 times. A loop in a loop gives almost 100 times.
 * - The limit: the work of each unit of the size, at the largest size. It is the count of this tree
 *   (73.4, 57.6, 40.9 and 5.0) plus approximately 10 %.
 */
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { beforeAll, describe, expect, it } from "vitest";
import { SIZES, type PlainFunctions } from "./cases.js";

/** The most block executions of one row, or of one record of the document. */
const LIMITS: Readonly<Record<keyof PlainFunctions, number>> = { parseCsv: 81, diffJson: 64, applyPatch: 45, queryPath: 5.6 };

/** The least major version of Node.js for the limits. An older version cuts the code into other blocks, and has no measured count. */
const LIMITS_NODE = 26;

let work: Record<string, number[]>;

beforeAll(async () => {
  const folder = await mkdtemp(join(tmpdir(), "json-work-"));
  try {
    const file = join(folder, "arm.mjs");
    await build({ entryPoints: ["bench/work-arm.ts"], bundle: true, outfile: file, platform: "node", format: "esm", logLevel: "silent" });
    // Compiled code can count fewer blocks, so the optimizing compilers are off
    const { stdout } = await promisify(execFile)("node", ["--no-opt", "--no-maglev", "--no-sparkplug", file]);
    work = JSON.parse(stdout) as Record<string, number[]>;
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}, 120_000);

describe.each(Object.entries(LIMITS))("the work of %s", (name, limit) => {
  it("grows in proportion to the size", () => {
    const counts = work[name]!;
    expect(counts).toHaveLength(SIZES.length);
    for (let step = 1; step < counts.length; step++) expect(counts[step]! / counts[step - 1]!, `${name}: ${counts.join(", ")}`).toBeLessThanOrEqual(10.5);
  });

  it.runIf(Number.parseInt(process.versions.node, 10) >= LIMITS_NODE)("is at most its limit for each row or record", () => {
    const each = work[name]!.at(-1)! / SIZES.at(-1)!;
    expect(each, name).toBeLessThanOrEqual(limit);
    // A count of almost zero is a case that did not run
    expect(each).toBeGreaterThan(limit / 2);
  });
});
