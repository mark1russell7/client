/**
 * The tests of the limits of `components.draw`. Each step of a binding has a row limit and a time budget, the read of a
 * source has a time budget, and a plan holds `maxRows` rows or fewer. A seeded property holds that no plan has more
 * rows than its limits, for each count of source rows.
 */

import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { ok, err } from "@mark1russell7/optional";
import type { Binding, SourceAdapters, StepRunner } from "@mark1russell7/splay/bind";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { CATALOG } from "../test/catalog.js";
import { cutRows, drawBlock, rowCount, type DrawHost, type DrawResult } from "./draw.js";
import { DEFAULT_DRAW_LIMITS, drawLimits } from "./limits.js";
import { createPagesModule } from "./module.js";

/** The number of runs of each property. */
const RUNS = 60;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`pages draw: ${name}`), numRuns: RUNS });

/** This function gives `count` rows of a source. */
const sourceRows = (count: number): { n: number }[] => Array.from({ length: count }, (_, n) => ({ n }));

/** This function gives an adapter of the kind `memory` that gives `count` rows. */
const memory = (count: number): SourceAdapters => ({ memory: { read: () => sourceRows(count) } });

/** A step runner that keeps each row: the cut of the limit is the only change. */
const keepAll: StepRunner = (_step, rows) => ok(rows);

/** This function gives a binding of the shape `table` with one step of the limit `limit`. */
const tableBinding = (limit?: number, budgetMs?: number): Binding => ({
  source: { kind: "memory", name: "items" },
  shape: "table",
  map: { rows: { fields: {} } },
  ...(limit === undefined ? {} : { steps: [{ program: { op: "keep" }, limit, ...(budgetMs === undefined ? {} : { budgetMs }) }] }),
});

/** This function gives the plan of a result, or fails the test. */
function planOf(result: DrawResult) {
  if (!result.ok) throw new Error(`expected a plan, found problems: ${JSON.stringify(result.problems)}`);
  return result.plan;
}

/** This function gives the problems of a result, or fails the test. */
function problemsOf(result: DrawResult) {
  if (result.ok) throw new Error("expected problems, found a plan");
  return result.problems;
}

const host = (more: Partial<DrawHost> = {}): DrawHost => ({ catalog: CATALOG, runStep: keepAll, clock: () => Date.UTC(2026, 11, 15), ...more });

describe("the row limit of components.draw", () => {
  it("gives no more rows than the limit of the step, and records the cut", async () => {
    const plan = planOf(await drawBlock(host({ adapters: memory(40) }), { id: "table", binding: tableBinding(25) }));
    expect(rowCount(plan.rows)).toBe(25);
    expect(plan.cuts).toEqual([{ part: "rows", limit: 25, total: 40, step: 0 }]);
  });

  it("gives no more rows than maxRows of the draw, also with no step", async () => {
    const limits = drawLimits({ maxRows: 30 });
    const plan = planOf(await drawBlock(host({ adapters: memory(100), limits }), { id: "table", binding: tableBinding() }));
    expect(rowCount(plan.rows)).toBe(30);
    expect(plan.cuts).toEqual([{ part: "rows", limit: 30, total: 100 }]);
  });

  it("holds both limits for each count of source rows (seeded property)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.nat({ max: 120 }), fc.integer({ min: 1, max: 80 }), fc.integer({ min: 1, max: 80 }), async (count, stepLimit, maxRows) => {
        const result = await drawBlock(host({ adapters: memory(count), limits: drawLimits({ maxRows }) }), { id: "table", binding: tableBinding(stepLimit) });
        const rows = rowCount(planOf(result).rows);
        expect(rows).toBeLessThanOrEqual(stepLimit);
        expect(rows).toBeLessThanOrEqual(maxRows);
        expect(rows).toBe(Math.min(count, stepLimit, maxRows));
      }),
      params("both limits"),
    );
  });

  it("refuses inline rows above maxRows", async () => {
    const rows = { rows: sourceRows(11) };
    const problems = problemsOf(await drawBlock(host({ limits: drawLimits({ maxRows: 10 }) }), { id: "table", rows }));
    expect(problems).toEqual([{ pointer: "/rows", words: "expected 10 rows or fewer, found 11" }]);
  });

  it("refuses a step with a row limit above maxStepRows, before the read", async () => {
    const read = vi.fn(() => sourceRows(3));
    const result = await drawBlock(host({ adapters: { memory: { read } }, limits: drawLimits({ maxStepRows: 50 }) }), { id: "table", binding: tableBinding(51) });
    expect(problemsOf(result)).toEqual([{ pointer: "/binding/steps/0/limit", words: "expected a row limit of 50 or less, found 51" }]);
    expect(read).not.toHaveBeenCalled();
  });

  it("gives the same rows through the procedure", async () => {
    const registry = createRegistry(createPagesModule({ catalog: CATALOG, adapters: memory(40), runStep: keepAll }));
    const result = (await outputValue(await invokePath(["components", "draw"], { id: "table", binding: tableBinding(7) }, { registry }))) as DrawResult;
    expect(rowCount(planOf(result).rows)).toBe(7);
  });
});

