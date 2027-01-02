import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { evaluateExpression, parseWorkflow } from "@mark1russell7/conventions";
import { dispatchGroups, droppedRuns, pendingInputsRisk, replacedRuns, workflowGroups, type BranchRun, type GroupRun } from "./dispatch-group.js";

const { cancelsInProgress, dispatchVerdict, groupNeedsCommit, sharesGroup } = dispatchGroups(evaluateExpression);

// A dispatch, a push and a schedule share a group by the commit, and a pull request has a group by its ref.
const BY_COMMIT = "ci-${{ github.workflow }}-${{ github.event_name == 'pull_request' && github.ref || github.sha }}";
const BY_REF = "${{ github.workflow }}-${{ github.ref }}";
const SHA = "a".repeat(40);
const OTHER = "b".repeat(40);

const run = (id: number, status: string, over: Partial<GroupRun> = {}): GroupRun => ({
  id, url: `https://github.com/o/r/actions/runs/${id}`, status, event: "workflow_dispatch", branch: "main", sha: SHA, ...over,
});

describe("sharesGroup", () => {
  it("joins two dispatches of one commit in a group of the commit", () => {
    expect(sharesGroup(BY_COMMIT, { ref: "main", sha: SHA }, run(1, "in_progress"))).toBe(true);
    expect(sharesGroup(BY_COMMIT, { ref: "main", sha: SHA }, run(1, "in_progress", { event: "push" }))).toBe(true);
    expect(sharesGroup(BY_COMMIT, { ref: "main", sha: OTHER }, run(1, "in_progress"))).toBe(false);
  });

  it("keeps a pull request run out of the group of a dispatch", () => {
    expect(sharesGroup(BY_COMMIT, { ref: "main", sha: SHA }, run(1, "in_progress", { event: "pull_request" }))).toBe(false);
    expect(sharesGroup(BY_REF, { ref: "main", sha: null }, run(1, "in_progress", { event: "pull_request" }))).toBe(false);
  });

  it("compares the branch for a group of the ref", () => {
    expect(sharesGroup(BY_REF, { ref: "main", sha: null }, run(1, "queued"))).toBe(true);
    expect(sharesGroup(BY_REF, { ref: "refs/heads/main", sha: null }, run(1, "queued", { event: "push" }))).toBe(true);
    expect(sharesGroup(BY_REF, { ref: "feature", sha: null }, run(1, "queued"))).toBe(false);
  });

  it("gives each run its own group when the group reads the run id", () => {
    expect(sharesGroup("${{ github.workflow }}-${{ github.head_ref || github.run_id }}", { ref: "main", sha: SHA }, run(1, "pending"))).toBe(false);
  });

  it("puts all runs in a group with no expression", () => {
    expect(sharesGroup("pages", { ref: "main", sha: null }, run(1, "pending", { event: "push", branch: "other" }))).toBe(true);
  });

  it("compares the event name as text", () => {
    const group = "${{ github.event_name }}-${{ github.sha }}";
    expect(sharesGroup(group, { ref: "main", sha: SHA }, run(1, "pending"))).toBe(true);
    expect(sharesGroup(group, { ref: "main", sha: SHA }, run(1, "pending", { event: "push" }))).toBe(false);
  });

  it("cannot tell for a group of an input, or without the commit", () => {
    expect(sharesGroup("bench-${{ inputs.target }}", { ref: "main", sha: SHA }, run(1, "pending"))).toBeUndefined();
    // An expression that the reader cannot parse gives no verdict, not a free group.
    expect(sharesGroup("bench-${{ fromJSON(github.event.inputs.x).y }}", { ref: "main", sha: SHA }, run(1, "pending"))).toBeUndefined();
    expect(sharesGroup(BY_COMMIT, { ref: "main", sha: null }, run(1, "pending"))).toBeUndefined();
  });
});

