// All repository names in these tests are made up.
import { describe, expect, it } from "vitest";
import { fakeClock } from "@mark1russell7/service/testing";
import type { Clock } from "@mark1russell7/service/clock";
import {
  BEHIND_MERGE_DEFAULTS,
  backstopAction,
  baseAgeHours,
  behindMerge,
  behindMergeNoRead,
  behindMergeTargetOf,
  blockedFiles,
  comparePath,
  readBehindMerge,
  restBehindMergeGet,
} from "./behind-merge.js";
import type { BehindMergeFacts, BehindMergeGet, BehindMergeTarget, CommitCi } from "./behind-merge.js";
import type { RestAnswer, RestClient } from "./rest.js";

const P = BEHIND_MERGE_DEFAULTS;
/** The facts of a branch that the rule merges: 3 behind on a base 2 hours old, no blocked file, a clean merge read on the current head. */
const good: BehindMergeFacts = { behind: 3, baseAgeHours: 2, mainFiles: ["src/a.ts", "README.md"], mainFilesCut: false, mergeable: true, testMergeCurrent: true };

describe("behindMerge", () => {
  it("merges a branch at any count of commits behind when its merge base is 24 hours old or newer and each fact holds", () => {
    expect(behindMerge(P, good)).toMatchObject({ merge: true, code: "behind-merge" });
    expect(behindMerge(P, good)?.reason).toContain("3 commit(s) behind on a merge base 2.0 hours old");
    expect(behindMerge(P, { ...good, behind: 500, baseAgeHours: 5 })).toMatchObject({ merge: true });
    expect(behindMerge(P, { ...good, baseAgeHours: 24 })).toMatchObject({ merge: true });
  });

  it("does not merge a branch whose merge base is too old or has no time, and reads no other fact for it", () => {
    expect(behindMerge(P, { behind: 1, baseAgeHours: 24.5 })).toMatchObject({ merge: false, code: "too-old" });
    expect(behindMerge(P, { ...good, baseAgeHours: 30 })?.reason).toContain("30.0 hours old, more than 24");
    expect(behindMerge(P, { behind: 1, baseAgeHours: null })).toMatchObject({ merge: false, code: "base-age-no-read" });
    expect(behindMerge({ ...P, maxBaseAgeHours: 168 }, { ...good, baseAgeHours: 150 })).toMatchObject({ merge: true });
  });

  it("gives no decision for a fact that is not read yet, so the reader reads the next fact", () => {
    expect(behindMerge(P, { behind: 3, baseAgeHours: 1 })).toBeNull();
    expect(behindMerge(P, { behind: 3, baseAgeHours: 1, mainFiles: [] })).toBeNull();
    expect(behindMerge(P, { behind: 3, baseAgeHours: 1, mainFiles: [], mergeable: true })).toBeNull();
  });

  it("stops at a list of files that it did not read, or that GitHub cut short", () => {
    expect(behindMerge(P, { ...good, mainFiles: null })).toMatchObject({ merge: false, code: "main-files-no-read" });
    expect(behindMerge(P, { ...good, mainFilesCut: true })).toMatchObject({ merge: false, code: "main-files-cut" });
  });

  it("stops at a change of an install or workflow file in the commits behind, and names at most 5 files", () => {
    const install = ["package.json", "packages/x/package.json", "pnpm-lock.yaml", "package-lock.json", "npm-shrinkwrap.json", "yarn.lock", ".npmrc", "pnpm-workspace.yaml"];
    for (const f of [...install, ".github/workflows/ci.yml"]) {
      expect(behindMerge(P, { ...good, mainFiles: ["src/a.ts", f] })).toMatchObject({ merge: false, code: "blocked-file", files: [f] });
    }
    const many = ["a/package.json", "b/package.json", "c/package.json", "d/package.json", "e/package.json", "f/package.json", "g/package.json"];
    const v = behindMerge(P, { ...good, mainFiles: many });
    expect(v?.files).toEqual(many.slice(0, 5));
    expect(v?.reason).toContain("and 2 more");
  });

  it("takes the blocked names and folders of the policy, and no name that only looks like a blocked file", () => {
    expect(blockedFiles(P, ["docs/package.json.md", "my-package.json", "docs/.github/workflows/x.yml", ".github/workflow.md", "npmrc"])).toEqual([]);
    const own = { ...P, blockedNames: ["go.mod"], blockedFolders: ["deploy/"] };
    expect(blockedFiles(own, ["package.json", "x/go.mod", "deploy/a.yml", ".github/workflows/ci.yml"])).toEqual(["x/go.mod", "deploy/a.yml"]);
  });

  it("stops at an unknown, false or stale merge read of GitHub", () => {
    const unknown = behindMerge(P, { ...good, mergeable: null });
    expect(unknown).toMatchObject({ merge: false, code: "mergeable-unknown" });
    expect(unknown?.reason).toContain("mergeable unknown");
    expect(behindMerge(P, { ...good, mergeable: false })).toMatchObject({ merge: false, code: "not-mergeable" });
    expect(behindMerge(P, { ...good, testMergeCurrent: null })).toMatchObject({ merge: false, code: "test-merge-no-read" });
    expect(behindMerge(P, { ...good, testMergeCurrent: false })).toMatchObject({ merge: false, code: "test-merge-stale" });
  });

  it("merges only when each fact holds, over each combination of the facts", () => {
    const ages = [null, 0, 24, 24.1];
    const lists = [null, [], ["src/a.ts"], ["src/a.ts", "x/pnpm-lock.yaml"], [".github/workflows/ci.yml"]];
    const flags = [null, false, true];
    let count = 0;
    for (const baseAgeHours of ages) {
      for (const mainFiles of lists) {
        for (const mainFilesCut of [false, true]) {
          for (const mergeable of flags) {
            for (const testMergeCurrent of flags) {
              const f: BehindMergeFacts = { behind: 2, baseAgeHours, mainFiles, mainFilesCut, mergeable, testMergeCurrent };
              const v = behindMerge(P, f);
              const holds = baseAgeHours !== null && baseAgeHours <= 24 && mainFiles !== null && !mainFilesCut && blockedFiles(P, mainFiles).length === 0 && mergeable === true && testMergeCurrent === true;
              expect(v?.merge).toBe(holds);
              expect(v?.code === "behind-merge").toBe(holds);
              count += 1;
            }
          }
        }
      }
    }
    expect(count).toBe(360);
  });
});

