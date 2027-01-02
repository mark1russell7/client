/**
 * The rollup of a commit with more than one page of checks: the pages of GraphQL, the state of all the checks, and the reads that
 * give no state. The recorded answers are the two pages of a merged pull request with 129 checks.
 */
import { readFileSync } from "node:fs";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkVerdict, effectiveRollupState, newestState, rollupState, type RollupContext, type StateRollup } from "./checks.js";
import { extractRollupPage, readRollup, readRollupState, rollupPageRequest, type GraphqlRequest } from "./rollup.js";

const SEED = seedOf("gh rollup pages");
const RECORDED = (JSON.parse(readFileSync(new URL("../test/fixtures/recorded-answers.json", import.meta.url), "utf8")) as { readonly rollupPages: { readonly repo: string; readonly sha: string; readonly answers: readonly unknown[] } }).rollupPages;
const REF = { repo: "octo/app", sha: "a".repeat(40) };

const body = (statusCheckRollup: unknown): unknown => ({ data: { repository: { object: { statusCheckRollup } } } });

/** A fake GitHub that gives the checks of one commit in pages, with the place of the next check as the cursor. */
function github(state: string, checks: readonly RollupContext[], size = 100, answerOf = (page: unknown, _read: number): unknown => page) {
  const sent: GraphqlRequest[] = [];
  const send = async (request: GraphqlRequest): Promise<unknown> => {
    sent.push(request);
    // GitHub gives the first page to a query that does not use the cursor
    const from = request.query.includes("(first: 100, after: $after)") ? Number(request.variables["after"] ?? 0) : 0;
    const nodes = checks.slice(from, from + size);
    const hasNextPage = from + size < checks.length;
    return answerOf(body({ state, contexts: { totalCount: checks.length, pageInfo: { hasNextPage, endCursor: nodes.length === 0 ? null : String(from + nodes.length) }, nodes } }), sent.length);
  };
  return { send, sent };
}

const passed = (name: string, startedAt = "2026-12-05T10:10:00Z"): RollupContext => ({ name, conclusion: "SUCCESS", startedAt });
const cancelled = (name: string): RollupContext => ({ name, conclusion: "CANCELLED", startedAt: "2026-12-05T10:00:00Z" });
/** 130 checks: the first one was cancelled, and its newer green run is the last one. */
const REPLACED = [cancelled("test"), ...Array.from({ length: 128 }, (_, i) => passed(`job ${i}`)), passed("test")];

describe("the rollup of a commit with more than 100 checks", () => {
  it("is green when the newer green run is on the second page", async () => {
    const at = github("FAILURE", REPLACED);
    expect(await readRollupState(at.send, REF)).toBe("SUCCESS");
    expect(at.sent.map(({ variables }) => variables)).toEqual([
      { owner: "octo", name: "app", sha: REF.sha },
      { owner: "octo", name: "app", sha: REF.sha, after: "100" },
    ]);
  });

  it("is red when the only red check is on the second page", async () => {
    const red = [...Array.from({ length: 120 }, (_, i) => passed(`job ${i}`)), { ...passed("last"), conclusion: "FAILURE" }];
    const roll = await readRollup(github("FAILURE", red).send, REF);
    expect(rollupState(roll)).toEqual({ state: "FAILURE", failed: ["last"] });
    expect(await readRollupState(github("FAILURE", red).send, REF)).toBe("FAILURE");
  });

  it("starts after the page that the caller has, and reads nothing when that page is the whole list or is not red", async () => {
    const at = github("FAILURE", REPLACED);
    const first = extractRollupPage(await at.send(rollupPageRequest(REF)))?.roll as StateRollup;
    expect(effectiveRollupState(first)).toBe("FAILURE");
    expect(await readRollupState(at.send, REF, { first })).toBe("SUCCESS");
    expect(at.sent.map(({ variables }) => variables["after"])).toEqual([undefined, "100"]);
    // A page of an older query has no cursor, so the read starts at the first check.
    const old: StateRollup = { state: first.state, contexts: { totalCount: 130, nodes: first.contexts.nodes } };
    expect(await readRollupState(at.send, REF, { first: old })).toBe("SUCCESS");
    const none = github("FAILURE", []);
    expect(await readRollupState(none.send, REF, { first: { state: "SUCCESS", contexts: { totalCount: 130, nodes: first.contexts.nodes } } })).toBe("SUCCESS");
    expect(await readRollupState(none.send, REF, { first: { state: "FAILURE", contexts: { totalCount: 1, nodes: [passed("a")] } } })).toBe("SUCCESS");
    expect(await readRollupState(none.send, REF, { first: null })).toBeNull();
    expect(none.sent).toEqual([]);
  });

  it("has the same state for each size of the pages", async () => {
    const check = fc.record({ name: fc.constantFrom("a", "b", "c", "d"), conclusion: fc.constantFrom("SUCCESS", "FAILURE", "CANCELLED", null), startedAt: fc.constantFrom("2026-12-05T10:00:00Z", "2026-12-05T11:00:00Z", "2026-12-05T12:00:00Z") });
    await fc.assert(
      fc.asyncProperty(fc.array(check, { minLength: 1, maxLength: 12 }), fc.integer({ min: 1, max: 13 }), async (checks, size) => {
        const roll = await readRollup(github("FAILURE", checks, size).send, REF);
        expect(roll?.contexts.nodes).toEqual(checks);
        expect(rollupState(roll)).toEqual(newestState(checks));
      }),
      { seed: SEED, numRuns: 500 },
    );
  });
});