// The runs API gives `head_branch` and `head_sha`. A run of a pull request has other values of `github.ref` and `github.sha`.
describe("sharesGroup with the values of each side", () => {
  const main = { ref: "main", sha: SHA };
  const pull = (over: Partial<GroupRun> = {}): GroupRun => run(1, "in_progress", { event: "pull_request", branch: "feature", ...over });

  it("joins a pull request run and a dispatch whose texts are equal: the head branch and the branch name", () => {
    const group = "ci-${{ github.head_ref || github.ref_name }}";
    expect(sharesGroup(group, { ref: "feature", sha: SHA }, pull())).toBe(true);
    expect(sharesGroup(group, main, pull())).toBe(false);
    expect(sharesGroup(group, main, run(1, "queued", { event: "push" }))).toBe(true);
  });

  it("does not tell for a base branch that the caller does not give, and compares the one that it gives", () => {
    const group = "deploy-${{ github.base_ref || github.ref_name }}";
    expect(sharesGroup(group, main, pull())).toBeUndefined();
    expect(sharesGroup(group, main, pull({ base: "main" }))).toBe(true);
    expect(sharesGroup(group, main, pull({ base: "next" }))).toBe(false);
  });

  it("gives the number of a pull request to no dispatch", () => {
    const group = "pr-${{ github.event.pull_request.number || github.ref }}";
    expect(sharesGroup(group, main, pull())).toBe(false);
    expect(sharesGroup(group, main, run(1, "queued"))).toBe(true);
    expect(groupNeedsCommit({ group: "${{ github.event.pull_request.number || github.sha }}", cancelInProgress: false })).toBe(true);
  });

  it("gives a pull_request_target run the ref of its base branch, and a review the ref of its pull request", () => {
    expect(sharesGroup(BY_REF, main, pull({ event: "pull_request_target", base: "main" }))).toBe(true);
    expect(sharesGroup(BY_REF, main, pull({ event: "pull_request_target" }))).toBeUndefined();
    for (const event of ["pull_request", "pull_request_review", "pull_request_review_comment"]) expect(sharesGroup(BY_REF, main, pull({ event, base: "main" })), event).toBe(false);
  });

  it("does not tell for a group of the commit with a pull request run: its commit is not the head commit", () => {
    expect(sharesGroup("ci-${{ github.sha }}", main, pull({ sha: SHA }))).toBeUndefined();
    expect(dispatchVerdict({ group: "ci-${{ github.sha }}", cancelInProgress: true }, main, [pull({ sha: SHA })]).kind).toBe("unknown");
    expect(sharesGroup("ci-${{ github.event.pull_request.head.sha || github.sha }}", main, pull({ sha: SHA }))).toBe(true);
  });

  it("keeps a tag and a branch of one name apart, and reads a full ref of a tag", () => {
    const tag = { ref: "refs/tags/v1", sha: null };
    expect(sharesGroup(BY_REF, tag, run(1, "queued", { event: "push", branch: "v1" }))).toBe(true);
    expect(sharesGroup(BY_REF, tag, run(1, "queued", { event: "release", branch: "v1" }))).toBe(true);
    expect(sharesGroup(BY_REF, tag, run(1, "queued", { event: "schedule", branch: "v1" }))).toBe(false);
    expect(sharesGroup(BY_REF, { ref: "refs/heads/v1", sha: null }, run(1, "queued", { event: "release", branch: "v1" }))).toBe(false);
  });

  it("compares the group with no case, as GitHub does", () => {
    expect(sharesGroup("${{ github.ref_name }}", { ref: "Feature", sha: null }, run(1, "pending", { branch: "feature" }))).toBe(true);
  });

  it("does not tell with a reader that takes no values, when the expression names another branch of the pull request", () => {
    const plain = dispatchGroups((body, event) => evaluateExpression(body, event));
    expect(plain.sharesGroup("${{ github.head_ref || github.ref_name }}", { ref: "feature", sha: null }, pull())).toBeUndefined();
    expect(plain.sharesGroup(BY_REF, main, pull())).toBe(false);
    expect(plain.sharesGroup(BY_REF, main, run(1, "queued"))).toBe(true);
    expect(plain.sharesGroup("${{ github.sha }}", main, run(1, "queued", { sha: OTHER }))).toBe(false);
    expect(plain.sharesGroup("${{ github.sha }}", main, pull({ sha: SHA }))).toBeUndefined();
    expect(plain.sharesGroup("${{ format('{0}', github.ref) }}", main, run(1, "queued", { branch: "other" }))).toBe(false);
  });

  it("reads a call of format by its parts, because the reader gives no text for it", () => {
    const group = "${{ format('ci-{0}', github.ref) }}";
    expect(sharesGroup(group, main, run(1, "queued"))).toBe(true);
    expect(sharesGroup(group, main, run(1, "queued", { branch: "other" }))).toBe(false);
  });

  it("does not tell for a run with no branch", () => {
    expect(sharesGroup(BY_REF, main, run(1, "queued", { branch: "" }))).toBeUndefined();
  });
});