describe("baseAgeHours", () => {
  const now = Date.parse("2026-12-03T05:00:00Z");
  it("gives the hours from the commit time of the merge base to the read", () => {
    expect(baseAgeHours("2026-12-03T03:00:00Z", now)).toBe(2);
    expect(baseAgeHours("2026-12-02T04:30:00Z", now)).toBe(24.5);
  });

  it("gives null for no time or a bad time, and 0 for a time after the read", () => {
    expect(baseAgeHours(null, now)).toBeNull();
    expect(baseAgeHours(undefined, now)).toBeNull();
    expect(baseAgeHours("not a date", now)).toBeNull();
    expect(baseAgeHours("2026-12-03T05:10:00Z", now)).toBe(0);
  });
});

describe("behindMergeTargetOf and comparePath", () => {
  const now = Date.parse("2026-12-03T05:00:00Z");
  it("reads the count behind, the merge base with its age, and the head of the base branch from a compare", () => {
    const body = { behind_by: 4, merge_base_commit: { sha: "base1", commit: { committer: { date: "2026-12-03T02:00:00Z" } } }, base_commit: { sha: "main1" } };
    expect(behindMergeTargetOf("/repos/o/r", 9, body, now)).toEqual({ repoPath: "/repos/o/r", number: 9, behind: 4, baseAgeHours: 3, mergeBase: "base1", mainHead: "main1", filesMax: 300 });
  });

  it("gives null facts for a compare with no merge base or no head, and undefined with no count behind", () => {
    expect(behindMergeTargetOf("/repos/o/r", 9, { behind_by: 1 }, now)).toMatchObject({ baseAgeHours: null, mergeBase: null, mainHead: null });
    expect(behindMergeTargetOf("/repos/o/r", 9, { behind_by: "1" }, now)).toBeUndefined();
    expect(behindMergeTargetOf("/repos/o/r", 9, null, now)).toBeUndefined();
  });

  it("encodes the base branch and the head in the path of the compare", () => {
    expect(comparePath("/repos/o/r", "release/v2", "abc123")).toBe("/repos/o/r/compare/release%2Fv2...abc123");
  });
});