describe("the words of GitHub for a check", () => {
  // These are all the values of the enumerations CheckConclusionState, CheckStatusState and StatusState of the GraphQL schema of GitHub.
  const CONCLUSIONS = { SUCCESS: "SUCCESS", NEUTRAL: "SUCCESS", SKIPPED: "SUCCESS", FAILURE: "FAILURE", CANCELLED: "FAILURE", TIMED_OUT: "FAILURE", STARTUP_FAILURE: "FAILURE", ACTION_REQUIRED: "FAILURE", STALE: "FAILURE" } as const;
  const STATUSES = ["QUEUED", "IN_PROGRESS", "WAITING", "PENDING", "REQUESTED"] as const;
  const STATES = { SUCCESS: "SUCCESS", FAILURE: "FAILURE", ERROR: "FAILURE", PENDING: "PENDING", EXPECTED: "PENDING" } as const;
  const VERDICT = { SUCCESS: "passed", FAILURE: "failed", PENDING: "pending" } as const;
  const startedAt = "2026-12-05T10:00:00Z";

  it.each(Object.entries(CONCLUSIONS))("reads the conclusion %s as %s, in the two rules", (conclusion, state) => {
    expect(newestState([{ name: "a", conclusion, startedAt }]).state).toBe(state);
    expect(checkVerdict([{ __typename: "CheckRun", name: "a", status: "COMPLETED", conclusion, startedAt }]).verdict).toBe(VERDICT[state]);
  });

  it.each(STATUSES)("reads the status %s as open, in the two rules", (status) => {
    expect(newestState([{ name: "a", conclusion: null, startedAt }]).state).toBe("PENDING");
    expect(checkVerdict([{ __typename: "CheckRun", name: "a", status, conclusion: "", startedAt }]).verdict).toBe("pending");
  });

  it.each(Object.entries(STATES))("reads the commit status %s as %s, in the two rules", (word, state) => {
    expect(newestState([{ context: "ci/a", state: word, createdAt: startedAt }]).state).toBe(state);
    expect(checkVerdict([{ __typename: "StatusContext", context: "ci/a", state: word, startedAt }]).verdict).toBe(VERDICT[state]);
  });

  it("takes the newest of two commit statuses of one context, in each order", () => {
    const old = { context: "ci/a", state: "FAILURE", createdAt: "2026-12-05T10:00:00Z" };
    const late = { context: "ci/a", state: "SUCCESS", createdAt: "2026-12-05T11:00:00Z" };
    for (const list of [[old, late], [late, old]]) expect(newestState(list)).toEqual({ state: "SUCCESS", failed: [] });
    expect(newestState([{ ...late, state: "ERROR" }, { ...old, state: "SUCCESS" }, { ...old, context: "ci/b", state: "SUCCESS" }])).toEqual({ state: "FAILURE", failed: ["ci/a"] });
  });
});

