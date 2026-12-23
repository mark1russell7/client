import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { lagVerdict, LEAST_READS, type LagRead } from "./lag-verdict.js";

const LIMIT = 250;
/** A read whose one block has this length and this CPU time. A block that is not over the limit is not in the list. */
const read = (longestMs: number, cpuMs?: number): LagRead => ({ longestMs, blocks: longestMs > LIMIT ? [{ durationMs: longestMs, cpuMs }] : [] });

describe("lagVerdict", () => {
  // The lengths are six runs of CI. Those runs had no CPU time, so the 9 ms are an assumption
  it("passes for one wait for the disk in one read", () => {
    expect(lagVerdict([read(13), read(26), read(84), read(146), read(174), read(319, 9)], LIMIT)).toEqual({ pass: true, workMs: 9, medianMs: 115 });
  });

  it("fails for one block of work in one read, at each place", () => {
    for (let at = 0; at < LEAST_READS; at += 1) {
      const reads = Array.from({ length: LEAST_READS }, (_, index) => (index === at ? read(510, 500) : read(13)));
      expect(lagVerdict(reads, LIMIT)).toMatchObject({ pass: false, workMs: 500 });
    }
  });

  it("fails for a wait that comes back in most of the reads, because the code causes it", () => {
    expect(lagVerdict([read(510, 3), read(13), read(510, 3), read(510, 3), read(13)], LIMIT)).toEqual({ pass: false, workMs: 3, medianMs: 510 });
  });

  it("counts the full time of a block with no CPU time, so a missing value is not a pass", () => {
    expect(lagVerdict([read(319), read(13), read(13), read(13), read(13)], LIMIT)).toMatchObject({ pass: false, workMs: 319 });
  });

  it("refuses too few reads", () => {
    expect(() => lagVerdict([read(13)], LIMIT)).toThrow(RangeError);
  });

  it("fails each time that the old rule fails in all reads, and passes only when most reads pass the old rule (property)", () => {
    const one = fc.tuple(fc.integer({ min: 1, max: 1000 }), fc.integer({ min: 0, max: 100 })).map(([ms, share]) => read(ms, (ms * share) / 100));
    fc.assert(
      fc.property(fc.array(one, { minLength: LEAST_READS, maxLength: 15 }), (reads) => {
        const over = reads.filter(({ longestMs }) => longestMs > LIMIT).length;
        const { pass } = lagVerdict(reads, LIMIT);
        return over === reads.length ? !pass : !pass || over <= reads.length / 2;
      }),
    );
  });
});
