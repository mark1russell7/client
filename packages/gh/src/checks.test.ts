/** The checks of a head: which results count, the verdict and its laws. */
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkName, checkVerdict, effectiveRollupState, latestChecks, newestResults, newestState, ROLLUP_SELECTION, rollupState } from "./checks.js";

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

describe("one rule for the newest check", () => {
  const time = (minute: number): string => `2026-12-05T10:${String(minute).padStart(2, "0")}:00Z`;
  /** One fact in the form of gh and in the form of GraphQL. */
  const both = (workflow: string, run: number, name: string, status: string, conclusion: string | null, startedAt: string | null) => ({
    gh: { ...check(workflow, run, conclusion ?? "", name), status, startedAt: startedAt ?? "0001-01-01T00:00:00Z" },
    graphql: { name, status, conclusion, startedAt, checkSuite: { workflowRun: { databaseId: run, workflow: { name: workflow } } } },
  });
  const read = (facts: readonly ReturnType<typeof both>[]) => {
    const verdict = checkVerdict(facts.map((f) => f.gh));
    const state = newestState(facts.map((f) => f.graphql));
    return { verdict: verdict.verdict, failed: verdict.failed, state: state.state, names: state.failed };
  };

  it("keeps a red job when another workflow has a green job with the same name", () => {
    const facts = [both("A", 1, "build", "COMPLETED", "FAILURE", time(0)), both("B", 2, "build", "COMPLETED", "SUCCESS", time(5))];
    expect(read(facts)).toEqual({ verdict: "failed", failed: ["build"], state: "FAILURE", names: ["build"] });
    const nodes = facts.map((f) => f.graphql);
    expect(effectiveRollupState({ state: "FAILURE", contexts: { totalCount: 2, nodes } })).toBe("FAILURE");
    expect(ROLLUP_SELECTION).toContain("checkSuite { workflowRun { databaseId workflow { name } } }");
  });

  it("waits for a rerun that has no start time, and for a queued check of a query with no status", () => {
    for (const old of ["SUCCESS", "FAILURE"]) {
      const facts = [both("CI", 1, "test", "COMPLETED", old, time(0)), both("CI", 1, "test", "QUEUED", null, null)];
      for (const list of [facts, [...facts].reverse()]) expect(read(list)).toEqual({ verdict: "pending", failed: [], state: "PENDING", names: [] });
    }
    const older = [{ name: "test", conclusion: "SUCCESS", startedAt: time(0) }, { name: "test", conclusion: null, startedAt: null }];
    for (const list of [older, [...older].reverse()]) expect(newestState(list).state).toBe("PENDING");
  });

  it("keeps a red job that the newest run does not have, and one that it skips", () => {
    const red = both("CI", 10, "test", "COMPLETED", "FAILURE", time(0));
    const lint = both("CI", 11, "lint", "COMPLETED", "SUCCESS", time(5));
    const skipped = both("CI", 11, "test", "COMPLETED", "SKIPPED", time(5));
    const cancelled = both("CI", 11, "test", "COMPLETED", "CANCELLED", time(5));
    const later = both("CI", 12, "test", "COMPLETED", "SKIPPED", time(9));
    for (const list of [[red, lint], [red, skipped], [skipped, red, lint], [red, cancelled, later]]) expect(read(list)).toEqual({ verdict: "failed", failed: ["test"], state: "FAILURE", names: ["test"] });
  });

  it("does not take a skip for the end of a job that still runs, and lets a newer result replace each older one", () => {
    const runs = both("CI", 10, "test", "IN_PROGRESS", null, time(0));
    const skipped = both("CI", 11, "test", "COMPLETED", "SKIPPED", time(5));
    expect(read([runs, skipped]).verdict).toBe("pending");
    expect(read([runs, skipped, both("CI", 12, "test", "COMPLETED", "SUCCESS", time(9))])).toMatchObject({ verdict: "passed", state: "SUCCESS" });
  });

  it("does not count a cancelled copy whose start is the time of its cancel, after the start of the newer run", () => {
    expect(read([both("CI", 1, "test", "COMPLETED", "CANCELLED", time(9)), both("CI", 2, "test", "COMPLETED", "SUCCESS", time(3))])).toMatchObject({ verdict: "passed", state: "SUCCESS" });
  });

  it("gives the same answer for the two forms of one list, in each order", () => {
    const fact = fc
      .record({
        workflow: fc.constantFrom("CI", "Pages"),
        run: fc.integer({ min: 1, max: 4 }),
        name: fc.constantFrom("a", "b"),
        end: fc.constantFrom("SUCCESS", "SKIPPED", "NEUTRAL", "FAILURE", "CANCELLED", "STALE", "QUEUED", "IN_PROGRESS"),
        minute: fc.integer({ min: 0, max: 3 }),
      })
      .map((x) => {
        const open = x.end === "QUEUED" || x.end === "IN_PROGRESS";
        return both(x.workflow, x.run, x.name, open ? x.end : "COMPLETED", open ? null : x.end, x.end === "QUEUED" ? null : time(x.minute));
      });
    const words: Record<string, string> = { passed: "SUCCESS", failed: "FAILURE", pending: "PENDING", none: "NONE" };
    holds(fc.property(fc.array(fact, { maxLength: 10 }), fc.nat(), (facts, turn) => {
      const answer = read(facts);
      expect(answer.state).toBe(words[answer.verdict]);
      const at = facts.length === 0 ? 0 : turn % facts.length;
      const turned = read([...facts.slice(at), ...facts.slice(0, at)].reverse());
      expect([turned.verdict, turned.state, [...turned.failed].sort()]).toEqual([answer.verdict, answer.state, [...answer.names].sort()]);
      expect(latestChecks(facts.map((f) => f.gh))).toEqual(newestResults(facts.map((f) => f.gh)));
    }));
  });
});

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
