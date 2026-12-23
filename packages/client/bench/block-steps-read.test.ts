import { describe, expect, it } from "vitest";
import { gapSteps } from "./block-steps-read.js";

const GAP = { start: 100, end: 120, handlersMs: 2, cpuMs: 25, faults: 7 };

describe("the steps of a gap", () => {
  it("gives a gap with no GC event as the rest", () => {
    expect(gapSteps(GAP, [{ start: 80, ms: 20, kind: "minor" }, { start: 120, ms: 5, kind: "major" }])).toEqual({ ms: 20, gcMs: 0, restMs: 20, gc: {}, handlersMs: 2, cpuMs: 25, faults: 7 });
  });

  it("counts only the part of an event that is in the gap", () => {
    const steps = gapSteps(GAP, [{ start: 118, ms: 10, kind: "minor" }, { start: 95, ms: 8, kind: "minor" }]);
    expect(steps).toMatchObject({ gcMs: 5, restMs: 15, gc: { minor: { ms: 5, count: 2 } } });
  });

  it("counts the time of an event inside another event once", () => {
    const steps = gapSteps(GAP, [{ start: 104, ms: 2, kind: "weak callbacks" }, { start: 102, ms: 10, kind: "major" }, { start: 111, ms: 3, kind: "minor" }]);
    expect(steps.gcMs).toBe(12);
    expect(steps.gc).toEqual({ major: { ms: 10, count: 1 }, "weak callbacks": { ms: 2, count: 1 }, minor: { ms: 3, count: 1 } });
  });
});
