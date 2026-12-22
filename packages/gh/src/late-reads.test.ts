// All repository names in these tests are made up.
import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { fakeClock } from "@mark1russell7/service/testing";
import { LATE_READ_DEFAULTS, lateRead, readCommitPulls, readMergeable, type LateReadIo } from "./late-reads.js";

type Answer = { ok: boolean; data: unknown };
const ok = (data: unknown): Answer => ({ ok: true, data });
const failed: Answer = { ok: false, data: null };
const pull = { repoPath: "/repos/example-owner/busy-repo", number: 7 };
const commit = { repoPath: "/repos/example-owner/busy-repo", sha: "abc1234" };

/** The reads give the next answer of the list, and the last answer again after the end. The clock moves only here. */
function fake(answers: readonly Answer[]) {
  const clock = fakeClock(0);
  const at: number[] = [];
  const paths: string[] = [];
  const io = {
    clock,
    get: async (path: string) => {
      paths.push(path);
      at.push(clock.now());
      return answers[Math.min(paths.length, answers.length) - 1] as Answer;
    },
  };
  const run = async <T>(read: (io: LateReadIo) => Promise<T>): Promise<T> => {
    let done = false;
    const result = read(io).finally(() => {
      done = true;
    });
    for (let i = 0; i < 100 && !done; i++) await clock.advance(10_000);
    return result;
  };
  return { run, at, paths };
}

describe("readMergeable", () => {
  it("gives the state, the head and the test merge of the first answer, with one read", async () => {
    const f = fake([ok({ state: "open", mergeable: true, merge_commit_sha: "tm1", head: { sha: "sha7" } })]);
    expect(await f.run((io) => readMergeable(LATE_READ_DEFAULTS, io, pull))).toEqual({ state: "mergeable", head: "sha7", testMerge: "tm1", reads: 1 });
    expect(f.paths).toEqual(["/repos/example-owner/busy-repo/pulls/7"]);
  });

  it("reads again after a null, a failed read and a body with no field, 10 seconds apart", async () => {
    const f = fake([ok({ state: "open", mergeable: null }), failed, ok("text"), ok({ state: "open", mergeable: false })]);
    expect(await f.run((io) => readMergeable(LATE_READ_DEFAULTS, io, pull))).toEqual({ state: "conflict", head: null, testMerge: null, reads: 4 });
    expect(f.at).toEqual([0, 10_000, 20_000, 30_000]);
  });

  it("gives unknown, not conflict, after the last read", async () => {
    const f = fake([ok({ state: "open", mergeable: null })]);
    expect(await f.run((io) => readMergeable(LATE_READ_DEFAULTS, io, pull))).toEqual({ state: "unknown", head: null, testMerge: null, reads: 5 });
    expect(f.at).toHaveLength(5);
  });

  it("stops at the first read of a closed pull request, because GitHub computes no state for it", async () => {
    const f = fake([ok({ state: "closed", mergeable: null, merge_commit_sha: "m1", head: { sha: "sha7" } })]);
    expect(await f.run((io) => readMergeable(LATE_READ_DEFAULTS, io, pull))).toEqual({ state: "closed", head: "sha7", testMerge: "m1", reads: 1 });
  });

  it("makes no read for a count of 0", async () => {
    const f = fake([ok({ mergeable: true })]);
    expect(await f.run((io) => readMergeable({ ...LATE_READ_DEFAULTS, reads: 0 }, io, pull))).toMatchObject({ state: "unknown", reads: 0 });
    expect(f.paths).toEqual([]);
  });
});

describe("readCommitPulls", () => {
  it("reads an empty list again, and gives the pull requests with a number", async () => {
    const f = fake([ok([]), ok({ message: "no list" }), ok([{ title: "no number" }, { number: 9, state: "open", merged_at: null, html_url: "https://x/9", base: { ref: "main" } }])]);
    expect(await f.run((io) => readCommitPulls(LATE_READ_DEFAULTS, io, commit))).toEqual({
      state: "found",
      pulls: [{ number: 9, state: "open", mergedAt: null, base: "main", url: "https://x/9" }],
      reads: 3,
    });
    expect(f.paths[0]).toBe("/repos/example-owner/busy-repo/commits/abc1234/pulls");
  });

  it("gives unknown and an empty list after the last read", async () => {
    const f = fake([ok([])]);
    expect(await f.run((io) => readCommitPulls({ reads: 3, backoff: { base: 1_000, factor: 2 } }, io, commit))).toEqual({ state: "unknown", pulls: [], reads: 3 });
  });
});

describe("lateRead", () => {
  it("reads until the first answer or the last read, for each count of late answers", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 8 }), fc.integer({ min: 0, max: 12 }), async (reads, late) => {
        const f = fake([...Array.from({ length: late }, () => failed), ok(1)]);
        const got = await f.run((io) => lateRead({ reads, backoff: { base: 100, factor: 1 } }, io, async () => ((await io.get("p")).ok ? 1 : undefined)));
        expect(got).toEqual({ value: late < reads ? 1 : undefined, reads: Math.min(late + 1, reads) });
        expect(f.paths).toHaveLength(got.reads);
      }),
      { seed: 1222, numRuns: 100 },
    );
  });

  it("throws an error of the read at once, with no second read", async () => {
    let reads = 0;
    const read = async (): Promise<number> => {
      reads++;
      throw new Error("HTTP 404");
    };
    await expect(lateRead(LATE_READ_DEFAULTS, { clock: fakeClock(0) }, read)).rejects.toThrow("HTTP 404");
    expect(reads).toBe(1);
  });

  it("throws the reason of the signal when it stops a wait, and does not give unknown", async () => {
    const stop = new AbortController();
    const result = lateRead(LATE_READ_DEFAULTS, { clock: fakeClock(0), signal: stop.signal }, async () => undefined);
    const seen = expect(result).rejects.toThrow("the caller stopped");
    await Promise.resolve();
    stop.abort(new Error("the caller stopped"));
    await seen;
  });
});
