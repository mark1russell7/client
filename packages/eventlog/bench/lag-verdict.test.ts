import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BLOCK_LIMIT_MS as LIMIT, lagVerdict, LEAST_READS, stallOf, type LagRead } from "./lag-verdict.js";

/** A read whose one block has this length, this CPU time and this stall of the host. A block that is not over the limit is not in the list. */
const read = (longestMs: number, cpuMs?: number, stallMs?: number): LagRead => ({ longestMs, blocks: longestMs > LIMIT ? [{ durationMs: longestMs, cpuMs, stallMs }] : [] });
const quiet = [read(13), read(26), read(84), read(146)];

describe("lagVerdict", () => {
  // The lengths are the eight runs of one day in CI. Those runs had no witness, so the 310 ms are an assumption
  it("passes when the witness stopped at the same time, so a slow computer does not fail a good change", () => {
    const reads = [read(14), read(18), read(18), read(31), read(84), read(146), read(226), read(319, 9, 310)];
    expect(lagVerdict(reads, LIMIT)).toEqual({ pass: true, chargedMs: 226, stalled: 1, waits: 0, longestMs: 319, medianMs: 57.5, workMs: 9 });
  });

  it("fails for a wait that comes in a second read, and not for a lone one", () => {
    const wait = read(319, 9, 0);
    expect(lagVerdict([...quiet, wait], LIMIT)).toMatchObject({ pass: true, chargedMs: 146, waits: 1, longestMs: 319 });
    expect(lagVerdict([...quiet, wait, wait], LIMIT)).toMatchObject({ pass: false, chargedMs: 319, waits: 2, stalled: 0 });
    // A read with no CPU time can be work, so one such read fails
    expect(lagVerdict([...quiet, read(319)], LIMIT)).toMatchObject({ pass: false, chargedMs: 319, workMs: 319 });
  });

  it("subtracts only the shared part, so a wait of the code next to a stall fails", () => {
    const twice = (stallMs: number): LagRead[] => [...quiet, read(600, 3, stallMs), read(600, 3, stallMs)];
    expect(lagVerdict(twice(349), LIMIT)).toMatchObject({ pass: false, chargedMs: 251, waits: 2 });
    expect(lagVerdict(twice(350), LIMIT)).toMatchObject({ pass: true, chargedMs: 250, stalled: 2 });
  });

  it("fails for one block of work in one read, at each place and also in a stall of the host", () => {
    for (let at = 0; at < LEAST_READS; at += 1) {
      const reads = Array.from({ length: LEAST_READS }, (_, index) => (index === at ? read(510, 500, 510) : read(13)));
      expect(lagVerdict(reads, LIMIT)).toMatchObject({ pass: false, workMs: 500, chargedMs: 500 });
    }
  });

  it("fails when a stall comes back in most of the reads and the base has none, because the code floods the disk", () => {
    const reads = [read(510, 3, 510), read(13), read(510, 3, 510), read(510, 3, 510), read(13)];
    const calm = Array.from({ length: LEAST_READS }, () => read(13));
    expect(lagVerdict(reads, LIMIT, [calm, calm])).toMatchObject({ pass: false, chargedMs: 13, stalled: 3 });
    expect(lagVerdict(reads, LIMIT)).toMatchObject({ pass: false });
    // One of the two equal arms of the base has the same stalls, so the computer causes them
    expect(lagVerdict(reads, LIMIT, [calm, reads])).toMatchObject({ pass: true, stalled: 3 });
  });

  it("refuses too few reads", () => {
    expect(() => lagVerdict([read(13)], LIMIT)).toThrow(RangeError);
  });

  it("gives one verdict in ten runs of one commit, with stalls of the host in each run (property)", () => {
    // At most three of the eight reads of a run have a stall of the host. It starts at the end of the block of the code.
    // One more read has a stall that hits only the process of the read
    const run = fc.array(fc.integer({ min: 1, max: 5000 }), { maxLength: 3 });
    fc.assert(
      fc.property(fc.array(run, { minLength: 10, maxLength: 10 }), fc.constantFrom(14, 2 * LIMIT), (runs, own) => {
        const verdicts = runs.map((stalls) => {
          const reads = Array.from({ length: 8 }, (_, index) => {
            const stall = { startedAt: own, durationMs: stalls[index] ?? 0 };
            const block = { startedAt: 0, durationMs: own + stall.durationMs };
            return index === 3 ? read(own + 300, 5, 0) : read(block.durationMs, 5, stallOf(block, [stall]));
          });
          return lagVerdict(reads, LIMIT).pass;
        });
        expect(new Set(verdicts)).toEqual(new Set([own <= LIMIT]));
      }),
    );
  });
});

describe("stallOf", () => {
  it("gives only the part of the stalls inside the block", () => {
    const block = { startedAt: 1000, durationMs: 300 };
    expect(stallOf(block, [])).toBe(0);
    expect(stallOf(block, [{ startedAt: 900, durationMs: 50 }, { startedAt: 1400, durationMs: 50 }])).toBe(0);
    expect(stallOf(block, [{ startedAt: 900, durationMs: 150 }, { startedAt: 1100, durationMs: 20 }, { startedAt: 1290, durationMs: 500 }])).toBe(80);
  });
});
