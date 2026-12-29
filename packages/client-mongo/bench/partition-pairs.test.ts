import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_BOUND, PAIR_BOUNDS, boundOf, partitionPairs, planShareOf, type PairRow } from "./partition-pairs.js";

/** The plans of the children: each child has its own count of arrivals in 20 seconds at 200 writes a second. */
const PLANS = [3950, 4010, 4060, 3990, 4020, 3970];
/** This function gives a child that completed the share `share` of its plan. */
const child = (arm: PairRow["arm"], index: number, share: number, change: Partial<PairRow> = {}): PairRow => ({
  arm,
  case: "200-p2",
  planned: PLANS[index]!,
  writesPerSecond: (PLANS[index]! * share) / 20,
  transactionsAborted: 0,
  driverHeld: true,
  ...change,
});
/** The six children of the control, with a spread of 0.1 % of the plan. */
const control = (change: Partial<PairRow> = {}): PairRow[] => PLANS.map((_, index) => child("control", index, 0.999 - (index % 2) * 0.001, { transactionsAborted: 40, ...change }));
const partition = (share: number, change: Partial<PairRow> = {}): PairRow[] => [0, 1, 2].map((index) => child("partition", index, share, change));
const only = (counts: PairRow[]): ReturnType<typeof partitionPairs>[number] => {
  const reads = partitionPairs([{ file: "job.json", counts }]);
  expect(reads).toHaveLength(1);
  return reads[0]!;
};

describe("partitionPairs", () => {
  it("passes with no abort and the share of the control, although the plans have other rates", () => {
    const read = only([...partition(0.998), ...control()]);
    expect(read).toMatchObject({ outcome: "pass", aborts: 0, bound: DEFAULT_BOUND, partitionShare: 0.998 });
    expect(planShareOf(partition(0.998)[2]!)).toBeCloseTo(0.998, 9);
  });

  it("blocks one abort of the arm partition, and does not count the aborts of the control", () => {
    const counts = partition(0.998);
    const read = only([counts[0]!, { ...counts[1]!, transactionsAborted: 1 }, counts[2]!, ...control()]);
    expect(read).toMatchObject({ outcome: "block", aborts: 1 });
    expect(read.note).toContain("1 transactions of the arm partition aborted, and the limit is 0");
  });

  it("gives no read for an abort beside a late driver, because the burst of that driver can cause it", () => {
    expect(only([...partition(0.998, { transactionsAborted: 1, driverHeld: false }), ...control()])).toMatchObject({ outcome: "no read", aborts: 3 });
  });

  it("blocks an abort also when the control gives no noise floor", () => {
    expect(only(partition(0.998, { transactionsAborted: 2 })).outcome).toBe("block");
  });

  it("blocks the loss of the store with no bound: 639 against 917 writes a second", () => {
    expect(only([...partition(0.999 * (639 / 917)), ...control()])).toMatchObject({ outcome: "block", aborts: 0 });
  });

  it("turns at the noise floor, which is at least the share of the writes that can be in flight", () => {
    const { floor, controlShare } = only([...partition(0.998), ...control()]);
    expect(floor).toBeGreaterThanOrEqual(Number(((DEFAULT_BOUND * 2) / 4010).toFixed(5)));
    expect(only([...partition(controlShare! - floor! + 0.0002), ...control()]).outcome).toBe("pass");
    expect(only([...partition(controlShare! - floor! - 0.0002), ...control()]).outcome).toBe("block");
  });

  it("gives no read when a record cannot decide", () => {
    const noAborts = { transactionsAborted: undefined } as unknown as Partial<PairRow>;
    const cases: [string, PairRow[]][] = [
      ["2 children of the arm partition, not 3", [...partition(0.998).slice(1), ...control()]],
      ["4 children of the control, and the noise floor needs 5", [...partition(0.998), ...control().slice(2)]],
      ["a driver did not keep its schedule", [...partition(0.998), ...control({ driverHeld: false })]],
      ["a child has no count of its aborted transactions", [...partition(0.998, noAborts), ...control()]],
    ];
    for (const [words, counts] of cases) expect(only(counts)).toMatchObject({ outcome: "no read", note: expect.stringContaining(words) });
  });

  it("gives no read when the control is so noisy that it hides a loss", () => {
    const noisy = control().map((row, index) => ({ ...row, writesPerSecond: row.writesPerSecond * (1 - index * 0.08) }));
    const read = only([...partition(0.7), ...noisy]);
    expect(read.outcome).toBe("no read");
    expect(read.note).toContain("the noise floor of the control is");
  });

  it("holds the rules at the bounds 2 to 16 only, and reads each bound alone", () => {
    const at = (writesInFlight: number): PairRow[] => [...partition(0.998, { writesInFlight }), ...control({ writesInFlight })];
    const reads = partitionPairs([{ file: "job.json", counts: [1, PAIR_BOUNDS.least, PAIR_BOUNDS.most, 17].flatMap(at) }]);
    expect(reads.map((read) => [read.bound, read.outcome])).toEqual([
      [1, "no read"],
      [2, "pass"],
      [16, "pass"],
      [17, "no read"],
    ]);
  });

  it("has the default bound of the store", () => {
    const source = readFileSync(join(import.meta.dirname, "../src/storage/document-storage.ts"), "utf8");
    expect(/DEFAULT_WRITES_IN_FLIGHT(?:: number)? = (\d+)/.exec(source)?.[1]).toBe(String(DEFAULT_BOUND));
    expect(boundOf({})).toBe(DEFAULT_BOUND);
  });
});
