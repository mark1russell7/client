// All repository names in these tests are made up.
import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { realClock } from "@mark1russell7/service/clock";
import { fakeClock } from "@mark1russell7/service/testing";
import type { Incident } from "./incidents.js";
import { LATE_READ_DEFAULTS, lateRead, readCommitPulls, readHeadChecks, readMergeable, readPushRun, type LateReadIo, type LateReadPolicy } from "./late-reads.js";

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
    expect(await f.run((io) => readMergeable(LATE_READ_DEFAULTS, io, pull))).toEqual({ state: "mergeable", head: "sha7", testMerge: "tm1", reads: 1, at: [0] });
    expect(f.paths).toEqual(["/repos/example-owner/busy-repo/pulls/7"]);
  });

  it("reads again after a null, a failed read and a body with no field, 10 seconds apart", async () => {
    const f = fake([ok({ state: "open", mergeable: null }), failed, ok("text"), ok({ state: "open", mergeable: false })]);
    expect(await f.run((io) => readMergeable(LATE_READ_DEFAULTS, io, pull))).toEqual({ state: "conflict", head: null, testMerge: null, reads: 4, at: [0, 10_000, 20_000, 30_000] });
    expect(f.at).toEqual([0, 10_000, 20_000, 30_000]);
  });

  it("gives unknown, not conflict, after the last read", async () => {
    const f = fake([ok({ state: "open", mergeable: null })]);
    expect(await f.run((io) => readMergeable(LATE_READ_DEFAULTS, io, pull))).toEqual({ state: "unknown", head: null, testMerge: null, reads: 5, at: f.at });
    expect(f.at).toHaveLength(5);
  });

  it("stops at the first read of a closed pull request, because GitHub computes no state for it", async () => {
    const f = fake([ok({ state: "closed", mergeable: null, merge_commit_sha: "m1", head: { sha: "sha7" } })]);
    expect(await f.run((io) => readMergeable(LATE_READ_DEFAULTS, io, pull))).toEqual({ state: "closed", head: "sha7", testMerge: "m1", reads: 1, at: [0] });
  });

  it.each([true, false])("is closed for a closed pull request with the merge value %s", async (mergeable) => {
    const f = fake([ok({ state: "closed", mergeable, merge_commit_sha: "m1", head: { sha: "sha7" } })]);
    expect(await f.run((io) => readMergeable(LATE_READ_DEFAULTS, io, pull))).toEqual({ state: "closed", head: "sha7", testMerge: "m1", reads: 1, at: [0] });
  });

  it("makes no read for a count of 0", async () => {
    const f = fake([ok({ mergeable: true })]);
    expect(await f.run((io) => readMergeable({ ...LATE_READ_DEFAULTS, reads: 0 }, io, pull))).toMatchObject({ state: "unknown", reads: 0 });
    expect(f.paths).toEqual([]);
  });
});

describe("readCommitPulls", () => {
  it("reads again after an empty list, a body with no list and an entry with no number", async () => {
    const f = fake([ok([]), ok({ message: "no list" }), ok([{ title: "no number" }, { number: 8 }]), ok([{ number: 9, state: "open", merged_at: null, html_url: "https://x/9", base: { ref: "main" } }])]);
    expect(await f.run((io) => readCommitPulls(LATE_READ_DEFAULTS, io, commit))).toEqual({
      state: "found",
      pulls: [{ number: 9, state: "open", mergedAt: null, base: "main", url: "https://x/9" }],
      reads: 4,
      at: [0, 10_000, 20_000, 30_000],
    });
    expect(f.paths[0]).toBe("/repos/example-owner/busy-repo/commits/abc1234/pulls?per_page=100&page=1");
  });

  it("gives unknown and an empty list after the last read", async () => {
    const f = fake([ok([])]);
    expect(await f.run((io) => readCommitPulls({ reads: 3, backoff: { base: 1_000, factor: 2 } }, io, commit))).toEqual({ state: "unknown", pulls: [], reads: 3, at: f.at });
  });
});