describe("the time budget of components.draw", () => {
  it("gives each step its budget, the default for a step with no budget", async () => {
    const budgets: (number | undefined)[] = [];
    const runStep: StepRunner = (step, rows) => {
      budgets.push(step.budgetMs);
      return ok(rows);
    };
    planOf(await drawBlock(host({ adapters: memory(3), runStep }), { id: "table", binding: tableBinding(10) }));
    planOf(await drawBlock(host({ adapters: memory(3), runStep }), { id: "table", binding: tableBinding(10, 40) }));
    expect(budgets).toEqual([DEFAULT_DRAW_LIMITS.stepBudgetMs, 40]);
  });

  it("refuses the rows of a step that runs longer than its budget", async () => {
    let time = 0;
    const slow: StepRunner = (_step, rows) => {
      time += 120;
      return ok(rows);
    };
    const result = await drawBlock(host({ adapters: memory(3), runStep: slow, now: () => time }), { id: "table", binding: tableBinding(10, 100) });
    const problems = problemsOf(result);
    expect(problems).toHaveLength(1);
    expect(problems[0]?.pointer).toBe("/binding/steps/0");
    expect(problems[0]?.words).toContain("more than its time budget of 100 ms");
  });

  it("keeps the rows of a step that ends within its budget", async () => {
    let time = 0;
    const quick: StepRunner = (_step, rows) => {
      time += 100;
      return ok(rows);
    };
    planOf(await drawBlock(host({ adapters: memory(3), runStep: quick, now: () => time }), { id: "table", binding: tableBinding(10, 100) }));
  });

  it("refuses a step budget above maxStepBudgetMs", async () => {
    const result = await drawBlock(host({ adapters: memory(3) }), { id: "table", binding: tableBinding(10, DEFAULT_DRAW_LIMITS.maxStepBudgetMs + 1) });
    expect(problemsOf(result)).toEqual([
      { pointer: "/binding/steps/0/budgetMs", words: `expected a time budget of ${DEFAULT_DRAW_LIMITS.maxStepBudgetMs} ms or less, found ${DEFAULT_DRAW_LIMITS.maxStepBudgetMs + 1}` },
    ]);
  });

  it("refuses a read of the source that passes the read budget", async () => {
    const never: SourceAdapters = { memory: { read: () => new Promise(() => undefined) } };
    const result = await drawBlock(host({ adapters: never, limits: drawLimits({ readBudgetMs: 20 }) }), { id: "table", binding: tableBinding(10) });
    const problems = problemsOf(result);
    expect(problems).toHaveLength(1);
    expect(problems[0]?.pointer.startsWith("/binding/source")).toBe(true);
  });

  it("gives the error of a step runner as a problem", async () => {
    const failing: StepRunner = () => err("the program is bad");
    const problems = problemsOf(await drawBlock(host({ adapters: memory(3), runStep: failing }), { id: "table", binding: tableBinding(10) }));
    expect(problems[0]?.pointer).toBe("/binding/steps/0");
  });
});