describe("a rollup that the reader cannot read whole", () => {
  it.each([
    ["an answer with errors", () => ({ data: null, errors: [{ message: "no" }] })],
    ["an answer with errors and a part of the data", (page: unknown) => ({ ...(page as object), errors: [{ message: "no" }] })],
    ["an empty answer", () => null],
    ["a commit that GitHub does not find", () => ({ data: { repository: { object: null } } })],
    ["checks with no list", () => body({ state: "FAILURE", contexts: { totalCount: 2 } })],
    ["a check that is not an object", () => body({ state: "FAILURE", contexts: { totalCount: 1, pageInfo: { hasNextPage: false, endCursor: null }, nodes: [null] } })],
    ["a next page with no cursor", () => body({ state: "FAILURE", contexts: { totalCount: 200, pageInfo: { hasNextPage: true, endCursor: null }, nodes: [passed("a")] } })],
  ])("gives undefined for %s, on the first page and on the second page", async (_, bad) => {
    expect(await readRollup(github("FAILURE", REPLACED, 100, bad).send, REF)).toBeUndefined();
    expect(await readRollup(github("FAILURE", REPLACED, 100, (page, read) => (read === 2 ? bad(page) : page)).send, REF)).toBeUndefined();
    // The state of the caller stays: a red head with no whole read stays red.
    const first = { state: "FAILURE", contexts: { totalCount: 130, nodes: [passed("a")] } };
    expect(await readRollupState(github("FAILURE", REPLACED, 100, bad).send, REF, { first })).toBe("FAILURE");
    expect(await readRollupState(github("FAILURE", REPLACED, 100, bad).send, REF)).toBeUndefined();
  });

  it("does not read for ever when the cursor does not move, or when the list has too many pages", async () => {
    const same = github("FAILURE", REPLACED, 100, () => body({ state: "FAILURE", contexts: { totalCount: 200, pageInfo: { hasNextPage: true, endCursor: "x" }, nodes: [passed("a")] } }));
    expect(await readRollup(same.send, REF)).toBeUndefined();
    expect(same.sent).toHaveLength(2);
    const long = github("FAILURE", REPLACED, 1);
    expect(await readRollup(long.send, REF, { mostPages: 3 })).toBeUndefined();
    expect(long.sent).toHaveLength(3);
  });

  it("is no read when a check came while the pages were read", async () => {
    const grown = github("FAILURE", REPLACED, 100, (page, read) => {
      if (read === 1) return page;
      return body({ state: "FAILURE", contexts: { totalCount: 140, pageInfo: { hasNextPage: false, endCursor: "130" }, nodes: [passed("test")] } });
    });
    expect(rollupState(await readRollup(grown.send, REF)).state).toBe("UNREAD");
  });

  it("gives null for a commit with no check, and the error of a send that fails", async () => {
    expect(await readRollup(async () => body(null), REF)).toBeNull();
    const error = new Error("no link");
    await expect(readRollup(() => Promise.reject(error), REF)).rejects.toBe(error);
    expect(() => rollupPageRequest({ repo: "app", sha: REF.sha })).toThrow(RangeError);
  });
});

describe("the recorded rollup of a merged pull request", () => {
  const send = async ({ variables }: GraphqlRequest): Promise<unknown> => RECORDED.answers[variables["after"] === undefined ? 0 : 1];

  it("has no state with its first page only, and with its 129 checks it names the one check that has no newer run", async () => {
    const first = extractRollupPage(RECORDED.answers[0])?.roll;
    expect(rollupState(first)).toEqual({ state: "UNREAD", failed: [] });
    const roll = await readRollup(send, RECORDED, { first });
    expect([roll?.contexts.totalCount, roll?.contexts.nodes.length]).toEqual([129, 129]);
    // 11 other cancelled checks of the second page have a newer run. GitHub did not expand the name of this one, so its newer run has another name.
    expect(rollupState(roll)).toEqual({ state: "FAILURE", failed: ["github.event.pull_request.draft && 'The gates wait for ready' || 'Harness OK'"] });
    const expanded = (roll?.contexts.nodes ?? []).filter((check) => !check.name?.startsWith("github.event"));
    expect(await readRollupState(github("FAILURE", expanded).send, RECORDED)).toBe("SUCCESS");
  });
});
