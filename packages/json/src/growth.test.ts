/**
 * The growth gate of the patch, the path query, the schema check and the YAML parse. The time of a call must grow in
 * proportion to its size, or to its limit of steps. The gate reads the growth inside each round, so
 * the speed of the computer does not change the verdict.
 *
 * The gate has two parts. The growth from the smallest size to the largest size must be within the
 * limit. The growth of each step between two of the four sizes must not be beyond the limit. The
 * second part has a wider interval, because the garbage collector adds to the time of a step.
 *
 * The gate operates in CI, or on a computer with `TIMING_GATE=1`.
 */

import { describe, expect, it } from "vitest";
import { growthVerdict, timeArm, type GrowthRound } from "@mark1russell7/rigor-bench";
import { applyPatch, type PatchOperation } from "./patch.js";
import { queryPath } from "./path.js";
import { validateJson } from "./schema.js";
import type { JsonValue } from "./value.js";
import { parseYaml } from "./yaml.js";
import { WALL_CLOCK } from "../test/clock.js";

/**
 * The largest growth of the time for each 10 times more size. Linear work grows 10 times, and the
 * CPU cache adds to it. Quadratic work grows 100 times. The growth gate of the publish of
 * `@procedures/client` has the same limit, from 40 jobs in CI.
 */
const MAX_GROWTH = 24;

/** The rounds of a gate. With 9 rounds, the interval of the median does not use the two end values. */
const ROUNDS = 9;

const list = <T>(count: number, item: (index: number) => T): T[] => Array.from({ length: count }, (_, index) => item(index));

/** This function starts a call that gives an answer or the error `LIMIT`. Another error is a fault of the test. */
const answerOrLimit = (call: () => unknown) => (): void => {
  try {
    call();
  } catch (error) {
    if ((error as { code?: unknown }).code !== "LIMIT") throw error;
  }
};

/** This function starts a call that must give a `JsonError`. */
const refused = (call: () => unknown, code: string) => (): void => {
  let found: unknown;
  try {
    call();
  } catch (error) {
    found = (error as { code?: unknown }).code;
  }
  if (found !== code) throw new Error(`the call gave ${String(found)}, not ${code}`);
};

const doubling: PatchOperation[] = list(60, (index) => ({ op: "copy", from: "", path: `/k${index}` }));

let deep: JsonValue = 1;
for (let level = 0; level < 30; level++) deep = { a: deep };

const aliasLevels = ["k0: &a0 [x,x,x,x,x,x,x,x,x]", ...list(12, (level) => `k${level + 1}: &a${level + 1} [${list(9, () => `*a${level}`).join(",")}]`)].join("\n");

/** A union and a value that names its kind last, so the check reads each branch of each level. */
const node = { $ref: "#/$defs/node" };
const union = { ...node, $defs: { node: { anyOf: [{ type: "number" }, ...list(6, (index) => ({ type: "object", properties: { left: node, kind: { const: index } } }))] } } };
let tree: JsonValue = 1;
for (let level = 0; level < 60; level++) tree = { left: tree, kind: 5 };

/** This function starts a schema check that must stop at its limit of steps. */
const stopped = (maxSteps: number) => (): void => {
  if (validateJson(tree, union, { maxSteps }).stoppedAt !== "maxSteps") throw new Error("the check did not stop at maxSteps");
};

/** One gate: its name, its four sizes, and the call for one size. */
type Gate = readonly [name: string, sizes: readonly [number, number, number, number], call: (size: number) => () => unknown];

const GATES: readonly Gate[] = [
  [
    "a patch with more operations",
    [500, 2000, 8000, 32_000],
    (size) => {
      const patch: PatchOperation[] = list(size, (index) => ({ op: "copy", from: "/a", path: `/k${index}` }));
      return () => applyPatch({ a: [1] }, patch);
    },
  ],
  ["a patch that multiplies its value, with more steps", [2000, 8000, 32_000, 128_000], (maxSteps) => refused(() => applyPatch({}, doubling, { maxSteps }), "LIMIT")],
  [
    "a path in a longer array",
    [1000, 4000, 16_000, 64_000],
    (size) => {
      const rows = list(size, (index) => ({ name: index }));
      return () => queryPath(rows, "[*].name");
    },
  ],
  ["a path that multiplies its matches, with more steps", [5000, 20_000, 80_000, 320_000], (maxSteps) => refused(() => queryPath(deep, `$${"..*".repeat(20)}`, { maxSteps }), "LIMIT")],
  ["a schema check that multiplies its work, with more steps", [5000, 20_000, 80_000, 320_000], stopped],
  [
    "a YAML map with more keys",
    [500, 2000, 8000, 32_000],
    (size) => {
      const text = list(size, (index) => `key-${index}: ${index}`).join("\n");
      return () => parseYaml(text);
    },
  ],
  [
    "a YAML list with more aliases",
    [500, 2000, 8000, 32_000],
    (size) => {
      const text = `- &a [1]\n${"- *a\n".repeat(size)}`;
      return () => parseYaml(text);
    },
  ],
  [
    "a line of bad YAML with more errors",
    [500, 2000, 8000, 32_000],
    (size) => {
      const text = `[${",".repeat(size)}`;
      return refused(() => parseYaml(text), "INVALID_YAML");
    },
  ],
  ["YAML aliases that multiply the value, with more steps", [2000, 8000, 32_000, 128_000], (maxSteps) => answerOrLimit(() => parseYaml(aliasLevels, { maxSteps }))],
];

describe.skipIf(!WALL_CLOCK)("the growth of the time", () => {
  it.each(GATES)(
    "%s",
    (_name, sizes, call) => {
      const calls = sizes.map((size) => ({ size, run: call(size) }));
      const rounds: GrowthRound[] = [];
      for (let round = 0; round < ROUNDS; round++) {
        for (const { size, run } of calls) {
          const { ms } = timeArm(run, { samples: 1, warmSamples: 0, warmMs: round === 0 ? 100 : 0, targetMs: 5 });
          rounds.push({ job: `round ${round}`, size, value: ms });
        }
      }
      const whole = growthVerdict(
        rounds.filter(({ size }) => size === sizes[0] || size === sizes[3]),
        { maxGrowth: MAX_GROWTH },
      );
      const each = growthVerdict(rounds, { maxGrowth: MAX_GROWTH });
      const text = [...whole.steps, ...each.steps].map((step) => `${step.from} to ${step.to}: ${step.median.toFixed(1)}x (${step.low.toFixed(1)} to ${step.high.toFixed(1)})`).join("; ");
      const message = `the growth for each 10 times more size, with the limit ${MAX_GROWTH}x: ${text}`;
      expect(whole.outcome, message).toBe("within");
      expect(each.outcome, message).not.toBe("beyond");
    },
    120_000,
  );
});