describe("cancelsInProgress", () => {
  it("reads a boolean, a plain text and an expression", () => {
    expect(cancelsInProgress({ group: "g", cancelInProgress: true })).toBe(true);
    expect(cancelsInProgress({ group: "g", cancelInProgress: false })).toBe(false);
    expect(cancelsInProgress({ group: "g", cancelInProgress: "true" })).toBe(true);
    expect(cancelsInProgress({ group: "g", cancelInProgress: "${{ github.event_name == 'pull_request' }}" })).toBe(false);
    expect(cancelsInProgress({ group: "g", cancelInProgress: "${{ github.event_name == 'workflow_dispatch' }}" })).toBe(true);
  });

  it("cannot tell for an expression of an input", () => {
    expect(cancelsInProgress({ group: "g", cancelInProgress: "${{ inputs.replace }}" })).toBeUndefined();
  });
});

describe("replacedRuns", () => {
  const side = { ref: "main", sha: SHA };
  const ids = (active: readonly GroupRun[], group = BY_COMMIT) => replacedRuns(dispatchVerdict({ group, cancelInProgress: false }, side, active)).map((r) => r.id);
  it("gives each active run of the group, the pending run first", () => {
    expect(ids([run(1, "in_progress"), run(2, "pending")])).toEqual([2, 1]);
    expect(ids([run(1, "in_progress")])).toEqual([1]);
    expect(ids([run(1, "queued")])).toEqual([1]);
  });
  it("gives no run of another group, no completed run and no run that the reader cannot place", () => {
    expect(ids([run(1, "in_progress", { sha: OTHER }), run(2, "completed")])).toEqual([]);
    expect(ids([run(1, "pending")], "bench-${{ inputs.target }}")).toEqual([]);
    expect(replacedRuns(null)).toEqual([]);
  });
});

