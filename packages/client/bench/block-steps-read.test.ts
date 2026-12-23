import { describe, expect, it } from "vitest";
import { gapSteps, pauseIn, tracedPauses } from "./block-steps-read.js";

const GAP = { start: 100, end: 120, handlersMs: 2, cpuMs: 25, faults: 7 };

describe("the steps of a gap", () => {
  it("gives a gap with no GC event as the rest", () => {
    expect(gapSteps(GAP, [{ start: 80, ms: 20, kind: "minor" }, { start: 120, ms: 5, kind: "major" }])).toEqual({ start: 100, ms: 20, gcMs: 0, restMs: 20, gc: {}, handlersMs: 2, cpuMs: 25, faults: 7 });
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

describe("the GC trace of V8", () => {
  const TEXT = [
    "[41:0x5620214e5000]     3680 ms: Scavenge 1002.1 (1050.0) -> 990.4 (1060.0) MB, pooled: 0.0 MB, 6.42 / 0.00 ms  (average mu = 0.990, current mu = 0.990) allocation failure; ",
    "[41:0x5620214e5000]     3753 ms: Incremental Mark-Compact 1069.8 (1104.8) -> 250.0 (628.7) MB, pooled: 447.8 MB, 14.98 / 0.00 ms (+ 4.0 ms in 744 steps since start of marking, biggest step 0.6 ms, walltime since start of marking 88 ms) (average mu = 0.990, current mu = 0.978) finalize incremental marking via stack guard; GC in old space requested",
    "[41:0x5620214e5000]     3900 ms: Mark-Compact 23.1 (35.2) -> 19.8 (35.4) MB, 2 / 0.00 ms  (average mu = 0.989, current mu = 0.989) allocation failure; ",
    '{"longest":[]}',
  ].join("\n");

  it("gives the pause of each line, and not the time of the marking steps", () => {
    expect(tracedPauses(TEXT)).toEqual([
      { end: 3680, ms: 6.42, kind: "Scavenge" },
      { end: 3753, ms: 14.98, kind: "Mark-Compact" },
      { end: 3900, ms: 2, kind: "Mark-Compact" },
    ]);
  });

  it("gives the longest pause that fits in the gap", () => {
    const pauses = tracedPauses(TEXT);
    expect(pauseIn({ start: 3739.2, ms: 16.4 }, pauses)).toEqual({ end: 3753, ms: 14.98, kind: "Mark-Compact" });
    expect(pauseIn({ start: 3739.2, ms: 14 }, pauses)).toBeUndefined();
    expect(pauseIn({ start: 3800, ms: 16 }, pauses)).toBeUndefined();
    expect(pauseIn({ start: 3670, ms: 100 }, pauses)?.kind).toBe("Mark-Compact");
  });
});
