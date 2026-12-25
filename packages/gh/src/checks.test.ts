/** The checks of a head: which results count, the verdict and its laws. */
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkName, checkVerdict, effectiveRollupState, latestChecks, newestResults, newestState, rollupState } from "./checks.js";

const check = (workflowName: string, run: number, conclusion: string, name = "bench") => ({
  __typename: "CheckRun",
  name,
  workflowName,
  status: "COMPLETED",
  conclusion,
  detailsUrl: `https://github.com/o/r/actions/runs/${run}/job/${run * 10}`,
});

/** Two events of one push gave two runs of each workflow, and the concurrency group of Pages cancelled the older copy. */
const PAGES = ["pages / ref", "pages / build", "pages / deploy", "pages / indexnow"];
const TWO_EVENTS = [
  ...PAGES.map((name) => check("Pages", 10, "CANCELLED", name)),
  ...["lint", "test", "types", "CI OK"].map((name) => check("CI", 11, "SUCCESS", name)),
  ...PAGES.map((name) => check("Pages", 20, "SUCCESS", name)),
  ...["lint", "test", "types", "CI OK"].map((name) => check("CI", 21, "SUCCESS", name)),
];

describe("latestChecks", () => {
  it("keeps only the newest run of each workflow", () => {
    const rollup = [check("Joint bench", 100, "CANCELLED"), check("Joint bench", 101, "SUCCESS"), check("Joint bench", 102, "SUCCESS"), check("CI", 90, "SUCCESS", "test")];
    expect(latestChecks(rollup).map((c) => [c.workflowName, c.detailsUrl.match(/runs\/(\d+)/)?.[1]])).toEqual([["Joint bench", "102"], ["CI", "90"]]);
  });

  it("keeps a newest run that failed, and every job of that run", () => {
    const rollup = [check("CI", 5, "SUCCESS", "a"), check("CI", 6, "FAILURE", "a"), check("CI", 6, "SUCCESS", "b")];
    expect(latestChecks(rollup).map((c) => [c.name, c.conclusion])).toEqual([["a", "FAILURE"], ["b", "SUCCESS"]]);
  });

  it("keeps a commit status and a check without a run id", () => {
    const status = { __typename: "StatusContext", context: "ci/external", state: "SUCCESS" };
    const app = { __typename: "CheckRun", name: "codecov", workflowName: "", status: "COMPLETED", conclusion: "SUCCESS", detailsUrl: "https://codecov.io/x" };
    expect(latestChecks([status, app])).toEqual([status, app]);
  });
});

describe("checkVerdict", () => {
  it("passes a head with two events: the cancelled copy has a newer green run of the same workflow", () => {
    expect(checkVerdict(TWO_EVENTS)).toEqual({ verdict: "passed", failed: [], pending: [], unread: 0, superseded: 8, cancelledCopies: 4 });
  });

  it("fails the same rollup with no newer Pages run: a cancelled check with no newer run is a fail", () => {
    const alone = TWO_EVENTS.filter((c) => !c.detailsUrl.includes("/runs/20/"));
    const v = checkVerdict(alone);
    expect(v.verdict).toBe("failed");
    expect(v.failed).toEqual(PAGES);
    expect(v.cancelledCopies).toBe(0);
  });

  it("keeps a newer run that failed: only the run order decides, not the colour", () => {
    expect(checkVerdict([check("CI", 1, "SUCCESS"), check("CI", 2, "FAILURE")])).toMatchObject({ verdict: "failed", failed: ["bench"], superseded: 1, cancelledCopies: 0 });
  });

  it("gives pending for a newest check that is not complete, and no-read for a check that it cannot read", () => {
    expect(checkVerdict([check("CI", 1, "CANCELLED"), { ...check("CI", 2, ""), status: "IN_PROGRESS", conclusion: null }]).verdict).toBe("pending");
    expect(checkVerdict([check("CI", 1, "SUCCESS"), check("CI", 1, "SOMETHING_NEW", "other")])).toMatchObject({ verdict: "no-read", unread: 1 });
    expect(checkVerdict([check("CI", 1, "SUCCESS"), "not a check"])).toMatchObject({ verdict: "no-read", unread: 1 });
    expect(checkVerdict({ statusCheckRollup: [] })).toMatchObject({ verdict: "no-read", unread: 1 });
    // A fail is a fact: a check that does not read does not hide it.
    expect(checkVerdict([check("CI", 1, "FAILURE"), check("CI", 1, "SOMETHING_NEW", "other")]).verdict).toBe("failed");
  });

  it("reads commit statuses, and gives none for an empty rollup", () => {
    expect(checkVerdict([{ __typename: "StatusContext", context: "gate", state: "PENDING" }]).verdict).toBe("pending");
    expect(checkVerdict([{ context: "gate", state: "ERROR" }])).toMatchObject({ verdict: "failed", failed: ["gate"] });
    expect(checkVerdict([]).verdict).toBe("none");
  });
});

const SEEDS = [seedOf("gh: checks/1"), seedOf("gh: checks/2")];
const holds = (property: fc.IRawProperty<unknown[]>): void => {
  for (const seed of SEEDS) fc.assert(property, { seed, numRuns: 100 });
};
const CONCLUSIONS = ["SUCCESS", "SKIPPED", "NEUTRAL", "FAILURE", "CANCELLED", "TIMED_OUT"] as const;
const anyCheck = fc.record({ workflow: fc.constantFrom("CI", "Pages", "Lab"), run: fc.integer({ min: 1, max: 6 }), conclusion: fc.constantFrom(...CONCLUSIONS), name: fc.constantFrom("a", "b") });
const anyRollup = fc.array(anyCheck, { maxLength: 12 }).map((xs) => xs.map((x) => check(x.workflow, x.run, x.conclusion, x.name)));

