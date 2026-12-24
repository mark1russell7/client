/**
 * The tests of the speed gate and of the capacity laws of an open datastore. The records are made up, and no test here
 * reads a clock. The last test does the query of the bench on the two stores.
 */

import { parseSql } from "@mark1russell7/coeval/query";
import { gateRecordOutcome } from "@mark1russell7/rigor-bench";
import { describe, expect, it } from "vitest";
import { CORE_ROWS, openDatastore } from "../src/contract/index.js";
import { memoryAdapter } from "../src/memory/index.js";
import { sqliteAdapter } from "../src/sqlite/index.js";
import { runGate } from "./run-gate.js";
import { MIN_JOBS, rungValues } from "./runs.js";
import { BENCH_CATALOG, BENCH_QUERY, BUDGET_ROWS, CASES, parseCase, PEOPLE, peopleWrites, taskWrites, type CaseKind, type StoreCase } from "./store-cases.js";
import { BUDGET_MS, LAWS, storeLaw, storeRecordCases, storeSpeed, type ChildValues, type StoreJob } from "./store-speed.js";

type Values = ChildValues & { readonly ms: number };

/** The rounds of a made-up job. The budget needs 6 rounds or more in a run. */
const ROUNDS = [0, 1];

/** This function gives the jobs of a run whose children have the values `of`, with a spread of 4 percent. */
const runOf = (kind: CaseKind, of: (at: StoreCase, spread: number) => Values, count = MIN_JOBS): StoreJob[] =>
  Array.from({ length: count }, (_, job) => ({
    job: String(job + 1),
    env: { cpu: "made-up", node: "24.0.0" },
    skipped: [],
    records: ROUNDS.flatMap((own) => CASES[kind].map((id, index) => {
      const [a, b] = [0, 2].map((shift) => of(parseCase(id), 1 + ((job + own + index + shift) % 5) / 100)) as [Values, Values];
      return { case: id, round: job * ROUNDS.length + own, first: "a", a: a.ms, b: b.ms, fields: { a: { extra: { ...a } }, b: { extra: { ...b } } } } as unknown as StoreJob["records"][number];
    })),
  }));

/** The made-up time of a good store: a read has a linear cost, and a write does not read the store. */
const good = ({ operation, rows }: StoreCase): number => (operation === "write" ? 0.1 : 0.05 + rows / 500);
const gateRun = (ms: (at: StoreCase) => number, count?: number): StoreJob[] => runOf("gate", (at, spread) => ({ ms: ms(at) * spread, cpuMs: 1, bytes: 1 }), count);

describe("the store speed gate", () => {
  it("passes for a linear read and for a write that does not read the store", () => {
    const speed = storeSpeed(gateRun(good));
    expect(speed).toMatchObject({ outcome: "pass", reasons: [] });
    expect(speed.growths).toHaveLength(6);
    expect(speed.pairs).toHaveLength(9);
  });

  it("blocks a write with a cost for each row of the store", () => {
    const speed = storeSpeed(gateRun((at) => (at.operation === "write" && at.store === "sqlite" ? at.rows / 1_000 : good(at))));
    expect(speed.outcome).toBe("block");
    expect(speed.reasons.map((reason) => reason.split(" grows ")[0])).toEqual(["write on sqlite", "write on sqlite"]);
  });

  it("blocks a query with a cost of n x n", () => {
    const speed = storeSpeed(gateRun((at) => (at.operation === "query" && at.store === "memory" ? at.rows ** 2 / 1_000_000 : good(at))));
    expect(speed.outcome).toBe("block");
    expect(speed.reasons.every((reason) => reason.startsWith("query on memory"))).toBe(true);
  });

  it("blocks a call that is slow at each size, because the growth does not show it", () => {
    const speed = storeSpeed(gateRun((at) => (at.operation === "collection" ? good(at) * 20 : good(at))));
    expect(speed.outcome).toBe("block");
    expect(speed.reasons).toEqual([expect.stringContaining(`budget of ${BUDGET_MS} ms`)]);
  });

  it("gives no pass for too little data, and blocks a child over its time limit", () => {
    const jobs = gateRun(good);
    const [first, ...others] = jobs as [StoreJob, ...StoreJob[]];
    expect(storeSpeed(others).outcome).toBe("no read");
    expect(storeSpeed([{ ...first, records: first.records.filter((record) => record.case !== CASES.gate[0]) }, ...others])).toMatchObject({ outcome: "no read", reasons: ["no record of write-memory-100-20-1 (job 1)"] });
    expect(storeSpeed([{ ...first, skipped: [{ case: "query-memory-10000-20-1", reason: "took more than 60000 ms" }] }, ...others]).outcome).toBe("block");
  });
});

