/** The green runs with a skipped job: what a gate is, what a green skip is, and the count. */
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  countGreenSkips,
  greenSkipOf,
  isGateJob,
  longestSkipStreak,
  skipSummaryText,
  workflowFacts,
  type SkipJob,
  type SkipRun,
  type WorkflowCase,
} from "./green-skips.js";

const SEEDS = [seedOf("gh: green-skips/1"), seedOf("gh: green-skips/2")];

// A workflow whose gate step reads the releases of a time window, and the job eval needs it.
const EVAL_YML = `
name: Eval
on:
  workflow_dispatch:
  schedule:
    - cron: "0 3 * * *"
jobs:
  window:
    runs-on: ubuntu-latest
    outputs:
      count: \${{ steps.releases.outputs.count }}
    steps:
      - id: releases
        run: |
          gh release list --json createdAt | jq --arg since "$RUN_STARTED_AT" '[.[] | select(.createdAt > $since)] | length'
        env:
          RUN_STARTED_AT: \${{ github.run_started_at }}
  eval:
    needs: window
    if: needs.window.outputs.count != '0'
    runs-on: ubuntu-latest
    steps:
      - run: pnpm eval
`;

const GATE_YML = `
jobs:
  checks:
    runs-on: ubuntu-latest
    steps:
      - run: pnpm test
  ok:
    name: CI OK
    needs: checks
    if: \${{ !cancelled() }}
    steps:
      - uses: owner/shared/.github/actions/gate-summary@0123456789abcdef0123456789abcdef01234567
`;

const FOLLOWING_YML = `
on:
  workflow_run:
    workflows: [Release]
    types: [completed]
jobs:
  eval:
    if: \${{ github.event.workflow_run.conclusion == 'success' }}
    steps:
      - run: echo "\${{ github.event.workflow_run.head_sha }} \${{ github.event.workflow_run.created_at }}" >> "$GITHUB_STEP_SUMMARY"
`;

const PLAIN_YML = `
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - run: pnpm build
`;

const CALLER_YML = `
jobs:
  ci:
    uses: owner/shared/.github/workflows/reusable-ci.yml@v3
    with:
      node: 26
`;

describe("workflowFacts", () => {
  it("finds a time window with no read of the run that it follows", () => {
    const facts = workflowFacts(EVAL_YML);
    expect(facts).toMatchObject({ gate: false, canSkip: true, writesSummary: false, windowGate: true, shared: [] });
  });

  it("does not flag a workflow that reads the run that it follows, and sees its step summary", () => {
    expect(workflowFacts(FOLLOWING_YML)).toMatchObject({ gate: false, canSkip: true, writesSummary: true, windowGate: false });
  });

  it("knows a gate by its summary action", () => {
    expect(workflowFacts(GATE_YML)).toMatchObject({ gate: true, writesSummary: true });
  });

  it("says that a workflow with no `if` and no reusable call cannot skip", () => {
    expect(workflowFacts(PLAIN_YML)).toMatchObject({ canSkip: false, gate: false, windowGate: false });
  });

  it("lists the reusable workflows that a file calls, with no ref", () => {
    expect(workflowFacts(CALLER_YML)).toMatchObject({ canSkip: true, shared: ["owner/shared/.github/workflows/reusable-ci.yml"] });
  });
});

describe("isGateJob", () => {
  it("knows the summary jobs, also from a reusable workflow", () => {
    expect(isGateJob("CI OK")).toBe(true);
    expect(isGateJob("ci / Security OK")).toBe(true);
    expect(isGateJob("eval")).toBe(false);
    expect(isGateJob("LOOK")).toBe(false);
  });
});

const run = (conclusion: string | null, createdAt = "2026-11-05T03:00:00Z"): SkipRun => ({ id: 1, conclusion, createdAt, event: "schedule" });
const job = (name: string, conclusion: string | null): SkipJob => ({ name, conclusion });

