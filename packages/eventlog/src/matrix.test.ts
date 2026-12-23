// The pairwise matrix of the switches, on each backend that holds a cell, with the fault plans of rigor-chaos.
import { openDatabase } from "@mark1russell7/sqlite";
import { describe, expect, it } from "vitest";
import { optionsProblems, optionsSettings, promiseBreaks, simulate } from "./index.js";
import { memoryAdapter, memoryBrokerAdapter, replicatedAdapter, sqliteAdapter, threadAdapter } from "../test/backends.js";
import { DIMENSIONS, callFault, cellFaults, cellName, cellOptions, matrixCells, missingPairs, permitted, seededPlan } from "../test/matrix.js";

const CELLS = matrixCells();
const SEEDS: readonly number[] = [1, 2, 3];

describe("the matrix of the switches", () => {
  it("has each pair of values that the rules permit, and each cell is good", () => {
    expect(missingPairs(CELLS)).toEqual([]);
    for (const cell of CELLS) expect(optionsProblems(cellOptions(cell))).toEqual([]);
    // The check can fail: a matrix with one cell has open pairs, and a rule refuses a pair.
    expect(missingPairs(CELLS.slice(0, 1)).length).toBeGreaterThan(0);
    expect(permitted({ delivery: "at-most-once", failure: "dead-letter" })).toBe(false);
    expect(CELLS.length).toBeLessThan(Object.values(DIMENSIONS).reduce((product, values) => product * values.length, 1) / 1_000);
  });

  it.each([memoryAdapter, sqliteAdapter, threadAdapter, replicatedAdapter(), memoryBrokerAdapter].map((adapter) => [adapter.support.name, adapter] as const))(
    "holds the promises of each cell on the backend %s",
    async (_, adapter) => {
      const failed: string[] = [];
      let ran = 0;
      for (const cell of CELLS) {
        const settings = optionsSettings(cellOptions(cell));
        if (!adapter.support.durability.includes(settings.durability) || !adapter.support.retention.includes(settings.retention.mode)) continue;
        for (const seed of SEEDS) {
          ran += 1;
          const plan = cellFaults(seed);
          const history = await simulate({ adapter, options: cellOptions(cell), plan: seededPlan(seed), database: () => openDatabase(":memory:"), faults: (call) => callFault(plan, call) });
          for (const one of promiseBreaks(history)) failed.push(`${cellName(cell)}, seed ${String(seed)}: ${one}`);
        }
      }
      expect(failed).toEqual([]);
      expect(ran).toBeGreaterThan(10);
    },
    120_000,
  );
});