describe("checkVerdict laws", () => {
  it("does not depend on the order of the rollup", () => {
    holds(fc.property(anyRollup, fc.integer(), (rollup, salt) => {
      const shuffled = [...rollup].sort((a, b) => ((JSON.stringify(a).length * salt) % 7) - ((JSON.stringify(b).length * salt) % 7));
      expect(checkVerdict(shuffled).verdict).toBe(checkVerdict(rollup).verdict);
    }));
  });

  it("gives the same verdict after a cancelled copy of an older run is added", () => {
    holds(fc.property(anyRollup, fc.constantFrom("CI", "Pages", "Lab"), fc.constantFrom("a", "b"), (rollup, workflow, name) => {
      const before = checkVerdict(rollup);
      const has = rollup.some((c) => c.workflowName === workflow);
      const copy = check(workflow, 0, "CANCELLED", name);
      // Run 0 is older than each run of the rollup: it counts only when its workflow has no run.
      const after = checkVerdict([copy, ...rollup]);
      if (has) expect(after.verdict).toBe(before.verdict);
      else expect(after.verdict).toBe("failed");
    }));
  });

  it("fails each rollup whose newest run has a failed or cancelled check", () => {
    holds(fc.property(anyRollup, (rollup) => {
      const newest = latestChecks(rollup);
      const red = newest.some((c) => ["FAILURE", "CANCELLED", "TIMED_OUT"].includes(c.conclusion));
      expect(checkVerdict(rollup).verdict === "failed").toBe(red);
    }));
  });
});

describe("effectiveRollupState", () => {
  const cancelled = { name: "Joint bench OK", conclusion: "CANCELLED", startedAt: "2026-12-05T10:01:00Z" };
  const passed = { name: "Joint bench OK", conclusion: "SUCCESS", startedAt: "2026-12-05T10:20:00Z" };
  const roll = (state: string, nodes: object[], totalCount = nodes.length) => ({ state, contexts: { totalCount, nodes } });

  it("reads a red state as green when a later run replaced the cancelled run", () => {
    expect(effectiveRollupState(roll("FAILURE", [cancelled, passed]))).toBe("SUCCESS");
    expect(effectiveRollupState(roll("ERROR", [passed, cancelled]))).toBe("SUCCESS");
  });

  it("keeps a red state when the newest run is red, or when the page is cut", () => {
    expect(effectiveRollupState(roll("FAILURE", [passed, { ...cancelled, startedAt: "2026-12-05T11:00:00Z" }]))).toBe("FAILURE");
    expect(effectiveRollupState(roll("FAILURE", [passed], 101))).toBe("FAILURE");
  });

  it("reads a red state as pending when the newest run still runs, and keeps a state that is not red", () => {
    expect(effectiveRollupState(roll("FAILURE", [cancelled, { name: "Joint bench OK", conclusion: null, startedAt: "2026-12-05T10:20:00Z" }]))).toBe("PENDING");
    expect(effectiveRollupState(roll("PENDING", [cancelled]))).toBe("PENDING");
    expect(effectiveRollupState(roll("SUCCESS", [cancelled]))).toBe("SUCCESS");
    expect(effectiveRollupState(null)).toBeNull();
  });
});

describe("newestResults", () => {
  const at = (conclusion: string, completedAt: string, name = "test") => ({ name, workflowName: "CI", status: "COMPLETED", conclusion, completedAt });

  it("keeps the newest result of each job, also when the newest run skipped the job", () => {
    const red = at("FAILURE", "2026-12-05T10:00:00Z");
    const green = at("SUCCESS", "2026-12-05T11:00:00Z");
    expect(newestResults([red, green])).toEqual([green]);
    expect(newestResults([green, red])).toEqual([green]);
    expect(newestResults([red, at("SUCCESS", "2026-12-05T11:00:00Z", "lint")])).toHaveLength(2);
  });

  it("counts a run that waits for a runner as the newest, and a complete check with no time as the oldest", () => {
    const done = at("SUCCESS", "2026-12-05T11:00:00Z");
    const queued = { name: "test", workflowName: "CI", status: "QUEUED", conclusion: null, startedAt: "0001-01-01T00:00:00Z" };
    expect(newestResults([done, queued])).toEqual([queued]);
    expect(newestResults([at("FAILURE", ""), done])).toEqual([done]);
  });
});

describe("newestState", () => {
  it("names the red checks, and gives NONE for no check", () => {
    expect(newestState([{ name: "a", conclusion: "SUCCESS" }, { context: "b", state: "ERROR" }])).toEqual({ state: "FAILURE", failed: ["b"] });
    expect(newestState([])).toEqual({ state: "NONE", failed: [] });
    expect(checkName({ context: "gate" })).toBe("gate");
    expect(checkName({})).toBe("a check");
  });

  it("gives UNREAD for a rollup with more checks than its page", () => {
    expect(rollupState({ state: "SUCCESS", contexts: { totalCount: 101, nodes: [{ name: "a", conclusion: "SUCCESS" }] } })).toEqual({ state: "UNREAD", failed: [] });
    expect(rollupState(null)).toEqual({ state: "NONE", failed: [] });
  });
});