describe("the plan of components.draw", () => {
  it("gives the module, the props, the rows and the time of a block with inline rows", async () => {
    const rows = { points: [{ time: "2026-12-01", value: 1 }, { time: "2026-12-02", value: 2 }] };
    const plan = planOf(await drawBlock(host(), { id: "chart.time-series", props: { title: "Cost" }, rows }));
    expect(plan).toEqual({
      id: "chart.time-series",
      version: "2.1.0",
      major: 2,
      via: "current",
      module: { href: "/shared/components/time-series.js", export: "mount" },
      props: { title: "Cost" },
      rows,
      at: "2026-12-15T00:00:00.000Z",
      cuts: [],
    });
  });

  it("serves an older major with its kept module and props schema", async () => {
    const plan = planOf(await drawBlock(host(), { id: "chart.time-series@1", props: { legacy: true }, rows: { points: [{ time: "2026-12-01", value: 1 }, { time: "2026-12-02", value: 2 }] } }));
    expect(plan.via).toBe("kept");
    expect(plan.module.href).toBe("/shared/components/time-series-1.js");
  });

  it("checks the props before a read of the source", async () => {
    const read = vi.fn(() => sourceRows(3));
    const problems = problemsOf(await drawBlock(host({ adapters: { memory: { read } } }), { id: "table", props: { columns: 3 }, binding: tableBinding(10) }));
    expect(problems[0]?.pointer).toBe("/props/columns");
    expect(read).not.toHaveBeenCalled();
  });

  it("names the field of an unknown id, of rows and a binding together, and of a bad row", async () => {
    expect(problemsOf(await drawBlock(host(), { id: "nothing" }))[0]?.pointer).toBe("/id");
    expect(problemsOf(await drawBlock(host({ adapters: memory(1) }), { id: "table", rows: { rows: [] }, binding: tableBinding(1) }))[0]?.pointer).toBe("/binding");
    const bad = problemsOf(await drawBlock(host(), { id: "chart.time-series", rows: { points: [{ time: "2026-12-01", value: 1 }, { time: "2026-12-02", value: "x" }] } }));
    expect(bad.some((p) => p.pointer === "/rows/points/1/value")).toBe(true);
  });

  it("draws a component with no data, and refuses rows for it", async () => {
    expect(planOf(await drawBlock(host(), { id: "note", props: { text: "Hi" } })).rows).toBeUndefined();
    expect(problemsOf(await drawBlock(host(), { id: "note", props: { text: "Hi" }, rows: { rows: [] } }))[0]?.pointer).toBe("/rows");
  });
});

describe("the helpers of the limits", () => {
  it("counts the rows of each list of the data of a shape", () => {
    expect(rowCount({ nodes: [1, 2], edges: [1], title: "x" })).toBe(3);
    expect(rowCount([1, 2])).toBe(0);
    expect(rowCount(undefined)).toBe(0);
  });

  it("cuts the parts in their order", () => {
    expect(cutRows({ nodes: [1, 2, 3], edges: [1, 2] }, 4)).toEqual({ data: { nodes: [1, 2, 3], edges: [1] }, cuts: [{ part: "edges", limit: 1, total: 2 }] });
  });

  it("refuses a limit that is not a positive number, and a default budget above the largest budget", () => {
    expect(() => drawLimits({ maxRows: 0 })).toThrow(RangeError);
    expect(() => drawLimits({ readBudgetMs: Number.NaN })).toThrow(RangeError);
    expect(() => drawLimits({ stepBudgetMs: 3_000 })).toThrow(RangeError);
  });
});