describe("greenSkipOf", () => {
  it("is a green skip when a work job was skipped in a green run", () => {
    expect(greenSkipOf(run("success"), [job("window", "success"), job("eval", "skipped")])).toEqual({ skipped: ["eval"], noneRan: false });
  });

  it("says that no job ran when each work job was skipped", () => {
    expect(greenSkipOf(run("success"), [job("eval", "skipped"), job("CI OK", "success")])).toEqual({ skipped: ["eval"], noneRan: true });
  });

  it.each(["failure", "cancelled", "timed_out", "neutral", null])("counts a job with the conclusion %s as work, because a green run can have a job that fails and continues", (conclusion) => {
    expect(greenSkipOf(run("success"), [job("lint", conclusion), job("eval", "skipped")])).toEqual({ skipped: ["eval"], noneRan: false });
  });

  it("leaves a skipped gate job to the gate summary", () => {
    expect(greenSkipOf(run("success"), [job("build", "success"), job("CI OK", "skipped")])).toBeNull();
  });

  it("is no skip in a run that is not green", () => {
    expect(greenSkipOf(run("failure"), [job("eval", "skipped")])).toBeNull();
    expect(greenSkipOf(run(null), [job("eval", "skipped")])).toBeNull();
  });

  it("is no skip when every job ran", () => {
    expect(greenSkipOf(run("success"), [job("build", "success"), job("test", "success")])).toBeNull();
  });

  // Property: a skipped work job in a green run is always found, and a run with no skipped work job never is.
  const names = fc.constantFrom("build", "test", "eval", "release", "deploy");
  const conclusions = fc.constantFrom("success", "skipped", "neutral");
  for (const seed of SEEDS) {
    it(`finds exactly the skipped work jobs of a green run (seed ${seed})`, () => {
      fc.assert(
        fc.property(fc.array(fc.record({ name: names, conclusion: conclusions }), { maxLength: 8 }), fc.boolean(), (jobs, okSkipped) => {
          const all = [...jobs, job("CI OK", okSkipped ? "skipped" : "success")];
          const found = greenSkipOf(run("success"), all);
          const expected = jobs.filter((j) => j.conclusion === "skipped").map((j) => j.name);
          if (expected.length === 0) expect(found).toBeNull();
          else {
            expect(found?.skipped).toEqual(expected);
            expect(found?.noneRan).toBe(!jobs.some((j) => j.conclusion !== "skipped"));
          }
        }),
        { seed, numRuns: 150 },
      );
    });
  }
});

describe("longestSkipStreak", () => {
  it("counts green skips in a row as one streak, and a run that did the work ends a streak", () => {
    const days = Array.from({ length: 24 }, (_, i) => ({ createdAt: `2026-10-${String(10 + (i % 20)).padStart(2, "0")}T0${i % 10}:00:00Z`, skipped: true }));
    expect(longestSkipStreak(days)).toBe(24);
    const flags = [
      { createdAt: "2026-11-01T00:00:00Z", skipped: true },
      { createdAt: "2026-11-02T00:00:00Z", skipped: true },
      { createdAt: "2026-11-03T00:00:00Z", skipped: false },
      { createdAt: "2026-11-04T00:00:00Z", skipped: true },
    ];
    expect(longestSkipStreak(flags)).toBe(2);
    expect(longestSkipStreak([...flags].reverse())).toBe(2);
  });

  for (const seed of SEEDS) {
    it(`is never more than the count of skips, and never less than 1 when one skip is there (seed ${seed})`, () => {
      fc.assert(
        fc.property(fc.array(fc.boolean(), { maxLength: 40 }), (skipped) => {
          const streak = longestSkipStreak(skipped.map((s, i) => ({ createdAt: String(1000 + i), skipped: s })));
          const total = skipped.filter(Boolean).length;
          expect(streak).toBeLessThanOrEqual(total);
          expect(streak >= 1).toBe(total >= 1);
        }),
        { seed, numRuns: 150 },
      );
    });
  }
});