describe("lateRead", () => {
  it("waits longer before each next read with a factor above 1", async () => {
    const f = fake([failed]);
    expect(await f.run((io) => lateRead({ reads: 4, backoff: { base: 1_000, factor: 2 } }, io, async () => ((await io.get("p")).ok ? 1 : undefined)))).toMatchObject({ state: "unknown", at: [0, 1_000, 3_000, 7_000] });
  });

  it("reads until the first answer or the last read, for each count of late answers", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 8 }), fc.integer({ min: 0, max: 12 }), async (reads, late) => {
        const f = fake([...Array.from({ length: late }, () => failed), ok(1)]);
        const got = await f.run((io) => lateRead({ reads, backoff: { base: 100, factor: 1 } }, io, async () => ((await io.get("p")).ok ? 1 : undefined)));
        expect(got).toEqual({ state: late < reads ? "found" : "unknown", value: late < reads ? 1 : undefined, reads: Math.min(late + 1, reads), at: f.at });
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

const incident: Incident = { name: "Incident with Actions", start: 0, end: 1, url: "https://stspg.io/x", open: true };

describe("the result of lateRead", () => {
  const read = (policy: Partial<LateReadPolicy>, options: Pick<LateReadIo, "ageMs" | "incident"> = {}, answers: readonly Answer[] = [failed]) => {
    const f = fake(answers);
    return f.run((io) => lateRead({ ...LATE_READ_DEFAULTS, ...policy }, { ...io, ...options }, async () => ((await io.get("p")).ok ? "yes" : undefined)));
  };

  it("has the times of the reads from the event", async () => {
    expect(await read({}, { ageMs: 5_000 }, [failed, failed, ok(1)])).toEqual({ state: "found", value: "yes", reads: 3, at: [5_000, 15_000, 25_000] });
  });

  it("is not-yet before the time limit, and unknown after it", async () => {
    expect(await read({ reads: 1, limitMs: 600_000 }, { ageMs: 599_999 })).toEqual({ state: "not-yet", value: undefined, reads: 1, at: [599_999] });
    expect(await read({ reads: 1, limitMs: 600_000 }, { ageMs: 600_000 })).toEqual({ state: "unknown", value: undefined, reads: 1, at: [600_000] });
  });

  it("makes its last read at the time limit, and no read after it", async () => {
    expect(await read({ reads: 99, limitMs: 25_000 })).toEqual({ state: "unknown", value: undefined, reads: 4, at: [0, 10_000, 20_000, 25_000] });
    expect(await read({ reads: 99, limitMs: 20_000 })).toMatchObject({ state: "unknown", at: [0, 10_000, 20_000] });
  });

  it("is the incident with its name, not unknown, when GitHub has one", async () => {
    let asked = 0;
    const source = async () => {
      asked += 1;
      return incident;
    };
    expect(await read({}, { incident: source })).toMatchObject({ state: "incident", value: undefined, reads: 5, incident });
    expect(asked).toBe(1);
    // A value and a wait that has time left need no read of the incidents.
    expect((await read({}, { incident: source }, [ok(1)])).state).toBe("found");
    expect((await read({ reads: 1, limitMs: 9 }, { incident: source })).state).toBe("not-yet");
    expect(asked).toBe(1);
  });

  it("is unknown when GitHub has no incident, and when nobody can read the incidents", async () => {
    expect((await read({}, { incident: async () => undefined })).state).toBe("unknown");
    expect((await read({}, { incident: () => Promise.reject(new Error("no link")) })).state).toBe("unknown");
  });

  it("never gives a late fact as a value or as a no, for each count, limit and age", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 8 }), fc.nat(9), fc.option(fc.nat(90_000), { nil: undefined }), fc.nat(90_000), fc.boolean(), async (reads, late, limitMs, ageMs, held) => {
        const f = fake([...Array.from({ length: late }, () => failed), ok(1)]);
        const got = await f.run((io) => lateRead({ ...LATE_READ_DEFAULTS, reads, limitMs }, { ...io, ageMs, incident: async () => (held ? incident : undefined) }, async () => ((await io.get("p")).ok ? "yes" : undefined)));
        expect(got.reads).toBe(f.paths.length);
        expect(got.at).toHaveLength(got.reads);
        expect(got.reads).toBeLessThanOrEqual(reads);
        // Only the first read can come after the limit: it gives the answer of now.
        for (const time of got.at.slice(1)) expect(time).toBeLessThanOrEqual(limitMs ?? Infinity);
        if (got.reads > late) expect(got).toMatchObject({ state: "found", value: "yes" });
        else {
          expect(got.value).toBeUndefined();
          const left = limitMs !== undefined && (got.at.at(-1) ?? ageMs) < limitMs;
          expect(got.state).toBe(left ? "not-yet" : held ? "incident" : "unknown");
        }
      }),
      { seed: 1229, numRuns: 200 },
    );
  });
});

describe("readHeadChecks", () => {
  const check = (name: string, status = "completed", conclusion: string | null = "success") => ({ name, status, conclusion, html_url: `https://x/${name}`, head_sha: "abc1234" });

  it("reads an empty list again, and gives all the checks from all the pages", async () => {
    const full = Array.from({ length: 100 }, (_, i) => check(`c${i}`));
    const f = fake([ok({ total_count: 0, check_runs: [] }), ok({ total_count: 101, check_runs: full }), ok({ total_count: 101, check_runs: [check("last", "queued", null)] })]);
    const got = await f.run((io) => readHeadChecks(LATE_READ_DEFAULTS, io, commit));
    expect(got).toMatchObject({ state: "found", reads: 2, at: [0, 10_000] });
    expect(got.checks).toHaveLength(101);
    expect(got.checks.at(-1)).toEqual({ name: "last", status: "queued", conclusion: null, url: "https://x/last" });
    expect(f.paths).toEqual([1, 1, 2].map((page) => `/repos/example-owner/busy-repo/commits/abc1234/check-runs?per_page=100&page=${page}`));
  });

  it("gives unknown and no check, not a green head, for a head with no check, a failed page and a check with no name", async () => {
    const full = Array.from({ length: 100 }, (_, i) => check(`c${i}`));
    for (const answers of [[ok({ check_runs: [] })], [failed], [ok({ check_runs: full }), failed], [ok({ check_runs: [{ status: "completed" }] })]]) {
      const f = fake(answers);
      expect(await f.run((io) => readHeadChecks({ ...LATE_READ_DEFAULTS, reads: 1 }, io, commit))).toMatchObject({ state: "unknown", checks: [] });
    }
  });
});

