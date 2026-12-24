/**
 * The tests of the generated procedures that read a sample: its modes, its clusters, its gaps and its strata, and of
 * the indices of a design. Each procedure gives the value of the function of the home, through JSON.
 */

import * as home from "@mark1russell7/rigor-statistics";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { statisticsManifest, statisticsModule } from "./module.js";

const registry = createRegistry(statisticsModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["statistics", name], input, { registry }), ["statistics", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** Two groups of values, one near 10 and one near 30. */
const LOW = [9.6, 9.8, 10, 10.1, 10.3, 9.9, 10.2, 9.7];
const HIGH = [29.5, 30, 30.4, 29.8, 30.2, 30.1, 29.9, 30.3];
const CURVE = home.kaplanMeier([1, 2, 3, 4, 5, 6, 7, 8].map((time) => ({ time, event: time !== 5 })));

/** One input of each procedure. */
const INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  bootstrapMedianDifference: { a: HIGH, b: LOW, options: { runs: 200, seed: 7 } },
  correlationRatio: { values: [...LOW, ...HIGH], labels: [...LOW.map(() => "low"), ...HIGH.map(() => "high")] },
  gapReading: { times: [30, 0, 5, 12], limit: 6 },
  linearHistogram: { values: [...LOW, ...HIGH], options: { lo: 0, hi: 25, bins: 5 } },
  quantileSummary: { values: LOW, method: "linear" },
  saltelliIndices: { rows: [{ a: 1, b: 2, ab: [2, 1] }, { a: 3, b: 5, ab: [5, 3] }, { a: 4, b: 1, ab: [1, 4] }] },
  splitAtSteps: { values: [...HIGH, ...LOW], step: 0.5 },
  stratifiedRecall: { strata: [{ population: 100, sample: 10, found: 6, missed: 2 }, { population: 50, sample: 50, found: 20, missed: 1 }] },
  survivalQuantileInterval: { curve: CURVE, p: 0.5 },
  timeWeightedMean: { times: [0, 1, 3], values: [2, 4, 4] },
  twoModesTest: { groups: [[...LOW, ...HIGH], [...HIGH, ...LOW], [...LOW, ...HIGH], [...HIGH, ...LOW]] },
  twoNormals: { values: [...LOW, ...HIGH] },
};

describe("the procedures that read a sample", () => {
  it.each(Object.entries(INPUTS))("statistics.%s gives the value of its function", async (name, input) => {
    const { params } = statisticsManifest.procedures.find((procedure) => procedure.name === name)!;
    const value = (home as unknown as Record<string, (...args: unknown[]) => unknown>)[name]!(...params.map((param) => input[param]));
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("find the two groups of a sample with two groups", async () => {
    expect(await call("splitAtSteps", INPUTS["splitAtSteps"])).toEqual([[...LOW].sort((a, b) => a - b), [...HIGH].sort((a, b) => a - b)]);
    expect(await call("twoModesTest", INPUTS["twoModesTest"])).toMatchObject({ twoModes: true });
  });

  it("keep each value of a sample in one cluster, in order", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.double({ min: 0.01, max: 1000, noNaN: true }), { minLength: 1, maxLength: 40 }), fc.double({ min: 0, max: 2, noNaN: true }), async (values, step) => {
        const clusters = await call<number[][]>("splitAtSteps", { values, step });
        expect(clusters).toEqual(asJson(home.splitAtSteps(values, step)));
        expect(clusters.flat()).toEqual([...values].sort((a, b) => a - b));
      }),
      { seed: seedOf("statistics: clusters"), numRuns: 100 },
    );
  });

  it("refuse a histogram with a bad range, with the error of the home", async () => {
    const options = { lo: 1, hi: 0, bins: 2 };
    expect(() => home.linearHistogram([1], options)).toThrow(RangeError);
    await expect(call("linearHistogram", { values: [1], options })).rejects.toThrow(/hi|lo/);
  });
});