describe("behindMergeNoRead", () => {
  it("decides with no read for an old merge base, no time of the merge base, or a compare with no merge base or no head", () => {
    expect(behindMergeNoRead(P, { behind: 3, baseAgeHours: 25, mergeBase: "base1", mainHead: "main1" })).toMatchObject({ merge: false, code: "too-old" });
    expect(behindMergeNoRead(P, { behind: 3, baseAgeHours: null, mergeBase: "base1", mainHead: "main1" })).toMatchObject({ merge: false, code: "base-age-no-read" });
    expect(behindMergeNoRead(P, { behind: 3, baseAgeHours: 1, mergeBase: null, mainHead: "main1" })).toMatchObject({ merge: false, code: "main-files-no-read" });
    expect(behindMergeNoRead(P, { behind: 3, baseAgeHours: 1, mergeBase: "base1", mainHead: null })).toMatchObject({ merge: false, code: "main-files-no-read" });
  });

  it("gives null when the rule must read GitHub, at any count of commits behind", () => {
    expect(behindMergeNoRead(P, { behind: 3, baseAgeHours: 1, mergeBase: "base1", mainHead: "main1" })).toBeNull();
    expect(behindMergeNoRead(P, { behind: 300, baseAgeHours: 24, mergeBase: "base1", mainHead: "main1" })).toBeNull();
  });
});

type Route = { ok: boolean; data: unknown };

/** A fake reader on a fake clock: each path gives the next answer of its list, and the last answer again after the end. */
function fake(routes: Record<string, Route[]>) {
  const reads: string[] = [];
  const waits: number[] = [];
  const at = new Map<string, number>();
  const base = fakeClock(0);
  const clock: Clock = {
    now: () => base.now(),
    after: (ms, run) => {
      waits.push(ms);
      return base.after(ms, run);
    },
  };
  const get: BehindMergeGet = async (path) => {
    reads.push(path);
    const list = routes[path];
    if (!list) return { ok: false, data: null };
    const i = at.get(path) ?? 0;
    at.set(path, i + 1);
    return list[Math.min(i, list.length - 1)] as Route;
  };
  /** This function runs a read, and it moves the clock until the read ends. */
  const run = async <T>(read: (io: { get: BehindMergeGet; clock: Clock }) => Promise<T>): Promise<T> => {
    let done = false;
    const result = read({ get, clock }).finally(() => {
      done = true;
    });
    for (let i = 0; i < 50 && !done; i++) await base.advance(10_000);
    return result;
  };
  return { run, reads, waits };
}