describe("readPushRun", () => {
  const run = (id: number, created: string) => ({ id, run_attempt: 1, status: "completed", conclusion: "success", event: "push", path: ".github/workflows/ci.yml", created_at: created, html_url: `https://x/${id}` });

  it("reads again until the push has a run, and gives the newest one", async () => {
    const f = fake([ok({ workflow_runs: [] }), ok({ workflow_runs: [run(7, "2026-12-01T10:00:00Z"), run(9, "2026-12-01T10:05:00Z")] })]);
    expect(await f.run((io) => readPushRun(LATE_READ_DEFAULTS, io, commit, { workflow: "ci.yml" }))).toEqual({
      state: "found",
      run: { id: 9, attempt: 1, status: "completed", conclusion: "success", event: "push", path: ".github/workflows/ci.yml", createdAt: "2026-12-01T10:05:00Z", url: "https://x/9" },
      reads: 2,
      at: [0, 10_000],
    });
    expect(f.paths[0]).toBe("/repos/example-owner/busy-repo/actions/workflows/ci.yml/runs?event=push&head_sha=abc1234&per_page=100&page=1");
  });

  it("reads again after a list with an entry that it cannot read, because that entry can be the newest run", async () => {
    const f = fake([ok({ workflow_runs: [{ id: 9 }, run(7, "2026-12-01T10:00:00Z")] }), ok({ workflow_runs: [run(9, "2026-12-01T10:05:00Z"), run(7, "2026-12-01T10:00:00Z")] })]);
    expect(await f.run((io) => readPushRun(LATE_READ_DEFAULTS, io, commit))).toMatchObject({ state: "found", run: { id: 9 }, reads: 2 });
  });

  it("reads the runs of all the workflows and of another event", async () => {
    const f = fake([ok({ workflow_runs: [] })]);
    expect(await f.run((io) => readPushRun({ ...LATE_READ_DEFAULTS, reads: 1 }, io, commit, { event: "release" }))).toEqual({ state: "unknown", run: null, reads: 1, at: [0] });
    expect(f.paths).toEqual(["/repos/example-owner/busy-repo/actions/runs?event=release&head_sha=abc1234&per_page=100&page=1"]);
  });
});

describe("the time limit of one read", () => {
  const policy = { reads: 2, backoff: { base: 1, factor: 1 }, readLimitMs: 15 };

  it("ends a read that gives no answer, with the signal of the read, and reads again", async () => {
    const signals: (AbortSignal | undefined)[] = [];
    const io: LateReadIo = { clock: realClock, get: (_, signal) => (signals.push(signal), new Promise(() => {})) };
    expect(await readMergeable(policy, io, pull)).toMatchObject({ state: "unknown", reads: 2 });
    expect(await readHeadChecks(policy, io, commit)).toMatchObject({ state: "unknown", reads: 2 });
    expect(signals.map((signal) => signal?.aborted)).toEqual([true, true, true, true]);
  });

  it("takes the error of a read that the limit stopped as no answer, and throws each other error", async () => {
    const stopped: LateReadIo = { clock: realClock, get: (_, signal) => new Promise((_resolve, reject) => signal?.addEventListener("abort", () => reject(new Error("the program ended")))) };
    expect(await readPushRun(policy, stopped, commit)).toMatchObject({ state: "unknown", reads: 2 });
    await expect(readPushRun(policy, { clock: realClock, get: async () => Promise.reject(new Error("no login")) }, commit)).rejects.toThrow("no login");
  });

  it("throws the reason of the signal of the caller, also in a read", async () => {
    const stop = new AbortController();
    const io: LateReadIo = { clock: realClock, signal: stop.signal, get: () => new Promise(() => {}) };
    const read = readCommitPulls({ ...policy, readLimitMs: 60_000 }, io, commit);
    stop.abort(new Error("the caller stops"));
    await expect(read).rejects.toThrow("the caller stops");
  });
});

describe("the readers in an incident", () => {
  it("give the incident with its name, and no fact", async () => {
    const f = fake([failed]);
    const io = (one: LateReadIo): LateReadIo => ({ ...one, incident: async () => incident });
    const policy = { ...LATE_READ_DEFAULTS, reads: 1 };
    expect(await f.run((one) => readMergeable(policy, io(one), pull))).toMatchObject({ state: "incident", incident, head: null });
    expect(await f.run((one) => readCommitPulls(policy, io(one), commit))).toMatchObject({ state: "incident", incident, pulls: [] });
    expect(await f.run((one) => readHeadChecks(policy, io(one), commit))).toMatchObject({ state: "incident", incident, checks: [] });
    expect(await f.run((one) => readPushRun(policy, io(one), commit))).toMatchObject({ state: "incident", incident, run: null });
  });
});
