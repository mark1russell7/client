/**
 * Readers of this package on recorded answers of GitHub and git. Another test file gives each reader a small made-up answer.
 * This file shows that the reader and the real form of the answer agree.
 *
 * Some answers have no recording, because no public answer exists. They are the billing use, the budgets and a refusal for the rate.
 *
 * The answers of `recorded-answers.json` come from public repositories. Three cuts were made in them. The answer `open` has three
 * open pull requests of the list. The answer `pull` has the fields that the reader takes.
 * The answer `replaced` has the checks of one workflow.
 */
import { readFileSync } from "node:fs";
import { evaluateExpression, parseWorkflow } from "@mark1russell7/conventions";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkVerdict, effectiveRollupState, latestChecks, rollupState, type RollupCheck, type StateRollup } from "./checks.js";
import { cronSlots, versionsFromAnswer, type VersionsAnswer } from "./cron-history.js";
import { dispatchGroups, workflowGroups } from "./dispatch-group.js";
import { greenSkipOf, type SkipJob } from "./green-skips.js";
import { fateOf, headMinutes, readHeads } from "./head-minutes.js";
import { prCommitsOf, rankHotSpots } from "./hot-spots.js";
import { isRateRefusal, rateWaitMs, type RestReply } from "./rest.js";
import { readEvent, runPullOf } from "./run-change.js";
import { readRuns, runRead } from "./run-reads.js";
import { parseOpenPrs, parseParent, retargetPlan, stackTrees } from "./stack.js";
import { pullFieldsQuery, pullKey, pullStatesOf, type PullRef } from "./states.js";

interface Recorded {
  readonly checks: { readonly answer: { readonly statusCheckRollup: readonly RollupCheck[] } };
  readonly replaced: { readonly state: string; readonly answer: { readonly statusCheckRollup: readonly RollupCheck[] } };
  readonly states: { readonly refs: readonly PullRef[]; readonly answer: { readonly data: { readonly r0: Readonly<Record<string, PullNode | null>> } } };
  readonly open: { readonly answer: readonly unknown[] };
  readonly parent: { readonly answer: unknown };
  readonly runs: { readonly words: readonly string[]; readonly gh: unknown; readonly paths: Readonly<Record<string, unknown>> };
  readonly jobs: { readonly answer: { readonly jobs: readonly SkipJob[] } };
  readonly cron: { readonly keys: readonly string[]; readonly from: string; readonly to: string; readonly answer: VersionsAnswer };
  readonly heads: { readonly repo: string; readonly workflow: string; readonly from: string; readonly to: string; readonly answers: readonly { readonly data: Readonly<Record<string, unknown>> }[] };
  readonly pull: { readonly answer: { readonly number: number; readonly body: string } };
  readonly headers: Readonly<Record<string, string>>;
  readonly log: { readonly answer: string };
}
interface PullNode {
  readonly commits: { readonly nodes: readonly { readonly commit: { readonly statusCheckRollup: StateRollup | null } }[] };
}

const RECORDED = JSON.parse(readFileSync(new URL("../test/fixtures/recorded-answers.json", import.meta.url), "utf8")) as Recorded;
const SEED = seedOf("gh: recorded answers");

describe("the checks of a recorded head", () => {
  const failed = RECORDED.checks.answer.statusCheckRollup;
  const replaced = RECORDED.replaced.answer.statusCheckRollup;

  it("names the two red checks of a head that failed", () => {
    expect(checkVerdict(failed)).toEqual({ verdict: "failed", failed: ["verdict", "Bench integer OK"], pending: [], unread: 0, superseded: 0, cancelledCopies: 0 });
  });

  it("passes a head whose cancelled run has a newer run, where GitHub reads FAILURE", () => {
    expect(RECORDED.replaced.state).toBe("FAILURE");
    expect(checkVerdict(replaced)).toEqual({ verdict: "passed", failed: [], pending: [], unread: 0, superseded: 25, cancelledCopies: 12 });
  });

  it("keeps the newest run of each workflow in each order of the list", () => {
    const all = [...replaced, ...failed];
    const newest = new Set(latestChecks(all));
    expect(newest.size).toBe(all.length - 25);
    fc.assert(
      fc.property(fc.shuffledSubarray(all, { minLength: all.length }), (shuffled) => {
        expect(new Set(latestChecks(shuffled))).toEqual(newest);
        const { failed: names, ...counts } = checkVerdict(shuffled);
        expect([...names].sort()).toEqual(["Bench integer OK", "verdict"]);
        expect(counts).toEqual({ verdict: "failed", pending: [], unread: 0, superseded: 25, cancelledCopies: 12 });
      }),
      { seed: SEED, numRuns: 50 },
    );
  });
});

