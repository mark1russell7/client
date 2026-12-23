import { describe, expect, it } from "vitest";
import { gapSteps, phasesIn } from "./block-steps-read.js";

const GAP = { start: 100, end: 120, handlersMs: 2, cpuMs: 25, mainCpuMs: 18, faults: 7 };

describe("the steps of a gap", () => {
  it("gives a gap with no GC event as the rest", () => {
    expect(gapSteps(GAP, [{ start: 80, ms: 20, kind: "minor" }, { start: 120, ms: 5, kind: "major" }])).toEqual({ start: 100, ms: 20, gcMs: 0, restMs: 20, gc: {}, handlersMs: 2, cpuMs: 25, mainCpuMs: 18, faults: 7 });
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

describe("the phases of V8 in a gap", () => {
  const event = (name: string, tid: number, startMs: number, ms: number, ph = "X"): { name: string; ph: string; pid: number; tid: number; ts: number; dur: number } => ({ name, ph, pid: 41, tid, ts: startMs * 1000, dur: ms * 1000 });
  // The clock of the trace is 1000 ms before the clock of the gap
  const phases = phasesIn(
    { start: 100, ms: 20 },
    [event("GC", 41, 1095, 10), event("GC mark", 41, 1101, 2), event("GC mark", 41, 1110, 3), event("marking", 7, 1090, 25), event("marking", 8, 1105, 12), event("early", 41, 1080, 20), event("counter", 41, 1100, 20, "I")],
    1000,
  );

  it("counts only the part in the gap, and a time in two phases once", () => {
    expect(phases.mainMs).toBe(8);
    expect(phases.main).toEqual({ GC: 5, "GC mark": 5 });
  });

  it("gives the helper threads apart, with the time in which one or more is in the phase", () => {
    expect(phases.helpers).toEqual({ marking: 17 });
  });

  it("gives only the longest phases", () => {
    expect(phasesIn({ start: 0, ms: 10 }, [event("a", 41, 0, 1), event("b", 41, 2, 3), event("c", 41, 6, 2)], 0, 2).main).toEqual({ b: 3, c: 2 });
  });
});