describe("readBehindMerge", () => {
  const repoPath = "/repos/example-owner/busy-repo";
  const t: BehindMergeTarget = { repoPath, number: 7, behind: 3, baseAgeHours: 2, mergeBase: "base1", mainHead: "main1", filesMax: 300 };
  const cmp = `${repoPath}/compare/base1...main1`;
  const pr = `${repoPath}/pulls/7`;
  const testMerge = `${repoPath}/commits/tm1`;
  const ok = (data: unknown): Route => ({ ok: true, data });
  const clean = (mergeables: (boolean | null)[], parent = "main1", files: string[] = ["src/a.ts"]) => ({
    [cmp]: [ok({ files: files.map((filename) => ({ filename })) })],
    [pr]: mergeables.map((mergeable) => ok({ mergeable, merge_commit_sha: "tm1" })),
    [testMerge]: [ok({ parents: [{ sha: parent }, { sha: "sha7" }] })],
  });

  it("reads the files, the mergeable state and the test merge in order, and merges", async () => {
    const f = fake(clean([true]));
    expect(await f.run((io) => readBehindMerge(P, io, t))).toMatchObject({ merge: true, code: "behind-merge" });
    expect(f.reads).toEqual([cmp, pr, testMerge]);
    expect(f.waits).toEqual([]);
  });

  it("reads a null mergeable state again: null, null, true merges after 2 waits of the backoff", async () => {
    const f = fake(clean([null, null, true]));
    expect(await f.run((io) => readBehindMerge(P, io, t))).toMatchObject({ merge: true });
    expect(f.reads.filter((p) => p === pr)).toHaveLength(3);
    expect(f.waits).toEqual([10_000, 10_000]);
  });

  it("takes the waits of a growing backoff from the policy", async () => {
    const f = fake(clean([null]));
    await f.run((io) => readBehindMerge({ ...P, mergeableReads: 4, mergeableBackoff: { base: 1_000, factor: 2 } }, io, t));
    expect(f.waits).toEqual([1_000, 2_000, 4_000]);
  });

  it("gives mergeable unknown after the last null read, and reads no test merge", async () => {
    const f = fake(clean([null]));
    const v = await f.run((io) => readBehindMerge(P, io, t));
    expect(v).toMatchObject({ merge: false, code: "mergeable-unknown" });
    expect(v.reason).toContain("mergeable unknown");
    expect(f.reads.filter((p) => p === pr)).toHaveLength(5);
    expect(f.waits).toHaveLength(4);
    expect(f.reads).not.toContain(testMerge);
  });

  it("stops before any read for a branch whose merge base is too old or has no time", async () => {
    const old = fake(clean([true]));
    expect(await old.run((io) => readBehindMerge(P, io, { ...t, baseAgeHours: 30 }))).toMatchObject({ merge: false, code: "too-old" });
    expect(old.reads).toEqual([]);
    const unread = fake(clean([true]));
    expect(await unread.run((io) => readBehindMerge(P, io, { ...t, baseAgeHours: null }))).toMatchObject({ merge: false, code: "base-age-no-read" });
    expect(unread.reads).toEqual([]);
  });

  it("stops at the files: a blocked file, a cut list, a failed read, an entry with no name, or no merge base", async () => {
    const lock = fake(clean([true], "main1", ["src/a.ts", "pnpm-lock.yaml"]));
    expect(await lock.run((io) => readBehindMerge(P, io, t))).toMatchObject({ code: "blocked-file", files: ["pnpm-lock.yaml"] });
    expect(lock.reads).toEqual([cmp]);
    const cut = fake(clean([true], "main1", ["a", "b", "c"]));
    expect(await cut.run((io) => readBehindMerge(P, io, { ...t, filesMax: 3 }))).toMatchObject({ code: "main-files-cut" });
    const failed = fake({ [cmp]: [{ ok: false, data: null }] });
    expect(await failed.run((io) => readBehindMerge(P, io, t))).toMatchObject({ code: "main-files-no-read" });
    const gap = fake({ ...clean([true]), [cmp]: [ok({ files: [{ filename: "src/a.ts" }, { status: "modified" }] })] });
    expect(await gap.run((io) => readBehindMerge(P, io, t))).toMatchObject({ code: "main-files-no-read" });
    const noList = fake({ ...clean([true]), [cmp]: [ok({ behind_by: 0 })] });
    expect(await noList.run((io) => readBehindMerge(P, io, t))).toMatchObject({ code: "main-files-no-read" });
    const noBase = fake(clean([true]));
    expect(await noBase.run((io) => readBehindMerge(P, io, { ...t, mergeBase: null }))).toMatchObject({ code: "main-files-no-read" });
    expect(noBase.reads).toEqual([]);
  });

  it("stops at a rename into a blocked path and out of a blocked path, and names the blocked path", async () => {
    const renamed = (from: string, to: string) => fake({ ...clean([true]), [cmp]: [ok({ files: [{ filename: to, status: "renamed", previous_filename: from }] })] });
    for (const blocked of [".github/workflows/ci.yml", "packages/a/package.json"]) {
      for (const f of [renamed(blocked, "attic/old.txt"), renamed("attic/old.txt", blocked)]) {
        expect(await f.run((io) => readBehindMerge(P, io, t))).toMatchObject({ merge: false, code: "blocked-file", files: [blocked] });
        expect(f.reads).toEqual([cmp]);
      }
    }
    expect(await renamed("src/a.ts", "src/b.ts").run((io) => readBehindMerge(P, io, t))).toMatchObject({ merge: true });
  });

  it("counts a renamed file one time against the most files of a compare", async () => {
    const files = [1, 2].map((n) => ({ filename: `src/new${n}.ts`, status: "renamed", previous_filename: `src/old${n}.ts` }));
    const at = (filesMax: number) => fake({ ...clean([true]), [cmp]: [ok({ files })] }).run((io) => readBehindMerge(P, io, { ...t, filesMax }));
    expect(await at(3)).toMatchObject({ merge: true });
    expect(await at(2)).toMatchObject({ code: "main-files-cut" });
  });

  it("stops at a test merge of an old head of the base branch, or with no test merge", async () => {
    expect(await fake(clean([true], "old-main")).run((io) => readBehindMerge(P, io, t))).toMatchObject({ merge: false, code: "test-merge-stale" });
    const none = fake({ ...clean([true]), [pr]: [ok({ mergeable: true, merge_commit_sha: null })] });
    expect(await none.run((io) => readBehindMerge(P, io, t))).toMatchObject({ merge: false, code: "test-merge-no-read" });
    const unread = fake({ ...clean([true]), [testMerge]: [{ ok: false, data: null }] });
    expect(await unread.run((io) => readBehindMerge(P, io, t))).toMatchObject({ merge: false, code: "test-merge-no-read" });
    const badFirst = fake({ ...clean([true]), [testMerge]: [ok({ parents: [{ id: "x" }, { sha: "main1" }] })] });
    expect(await badFirst.run((io) => readBehindMerge(P, io, t))).toMatchObject({ merge: false, code: "test-merge-no-read" });
  });

  it("stops at a branch that GitHub cannot merge", async () => {
    expect(await fake(clean([false])).run((io) => readBehindMerge(P, io, t))).toMatchObject({ merge: false, code: "not-mergeable" });
  });
});