describe("the states of recorded pull requests", () => {
  const pulls = RECORDED.states.refs;
  const rollupOf = (alias: string): StateRollup | null | undefined => RECORDED.states.answer.data.r0[alias]?.commits.nodes[0]?.commit.statusCheckRollup;

  it("reads the state of each pull request, and missing for a number with no pull request", () => {
    const states = pullStatesOf(RECORDED.states.answer, pullFieldsQuery(pulls, "state").keys);
    expect(pulls.map((pull) => states.get(pullKey(pull)))).toEqual(["merged", "open", "missing"]);
  });

  it("reads the rollup of the head commit", () => {
    expect(rollupState(rollupOf("p0"))).toEqual({ state: "SUCCESS", failed: [] });
    expect(rollupState(rollupOf("p1"))).toEqual({ state: "FAILURE", failed: ["verdict", "Bench integer OK"] });
    expect(rollupState(rollupOf("p2"))).toEqual({ state: "NONE", failed: [] });
    expect(["p0", "p1", "p2"].map((alias) => effectiveRollupState(rollupOf(alias)))).toEqual(["SUCCESS", "FAILURE", null]);
  });
});

describe("the recorded open pull requests", () => {
  it("gives one stack for each pull request on main, and no step for a merged parent with no child", () => {
    const open = parseOpenPrs(JSON.stringify(RECORDED.open.answer));
    const parent = parseParent(JSON.stringify(RECORDED.parent.answer));
    if ("problem" in open || "problem" in parent) throw new Error("a recorded answer is no read");
    expect(stackTrees(open.rows).map((tree) => [tree.row.number, tree.row.isDraft, tree.children.length])).toEqual([[278, false, 0], [316, false, 0], [324, true, 0]]);
    expect(parent.parent).toMatchObject({ number: 317, state: "MERGED", headRefName: "feat/type-libraries-1227", baseRefName: "main" });
    expect(retargetPlan(open.rows, parent.parent)).toEqual([]);
  });
});

describe("the recorded runs", () => {
  it("gives the same rows as `gh run list`, from the answers of the REST API", async () => {
    const read = runRead(RECORDED.runs.words);
    if (read === null) throw new Error("the words are no read of runs");
    const asked: string[] = [];
    const rows = await readRuns(read, async (path) => {
      asked.push(path);
      if (!(path in RECORDED.runs.paths)) throw new Error(`no recorded answer for ${path}`);
      return RECORDED.runs.paths[path];
    });
    expect(rows).toEqual(RECORDED.runs.gh);
    expect(asked.length).toBeGreaterThan(0);
  });

  it("names the skipped jobs of a green run", () => {
    expect(greenSkipOf({ conclusion: "success" }, RECORDED.jobs.answer.jobs)).toEqual({ skipped: ["presets", "ci / selection", "ci / pull", "ci / coverage"], noneRan: false });
  });

  it("counts the minutes of the runs on a replaced head", async () => {
    const { repo, workflow, from, to, answers } = RECORDED.heads;
    const queries: string[] = [];
    const { pulls, runs } = await readHeads(
      async (query) => {
        const answer = answers[queries.length];
        if (answer === undefined) throw new Error("the reader asks for more than the recorded answers");
        queries.push(query);
        // The recorded query did not ask for the count of the search. It is the count of the recorded pull requests.
        const search = answer.data["search"] as { readonly nodes: readonly unknown[] } | undefined;
        return search === undefined ? answer.data : { ...answer.data, search: { ...search, issueCount: search.nodes.length } };
      },
      repo,
      workflow,
      from,
      to,
    );
    expect(queries).toHaveLength(answers.length);
    // The two sums below are equal, so the fate of each run has its own check.
    const lastHeads = new Map(pulls.map((pull) => [pull.number, pull.lastHead]));
    expect(runs.map((run) => [run.pull, run.createdAt, run.jobs.length, fateOf(run, lastHeads.get(run.pull) ?? "")])).toEqual([
      [210, "2026-12-28T12:39:20Z", 9, "last"],
      [209, "2026-12-28T13:26:24Z", 9, "last"],
      [209, "2026-12-28T12:35:27Z", 9, "replaced"],
      [209, "2026-12-28T12:55:07Z", 9, "replaced"],
    ]);
    const { fates, ...rest } = headMinutes(pulls, runs, Date.parse(from), Date.parse(to));
    expect(fates.replaced).toEqual({ runs: 2, minutes: 14, weekMinutes: 688 });
    expect(fates.last).toEqual({ runs: 2, minutes: 14, weekMinutes: 688 });
    expect([fates.cancelled.runs, fates.failed.runs, rest.pulls, rest.drafted]).toEqual([0, 0, 4, 0]);
  });
});