describe("dispatchVerdict", () => {
  const side = { ref: "main", sha: SHA };
  const ci = { group: BY_COMMIT, cancelInProgress: false };

  it("is free with no group or no active run", () => {
    expect(dispatchVerdict(null, side, [run(1, "pending")]).kind).toBe("free");
    expect(dispatchVerdict(ci, side, [run(1, "completed")]).kind).toBe("free");
    expect(dispatchVerdict(ci, side, [run(1, "pending", { sha: OTHER })])).toMatchObject({ kind: "free", reason: "no active run shares the group" });
  });

  it("cancels the pending run of the group", () => {
    const v = dispatchVerdict(ci, side, [run(1, "in_progress"), run(2, "pending")]);
    expect(v).toMatchObject({ kind: "cancels", reason: "a new run of a group replaces its pending run" });
    expect(v.kind === "cancels" && v.runs.map((r) => r.id)).toEqual([2]);
  });

  it("waits behind the run that holds the group", () => {
    const v = dispatchVerdict(ci, side, [run(1, "in_progress"), run(3, "queued", { sha: OTHER })]);
    expect(v.kind).toBe("waits");
    expect(v.kind === "waits" && v.behind.map((r) => r.id)).toEqual([1]);
  });

  it("cancels the run that holds the group with cancel-in-progress", () => {
    const v = dispatchVerdict({ group: BY_COMMIT, cancelInProgress: true }, side, [run(1, "in_progress")]);
    expect(v).toMatchObject({ kind: "cancels", reason: "the group has cancel-in-progress on a dispatch" });
  });

  it("names the runs that a cancel of an expression can stop, and the runs that it cannot place, next to the pending run", () => {
    const group = { group: BY_REF, cancelInProgress: "${{ inputs.replace }}" };
    const lost = run(3, "queued", { event: "pull_request_target" });
    const v = dispatchVerdict(group, side, [run(1, "in_progress"), run(2, "pending"), lost]);
    if (v.kind !== "cancels") throw new Error(v.kind);
    expect([v.runs, v.behind, v.mayCancel, v.unsure].map((list) => list?.map((r) => r.id))).toEqual([[2], [], [1], [3]]);
    // Each run of the group goes before a dispatch that replaces the group. A run that the reader cannot place stays.
    expect(replacedRuns(v).map((r) => r.id)).toEqual([2, 1]);
    const sure = dispatchVerdict({ ...group, cancelInProgress: false }, side, [run(1, "in_progress"), run(2, "pending")]);
    expect(sure).toMatchObject({ kind: "cancels", behind: [{ id: 1 }] });
    expect(sure).not.toHaveProperty("mayCancel");
    expect(sure).not.toHaveProperty("unsure");
  });

  it("cannot tell for a group of an input, or a cancel of an input", () => {
    expect(dispatchVerdict({ group: "bench-${{ inputs.target }}", cancelInProgress: false }, side, [run(1, "pending")]).kind).toBe("unknown");
    expect(dispatchVerdict({ group: BY_REF, cancelInProgress: "${{ inputs.replace }}" }, side, [run(1, "in_progress")]).kind).toBe("unknown");
  });
});

describe("groupNeedsCommit", () => {
  it("tells if a dispatch needs the commit of its ref", () => {
    expect(groupNeedsCommit({ group: BY_COMMIT, cancelInProgress: false })).toBe(true);
    expect(groupNeedsCommit({ group: BY_REF, cancelInProgress: false })).toBe(false);
    expect(groupNeedsCommit(null)).toBe(false);
  });
});

// A group with one name for each run: one run holds it, one waits, and a newer run replaces the waiting one.
describe("pendingInputsRisk", () => {
  const train = { group: "train", cancelInProgress: false } as const;
  const side = { ref: "main", sha: null };

  it("names the holder to wait on when a request with inputs would wait", () => {
    const v = dispatchVerdict(train, side, [run(1, "in_progress")]);
    expect(pendingInputsRisk(v, ["only=a,b"])?.id).toBe(1);
  });

  it("lets a request with no input wait: a replaced run loses nothing", () => {
    expect(pendingInputsRisk(dispatchVerdict(train, side, [run(1, "in_progress")]), [])).toBeNull();
  });

  it("lets a request with inputs start when the group is free, or when the caller accepts the risk", () => {
    expect(pendingInputsRisk(dispatchVerdict(train, side, []), ["only=a"])).toBeNull();
    expect(pendingInputsRisk(dispatchVerdict(train, side, [run(1, "in_progress")]), ["only=a"], true)).toBeNull();
  });

  it("leaves the cancels and unknown verdicts to their own lines, and a missing verdict to the start", () => {
    expect(pendingInputsRisk(dispatchVerdict(train, side, [run(1, "in_progress"), run(2, "pending", { event: "schedule" })]), ["only=a"])).toBeNull();
    expect(pendingInputsRisk(null, ["only=a"])).toBeNull();
  });

  it("holds for each count of holders and each input list: a request with inputs never waits as a pending run", () => {
    for (let holders = 0; holders <= 3; holders++) {
      for (const inputs of [[], ["only=a"], ["only=a", "urgent=b"]]) {
        const active = Array.from({ length: holders }, (_, i) => run(i + 1, i % 2 ? "queued" : "in_progress"));
        const v = dispatchVerdict(train, side, active);
        const risk = pendingInputsRisk(v, inputs);
        expect(risk !== null).toBe(holders > 0 && inputs.length > 0);
      }
    }
  });
});