describe("restBehindMergeGet", () => {
  const client = (answer: () => Promise<RestAnswer>): RestClient => ({
    request: () => answer(),
    state: () => ({ sent: 0, notModified: 0, rateRefusals: 0, cacheEntries: 0, remaining: null, blockedForMs: 0 }),
  });

  it("gives ok for an answer 2xx, and a failed read for another status or an error", async () => {
    const signal = new AbortController().signal;
    expect(await restBehindMergeGet(client(async () => ({ status: 200, body: { a: 1 }, cached: false })), signal)("/x")).toEqual({ ok: true, data: { a: 1 } });
    expect(await restBehindMergeGet(client(async () => ({ status: 404, body: null, cached: false })), signal)("/x")).toEqual({ ok: false, data: null });
    expect(await restBehindMergeGet(client(async () => Promise.reject(new Error("socket hang up"))), signal)("/x")).toEqual({ ok: false, data: null });
  });

  it("throws the error of a request that the signal stopped", async () => {
    const stop = new AbortController();
    stop.abort();
    await expect(restBehindMergeGet(client(async () => Promise.reject(new Error("stopped"))), stop.signal)("/x")).rejects.toThrow("stopped");
  });
});

describe("backstopAction", () => {
  it("reverts only a red merge commit whose first parent was green", () => {
    const all: CommitCi[] = ["none", "running", "failed", "green", "unread"];
    for (const merge of all) {
      for (const parent of all) {
        expect(backstopAction(P, merge, parent, 1) === "revert").toBe(merge === "failed" && parent === "green");
      }
    }
  });

  it("clears the mark of a green merge commit and of a red one on a red parent", () => {
    expect(backstopAction(P, "green", "unread", 1)).toBe("clear-green");
    expect(backstopAction(P, "failed", "failed", 1)).toBe("clear-main-red");
  });

  it("waits for CI that runs or has no read, but not past the window of 7 days", () => {
    for (const merge of ["none", "running", "unread"] as const) {
      expect(backstopAction(P, merge, "unread", 6.9)).toBe("wait");
      expect(backstopAction(P, merge, "unread", 7.1)).toBe("clear-window");
    }
    expect(backstopAction(P, "failed", "running", 1)).toBe("wait");
    expect(backstopAction(P, "failed", "running", 8)).toBe("clear-window");
  });
});