describe("the recorded history of a schedule", () => {
  const { keys, from, to, answer } = RECORDED.cron;
  const versions = versionsFromAnswer(keys, answer);

  it("gives a version for each change of the cron line, and tells an absent file from an absent repository", () => {
    expect(versions).toEqual({
      "mark1russell7/optional security.yml": {
        branch: "main",
        versions: [
          { sha: "5e7c983", at: "2026-11-03T03:55:13.000Z", lines: ["23 5 * * 1"] },
          { sha: "6f1e656", at: "2026-11-03T16:46:15.000Z", lines: ["42 5 * * 1"] },
        ],
      },
      "mark1russell7/optional absent.yml": { branch: "main", versions: [] },
      "mark1russell7/no-such-repository ci.yml": { error: "graphql NOT_FOUND" },
    });
  });

  it("gives no slot to a window with no Monday, and then the slot of the new line", () => {
    const file = versions["mark1russell7/optional security.yml"];
    if (file === undefined || "error" in file) throw new Error("the recorded file is no read");
    expect(cronSlots(file.versions, Date.parse(from), Date.parse(to))).toEqual([]);
    const slots = cronSlots(file.versions, Date.parse(from), Date.parse("2026-11-10T00:00:00Z"));
    expect(slots.map((slot) => new Date(slot.at).toISOString())).toEqual(["2026-11-09T05:42:00.000Z"]);
  });
});

describe("a recorded workflow file", () => {
  it("gives the group of the file, and a dispatch on main waits behind a push on main", () => {
    const { data } = RECORDED.cron.answer as { readonly data: { readonly k0: { readonly defaultBranchRef: { readonly target: { readonly within: { readonly nodes: readonly { readonly file: { readonly object: { readonly text: string } } }[] } } } } } };
    const text = data.k0.defaultBranchRef.target.within.nodes[0]?.file.object.text ?? "";
    const { concurrency, jobGroups } = workflowGroups(parseWorkflow("security.yml", text));
    expect(concurrency).toEqual({ group: "security-${{ github.ref }}", cancelInProgress: "${{ github.event_name == 'pull_request' }}" });
    expect(jobGroups).toEqual([]);
    const { dispatchVerdict } = dispatchGroups(evaluateExpression);
    const run = { id: 1, url: "", status: "in_progress", branch: "main", sha: "a".repeat(40) };
    expect(dispatchVerdict(concurrency, { ref: "main", sha: null }, [{ ...run, event: "push" }]).kind).toBe("waits");
    expect(dispatchVerdict(concurrency, { ref: "main", sha: null }, [{ ...run, event: "pull_request" }]).kind).toBe("free");
  });
});

describe("the recorded log of git", () => {
  it("gives the files of each squash merge, and ranks the file of the most pull requests first", () => {
    const commits = prCommitsOf(RECORDED.log.answer);
    expect(commits.map((commit) => [commit.pr, commit.files.length])).toEqual([[1203, 2], [1199, 7], [1198, 2], [1196, 2], [1193, 2], [1189, 29]]);
    expect(rankHotSpots(commits, [], { top: 2 }).map((row) => [row.file, row.prs])).toEqual([["packages/gh/package.json", 4], ["packages/gh/CHANGELOG.md", 3]]);
  });
});

describe("the recorded pull request of a run", () => {
  it("reads the number and the body from the object and from the event file", () => {
    const { number, body } = RECORDED.pull.answer;
    expect(body.length).toBeGreaterThan(0);
    expect(runPullOf(RECORDED.pull.answer)).toEqual({ number, body });
    expect(readEvent(JSON.stringify({ action: "opened", pull_request: RECORDED.pull.answer }))).toEqual({ number, body });
  });
});

describe("the recorded limit headers", () => {
  const reply = (status: number, headers: Readonly<Record<string, string>>): RestReply => ({ status, headers, body: null });

  it("reads no refusal from an answer with calls left", () => {
    expect(isRateRefusal(reply(200, RECORDED.headers))).toBe(false);
    expect(isRateRefusal(reply(403, RECORDED.headers))).toBe(false);
  });

  it("waits to the reset time of the headers when no call is left", () => {
    const spent = reply(403, { ...RECORDED.headers, "X-Ratelimit-Remaining": "0" });
    expect(isRateRefusal(spent)).toBe(true);
    const wait = Number(RECORDED.headers["X-Ratelimit-Reset"]) * 1000 - Date.parse(RECORDED.headers["Date"] ?? "");
    expect(wait).toBeGreaterThan(0);
    expect(rateWaitMs(spent, 0)).toBe(wait + 1000);
  });
});