// Two pushes with [skip ci] leave the runs of the first commit, and a dispatched run of the last commit then waits for them.
describe("droppedRuns", () => {
  const side = { repo: "o/r", workflow: 7, ref: "train", head: SHA };
  const old = (id: number, over: Partial<BranchRun> = {}): BranchRun => ({ ...run(id, "queued", { event: "pull_request", branch: "train", sha: OTHER }), workflow: 9, headRepo: "o/r", ...over });
  const ids = (runs: readonly BranchRun[], over: Partial<typeof side> = {}): number[] => droppedRuns(runs, { ...side, ...over }).map((r) => r.id);

  it("drops the active pull request runs of a replaced commit, for each workflow", () => {
    expect(ids([old(1), old(2, { status: "in_progress", workflow: 7 }), old(3, { status: "pending" })])).toEqual([1, 2, 3]);
    expect(ids([old(1)], { ref: "refs/heads/train", repo: "O/R" })).toEqual([1]);
  });

  it("drops a dispatched run of a replaced commit only for the same workflow", () => {
    expect(ids([old(1, { event: "workflow_dispatch", workflow: 7 }), old(2, { event: "workflow_dispatch" })])).toEqual([1]);
  });

  it("keeps a run of the head, a completed run, a run of a fork, of another branch and of another event", () => {
    expect(ids([old(1, { sha: SHA }), old(2, { status: "completed" }), old(3, { headRepo: "x/r" }), old(4, { branch: "other" }), old(5, { event: "push" }), old(6, { event: "schedule" }), old(7, { sha: "" })])).toEqual([]);
  });

  it("drops nothing on main, and nothing with a head that is no commit id", () => {
    expect(ids([old(1, { branch: "main" })], { ref: "main" })).toEqual([]);
    expect(ids([old(1, { branch: "main" })], { ref: "refs/heads/main" })).toEqual([]);
    expect(ids([old(1)], { head: "" })).toEqual([]);
  });

  it("keeps the runs of each branch of `keep`, and drops on main when the list does not have it", () => {
    expect(droppedRuns([old(1)], { ...side, keep: ["train"] })).toEqual([]);
    expect(droppedRuns([old(1)], { ...side, keep: ["refs/heads/train"] })).toEqual([]);
    expect(droppedRuns([old(1, { branch: "main" })], { ...side, ref: "main", keep: [] }).map((r) => r.id)).toEqual([1]);
  });

  it("never drops a run of the head or a completed run, for each list of runs", () => {
    const one = fc.record({
      id: fc.nat(), url: fc.constant("u"), status: fc.constantFrom("queued", "in_progress", "pending", "waiting", "requested", "completed"),
      event: fc.constantFrom("pull_request", "workflow_dispatch", "push", "schedule"), branch: fc.constantFrom("train", "main", "other"),
      sha: fc.constantFrom(SHA, OTHER), workflow: fc.constantFrom(7, 9), headRepo: fc.constantFrom("o/r", "x/r"),
    });
    fc.assert(fc.property(fc.array(one), fc.constantFrom("train", "main", "other"), (runs, ref) => {
      for (const r of droppedRuns(runs, { ...side, ref })) {
        expect(r.sha).toBe(OTHER);
        expect(r.status).not.toBe("completed");
        expect(r.branch).toBe(ref);
        expect(r.headRepo).toBe("o/r");
      }
    }), { seed: 1224 });
  });
});

describe("workflowGroups", () => {
  it("gives the group of the workflow, and the jobs with a group of their own", () => {
    const text = "on: workflow_dispatch\nconcurrency:\n  group: pages\n  cancel-in-progress: true\njobs:\n  a:\n    runs-on: x\n    concurrency: deploy\n    steps: []\n  b:\n    runs-on: x\n    steps: []\n";
    expect(workflowGroups(parseWorkflow("x.yml", text))).toEqual({ concurrency: { group: "pages", cancelInProgress: true }, jobGroups: ["a"] });
    expect(workflowGroups(parseWorkflow("x.yml", "on: push\njobs: {}\n"))).toEqual({ concurrency: null, jobGroups: [] });
  });
});