describe("the gate record of the store speed gate", () => {
  const [first, ...others] = gateRun(good);
  const late = [{ ...first!, skipped: [{ case: "query-memory-10000-20-1", reason: "took more than 60000 ms" }] }, ...others];

  it.each([
    ["a pass", gateRun(good), "pass"],
    ["a query with a cost of n x n", gateRun((at) => (at.operation === "query" && at.store === "memory" ? at.rows ** 2 / 1_000_000 : good(at))), "block"],
    ["a call over the budget", gateRun((at) => (at.operation === "collection" ? good(at) * 20 : good(at))), "block"],
    ["a child over its time limit", late, "block"],
    ["too few jobs", others, "no read"],
  ])("has the outcome of the gate for %s", (_name, jobs, outcome) => {
    const speed = storeSpeed(jobs);
    expect([speed.outcome, gateRecordOutcome(storeRecordCases(speed))]).toEqual([outcome, outcome]);
  });

  it.each([
    ["a pass", gateRun(good), "pass", 0],
    ["a no read", others, "no read", 1],
  ])("is written by the command for %s", (_name, jobs, outcome, status) => {
    expect(runGate("bench/store-gate.ts", "store-speed", jobs, "--kind", "gate")).toMatchObject({ status, record: { outcome, enforced: true } });
  });
});

describe("the capacity laws of a datastore", () => {
  const run = { url: "https://localhost/test", commit: "0".repeat(40), date: "2026-01-01T00:00:00Z" };
  const jobs = runOf("laws", ({ rows, batch, callers, operation }, spread) => {
    const cost = operation === "write" ? 0.05 + batch * 0.01 : 0.1 + rows * 0.002;
    return { ms: cost * callers * spread, cpuMs: cost * spread, bytes: (20_000 + cost * 50_000) * spread };
  });

  // One test for each law: the intervals of the twelve laws take more than 30 seconds on a runner with coverage
  it.each(LAWS)("gives an interval at each rung: $measure by $variable on $store", (item) => {
    const made = storeLaw(item, jobs, run);
    if ("problems" in made) throw new Error(made.problems.join(" "));
    const values = rungValues(made.law);
    expect(values).toHaveLength(5);
    expect(values.every(({ low, value, high }) => low <= value && value <= high)).toBe(true);
  });

  it("gives a law only the cases of its variable", () => {
    const made = storeLaw({ store: "sqlite", measure: "cpu", variable: "batch" }, jobs, run);
    if ("problems" in made) throw new Error(made.problems.join(" "));
    expect(made.law.id).toBe("client/datastore/sqlite/write-cpu-by-batch");
    expect(made.law.conditions).toMatchObject({ operation: "write", rows: "1000", callers: "1" });
    expect(new Set(made.law.points?.map(({ load }) => load["batch"]))).toEqual(new Set([1, 10, 30, 100, 300]));
  });
});

describe("the data of the bench", () => {
  it("has the largest count of rows that the core reads", () => {
    expect(BUDGET_ROWS).toBe(CORE_ROWS);
  });

  it("gives the same rows for its query on the two stores", async () => {
    const parsed = parseSql(BENCH_QUERY);
    if (!parsed.ok) throw new Error("the query of the bench is not good");
    const answers = await Promise.all(
      [memoryAdapter(), sqliteAdapter({ catalog: BENCH_CATALOG })].map(async (adapter) => {
        const store = openDatastore({ catalog: BENCH_CATALOG, adapter });
        await store.write([...peopleWrites(), ...taskWrites("the data of the bench")(200, (n) => n)]);
        const result = await store.query(parsed.query);
        await store.close();
        return result.ok ? result.rows : result.problems;
      }),
    );
    expect(answers[0]).toHaveLength(10);
    expect(PEOPLE).toBeGreaterThan(10);
    expect(answers[1]).toEqual(answers[0]);
  });
});