const caseOf = (repo: string, path: string, text: string, skips: number, over: Partial<WorkflowCase> = {}): WorkflowCase => ({
  repo,
  path,
  facts: workflowFacts(text),
  greenRuns: 30,
  jobsRead: 20,
  skips: Array.from({ length: skips }, (_, i) => ({ run: run("success", `2026-11-0${1 + (i % 9)}T03:00:00Z`), skip: { skipped: ["eval"], noneRan: i % 2 === 0 } })),
  ...over,
});

describe("countGreenSkips", () => {
  const count = countGreenSkips([
    caseOf("one", ".github/workflows/eval.yml", EVAL_YML, 23),
    caseOf("one", ".github/workflows/ci.yml", GATE_YML, 4),
    caseOf("two", ".github/workflows/ci.yml", CALLER_YML, 2),
    caseOf("two", ".github/workflows/build.yml", PLAIN_YML, 0),
    caseOf("three", ".github/workflows/follow.yml", FOLLOWING_YML, 0),
  ]);

  it("leaves a gate out of the count, even with skips", () => {
    expect(count.gates).toBe(1);
    expect(count.rows.map((r) => `${r.repo}/${r.path}`)).toEqual(["one/.github/workflows/eval.yml", "two/.github/workflows/ci.yml"]);
    expect(count.repos).toEqual(["one", "two"]);
  });

  it("gives the skips, the runs with no job run, and the days of the first and the last", () => {
    const eval_ = count.rows[0];
    expect(eval_).toMatchObject({ greenSkips: 23, noneRan: 12, jobs: ["eval"], writesSummary: false });
    expect((eval_?.firstAt ?? "") <= (eval_?.lastAt ?? "")).toBe(true);
  });

  it("counts the workflows that cannot skip, the silent ones, the shared workflows and the window gates", () => {
    expect(count.workflows).toBe(5);
    expect(count.cannotSkip).toBe(1);
    expect(count.silent).toBe(2);
    expect(count.bySharedWorkflow).toEqual({ "owner/shared/.github/workflows/reusable-ci.yml": 2 });
    expect(count.windowGates).toEqual(["one/.github/workflows/eval.yml"]);
  });

  it("gives the wide count and the head count: runs with a skipped job, and runs in which no job ran", () => {
    expect(count.skippedRuns).toBe(25);
    expect(count.noneRanRuns).toBe(12 + 1);
  });

  it("gives the streak of the case, and tells when the case gave no streak", () => {
    expect(countGreenSkips([caseOf("one", "a.yml", EVAL_YML, 3, { streak: 2 })]).rows[0]).toMatchObject({ greenSkips: 3, streak: 2, streakKnown: true });
    expect(count.rows[0]).toMatchObject({ streak: 1, streakKnown: false });
  });

  it("sorts the rows with the most skips first", () => {
    expect(count.rows.map((r) => r.greenSkips)).toEqual([23, 2]);
  });
});

describe("skipSummaryText", () => {
  it("names each skipped job with its reason, and says it when the workflow gave none", () => {
    const text = skipSummaryText([{ job: "eval", reason: "no release in the window of this run" }, { job: "deploy" }]);
    expect(text).toContain("`eval` was skipped. Reason: no release in the window of this run");
    expect(text).toContain("`deploy` was skipped. Reason: the workflow gave none.");
    expect(text).toContain("This run is green");
  });

  it("gives one line of plain text for each job, also for a name and a reason with the signs of Markdown", () => {
    const text = skipSummaryText([{ job: "test (`a`)\n# b", reason: "x\n### <img src=y> [z](https://example.com)" }, { job: "two\nlines" }]);
    expect(text.split("\n").filter((line) => line.startsWith("- "))).toEqual([
      "- test \\(\\`a\\`\\) \\# b was skipped. Reason: x \\#\\#\\# \\<img src\\=y\\> \\[z\\]\\(https\\:\\/\\/example\\.com\\)",
      "- `two lines` was skipped. Reason: the workflow gave none.",
    ]);
    expect(text.split("\n").filter((line) => line.startsWith("#"))).toEqual(["### Skipped jobs"]);
  });

  it("has no skip list for a run that skipped nothing", () => {
    expect(skipSummaryText([])).toBe("No job was skipped.\n");
  });
});
