import { describe, expect, it } from "vitest";
import type { ReadCount } from "./read-cases.js";
import { objectiveLine, objectiveRows, parseDelay } from "./read-objective.js";

const count = (row: Partial<ReadCount> & Pick<ReadCount, "job" | "arm" | "probeP95Ms" | "otherP95Ms">): ReadCount => ({
  case: "one-1",
  burstMs: 1,
  readsPerSecond: 1,
  commands: 1,
  writes: 0,
  probeMs: 1,
  probeP50Ms: 1,
  otherMs: 1,
  otherP50Ms: 1,
  loopMaxMs: 1,
  connections: 1,
  roundTripMs: 5,
  ...row,
});

describe("objectiveRows", () => {
  it("gives the p95 of the same pool and of another client over the quiet p95 of the same job", () => {
    const rows = objectiveRows([
      // The jobs have different computers, so each child has the quiet time of its own job
      count({ job: "1", arm: "before", probeP95Ms: 5, otherP95Ms: 4 }),
      count({ job: "2", arm: "before", probeP95Ms: 10, otherP95Ms: 8 }),
      count({ job: "1", arm: "after", probeP95Ms: 10, otherP95Ms: 12 }),
      count({ job: "2", arm: "after", probeP95Ms: 20, otherP95Ms: 40 }),
    ]);
    expect(rows).toEqual([{ arm: "after", case: "one-1", roundTripMs: 5, p95Ms: 15, ratio: 3, worst: 4, quiet: 2, quietWorst: 2, otherQuiet: 4, otherQuietWorst: 5, holds: false }]);
    expect(objectiveLine(rows[0]!)).toBe("after one-1: p95 15 ms, 3 round trips (worst 4), same pool 2 x quiet (worst 2), other client 4 x quiet (worst 5), over the objective");
  });

  it("gives no quiet ratio when no job has the arm before", () => {
    const [row] = objectiveRows([count({ job: "1", arm: "after", probeP95Ms: 5, otherP95Ms: 5 })]);
    expect(row).toMatchObject({ ratio: 1, quiet: null, otherQuiet: null, holds: true });
    expect(objectiveLine(row!)).toContain("other client no quiet time");
  });
});

describe("parseDelay", () => {
  it("reads a whole delay and a delay with a fraction", () => {
    expect(["0", "0.5", "1.6", "20"].map(parseDelay)).toEqual([0, 0.5, 1.6, 20]);
  });

  it("refuses a text that is no delay", () => {
    for (const text of ["", "-1", "1e3", ".5", "1.", "5ms", "1000"]) expect(() => parseDelay(text)).toThrow(RangeError);
  });
});
