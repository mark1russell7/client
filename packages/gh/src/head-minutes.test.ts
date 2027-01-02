// The job minutes on replaced heads: the minutes of a job, the fate of a run, the window, and the reader on fake answers of GitHub.
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { fateOf, headMinutes, jobMinutes, jobsQuery, pullsQuery, readHeads, type HeadRun, type JobSpan, type PullHeads } from "./head-minutes.js";

const FROM = "2026-12-03T00:00:00Z";
const TO = "2026-12-10T00:00:00Z";
const job = (minutes: number, extra: Partial<JobSpan> = {}): JobSpan => ({ name: "arm", conclusion: "SUCCESS", startedAt: "2026-12-04T00:00:00Z", completedAt: new Date(Date.parse("2026-12-04T00:00:00Z") + minutes * 60_000).toISOString(), ...extra });
const run = (id: string, head: string, conclusion: string | null, jobs: readonly JobSpan[], extra: Partial<HeadRun> = {}): HeadRun => ({ id, pull: 1, head, conclusion, createdAt: "2026-12-04T00:00:00Z", jobs, ...extra });
const pull = (number: number, drafted = false): PullHeads => ({ number, lastHead: "last", drafted, lostHeads: 0 });
const measure = (pulls: readonly PullHeads[], runs: readonly HeadRun[], from = FROM, to = TO) => headMinutes(pulls, runs, Date.parse(from), Date.parse(to));

describe("the minutes of a job", () => {
  it("counts each started minute, and nothing for a job with no runner or with no end", () => {
    assert.equal(jobMinutes(job(1)), 1);
    assert.equal(jobMinutes(job(1.01)), 2);
    assert.equal(jobMinutes(job(0)), 0);
    assert.equal(jobMinutes(job(5, { conclusion: "SKIPPED" })), 0);
    assert.equal(jobMinutes(job(5, { completedAt: null })), 0);
    assert.equal(jobMinutes(job(5, { startedAt: null })), 0);
    assert.equal(jobMinutes(job(3, { conclusion: "CANCELLED" })), 3);
  });
});

describe("the fate of a run", () => {
  it("comes from its conclusion first, then from its head", () => {
    assert.equal(fateOf(run("a", "old", "SUCCESS", []), "last"), "replaced");
    assert.equal(fateOf(run("a", "last", "SUCCESS", []), "last"), "last");
    assert.equal(fateOf(run("a", "last", "CANCELLED", []), "last"), "cancelled");
    assert.equal(fateOf(run("a", "old", "FAILURE", []), "last"), "failed");
  });

  it("is open for a run with no end, and it is no failure for a run that did no work", () => {
    const fate = (conclusion: string | null): string => fateOf(run("a", "last", conclusion, []), "last");
    assert.deepEqual([null, "SKIPPED"].map(fate), ["open", "skipped"]);
    assert.deepEqual(["FAILURE", "TIMED_OUT", "STARTUP_FAILURE"].map(fate), ["failed", "failed", "failed"]);
    assert.deepEqual(["NEUTRAL", "STALE", "ACTION_REQUIRED", "A_NEW_WORD", ""].map(fate), ["other", "other", "other", "other", "other"]);
  });
});

describe("the count of a window", () => {
  it("counts each run one time by its fate, and the part of the pull requests that were never a draft", () => {
    const old = run("a", "old", "SUCCESS", [job(10), job(5)]);
    const answer = measure([pull(1), pull(2, true)], [old, old, run("b", "old", "SUCCESS", [job(7)], { pull: 2 }), run("c", "last", "SUCCESS", [job(4)]), run("d", "old", "CANCELLED", [job(3)]), run("e", "old", "FAILURE", [job(1)])]);
    assert.deepEqual(answer.fates.replaced, { runs: 2, minutes: 22, weekMinutes: 22 });
    assert.deepEqual(answer.neverDraft, { runs: 1, minutes: 15, weekMinutes: 15 });
    assert.deepEqual([answer.fates.last.minutes, answer.fates.cancelled.minutes, answer.fates.failed.minutes], [4, 3, 1]);
    assert.deepEqual([answer.pulls, answer.drafted], [2, 1]);
  });

  it("gives each fate its own count, and the fates have each run of the window", () => {
    const words = ["SUCCESS", "CANCELLED", "FAILURE", "SKIPPED", "NEUTRAL", null];
    const { fates } = measure([pull(1)], words.map((word, at) => run(`r${String(at)}`, "last", word, [job(at + 1)])));
    const minutes = Object.fromEntries(Object.entries(fates).map(([fate, count]) => [fate, count.minutes]));
    assert.deepEqual(minutes, { cancelled: 2, replaced: 0, last: 1, failed: 3, open: 6, skipped: 4, other: 5 });
  });

  it("counts a run of two pull requests as replaced only when each one has a later head", () => {
    const shared = (head: string): HeadRun => run("a", head, "SUCCESS", [job(4)], { others: [2] });
    const stacked = [pull(1), { ...pull(2), lastHead: "top" }];
    const runsOf = (answer: ReturnType<typeof measure>): number[] => [answer.fates.last.runs, answer.fates.replaced.runs, answer.neverDraft.runs];
    assert.deepEqual(runsOf(measure(stacked, [shared("top")])), [1, 0, 0]);
    assert.deepEqual(runsOf(measure(stacked, [shared("last")])), [1, 0, 0]);
    assert.deepEqual(runsOf(measure(stacked, [shared("old")])), [0, 1, 1]);
    assert.deepEqual(runsOf(measure([pull(1), pull(2, true)], [shared("old")])), [0, 1, 0]);
    assert.throws(() => measure([pull(1)], [shared("old")]), /pull request 2/);
  });

  it("counts no minute for a job whose end is before its start", () => {
    assert.equal(measure([pull(1)], [run("a", "last", "SUCCESS", [job(-3), job(2)])]).fates.last.minutes, 2);
  });

  it("takes a run at the start of the window and leaves out a run at its end", () => {
    const at = (createdAt: string): number => measure([pull(1)], [run("a", "old", "SUCCESS", [job(1)], { createdAt })]).fates.replaced.runs;
    assert.deepEqual([at(FROM), at(TO), at("2026-12-02T23:59:59Z")], [1, 0, 0]);
  });

  it("gives the minutes of a week at the pace of the window", () => {
    const week = (from: string): number => measure([pull(1)], [run("a", "old", "SUCCESS", [job(100)], { createdAt: "2026-12-09T00:00:00Z" })], from).fates.replaced.weekMinutes;
    assert.deepEqual([week(FROM), week("2026-12-06T12:00:00Z")], [100, 200]);
  });

  it("refuses a window with no length and a run of an unknown pull request", () => {
    assert.throws(() => measure([], [], TO, FROM), /no length/);
    assert.throws(() => measure([], [run("a", "old", "SUCCESS", [])]), /pull request 1/);
  });
});

describe("the reader", () => {
  const suite = (id: string, extra: Record<string, unknown> = {}) => ({ id, createdAt: "2026-12-04T00:00:00Z", conclusion: "SUCCESS", workflowRun: { event: "pull_request", workflow: { name: "Arms" } }, ...extra });
  const commit = (oid: string, ...suites: unknown[]) => ({ oid, checkSuites: { totalCount: suites.length, nodes: suites } });
  const checkRun = (id: string) => ({ id, name: id, conclusion: "SUCCESS", startedAt: "2026-12-04T00:00:00Z", completedAt: "2026-12-04T00:02:00Z" });
  const node = (extra: Record<string, unknown> = {}) => ({ number: 1, isDraft: false, closedAt: null, headRefOid: "last", commits: { totalCount: 1, nodes: [{ commit: commit("last", suite("S1")) }] }, timelineItems: { totalCount: 6, filteredCount: 0, nodes: [] }, ...extra });
  const jobsOf = (query: string) => ({ nodes: [...query.matchAll(/"(S\d+)"/g)].map(([, id]) => ({ id, first: { totalCount: 2, nodes: [checkRun("j1"), checkRun("j2")] }, last: { nodes: [checkRun("j2")] } })) });
  const read = async (...pages: Record<string, unknown>[][]) => {
    const queries: string[] = [];
    const ask = async (query: string) => {
      queries.push(query);
      if (query.startsWith("query { nodes")) return jobsOf(query);
      const page = queries.filter((one) => one.startsWith("query { search")).length - 1;
      return { search: { pageInfo: { hasNextPage: page + 1 < pages.length, endCursor: `c${String(page)}` }, nodes: pages[page] } };
    };
    return { ...(await readHeads(ask, "o/r", "Arms", FROM, TO)), queries };
  };

  it("reads the runs of the commits and of the commits before each force push, on each page", async () => {
    const pushed = node({ timelineItems: { totalCount: 7, filteredCount: 1, nodes: [{ __typename: "HeadRefForcePushedEvent", beforeCommit: commit("old", suite("S2")) }] } });
    const { pulls, runs, queries } = await read([pushed], [node({ number: 2, commits: { totalCount: 1, nodes: [{ commit: commit("last", suite("S3")) }] } })]);
    assert.deepEqual(runs.map((one) => [one.id, one.pull, one.head, one.jobs.length]), [["S1", 1, "last", 2], ["S2", 1, "old", 2], ["S3", 2, "last", 2]]);
    assert.deepEqual(pulls.map((one) => [one.number, one.drafted, one.lostHeads]), [[1, false, 0], [2, false, 0]]);
    assert.equal(queries.length, 3);
    assert.match(queries[1] ?? "", /after: "c0"/);
  });

  it("gives a run of a commit that two pull requests have to both of them, in each order of the pages", async () => {
    const shared = { totalCount: 1, nodes: [{ commit: commit("base", suite("S1")) }] };
    const low = node({ headRefOid: "base", commits: shared });
    const high = node({ number: 2, headRefOid: "top", commits: shared });
    for (const pages of [[low, high], [high, low]]) {
      const { pulls, runs } = await read(pages);
      assert.equal(runs.length, 1);
      assert.deepEqual([runs[0]?.pull, ...(runs[0]?.others ?? [])].sort(), [1, 2]);
      const { fates } = headMinutes(pulls, runs, Date.parse(FROM), Date.parse(TO));
      assert.deepEqual([fates.last.runs, fates.replaced.runs], [1, 0]);
    }
  });

  it("gives a run one pull request when two reads of that pull request have its commit", async () => {
    const again = node({ timelineItems: { totalCount: 1, filteredCount: 1, nodes: [{ __typename: "HeadRefForcePushedEvent", beforeCommit: commit("last", suite("S1")) }] } });
    const { runs } = await read([again], [node()]);
    assert.deepEqual(runs.map((one) => [one.id, one.pull, one.others ?? []]), [["S1", 1, []]]);
  });

  it("leaves out an entry with no number and a check suite with no run of a workflow", async () => {
    const broken = [suite("S8", { workflowRun: { event: "pull_request", workflow: null } }), suite("S9", { conclusion: 7 })];
    const { pulls, runs } = await read([{ title: "no number" }, node({ commits: { totalCount: 1, nodes: [{ commit: commit("last", ...broken) }, { commit: null }] } })]);
    assert.deepEqual([pulls.length, runs.map((one) => [one.id, one.conclusion])], [1, [["S9", null]]]);
  });

  it("asks for the jobs of 40 runs in one call", async () => {
    const many = Array.from({ length: 41 }, (_, at) => suite(`S${String(at)}`));
    const { runs, queries } = await read([node({ commits: { totalCount: 1, nodes: [{ commit: commit("last", ...many) }] } })]);
    assert.equal(runs.length, 41);
    assert.deepEqual(queries.slice(1).map((query) => [...query.matchAll(/"S\d+"/g)].length), [40, 1]);
  });

  it("stops after the 40 pages that the search gives, and at an answer with no search", async () => {
    let calls = 0;
    const endless = async () => {
      calls += 1;
      return { search: { pageInfo: { hasNextPage: true, endCursor: "c" }, nodes: [] } };
    };
    await assert.rejects(readHeads(endless, "o/r", "Arms", FROM, TO), /more pull requests than the search gives/);
    assert.equal(calls, 40);
    assert.deepEqual(await readHeads(async () => ({}), "o/r", "Arms", FROM, TO), { pulls: [], runs: [] });
  });

  it("leaves out another workflow, another event and a run outside the window", async () => {
    const others = [suite("S4", { workflowRun: { event: "pull_request", workflow: { name: "CI" } } }), suite("S5", { workflowRun: { event: "workflow_dispatch", workflow: { name: "Arms" } } }), suite("S6", { createdAt: TO }), suite("S7", { workflowRun: null })];
    const { runs, queries } = await read([node({ commits: { totalCount: 1, nodes: [{ commit: commit("last", ...others) }] } })]);
    assert.deepEqual(runs, []);
    assert.equal(queries.length, 1);
  });

  it("marks a pull request that was a draft, and counts each head that the read does not have", async () => {
    const events = [{ __typename: "ReadyForReviewEvent" }, { __typename: "HeadRefForcePushedEvent", beforeCommit: null }];
    const { pulls } = await read([node({ commits: { totalCount: 4, nodes: [] }, timelineItems: { totalCount: 9, filteredCount: 3, nodes: events } }), node({ number: 2, isDraft: true }), node({ number: 3, closedAt: "2026-12-01T00:00:00Z" }), node({ number: 4, commits: { totalCount: 1, nodes: [{ commit: { oid: "last", checkSuites: { totalCount: 31, nodes: [] } } }] } })]);
    assert.deepEqual(pulls.map((one) => [one.number, one.drafted, one.lostHeads]), [[1, true, 6], [2, true, 0], [4, false, 1]]);
  });

  it("stops when a run has more jobs than the read, and does not count it as a small run", async () => {
    const ask = async (query: string) => (query.startsWith("query { search") ? { search: { nodes: [node()] } } : { nodes: [{ id: "S1", first: { totalCount: 201, nodes: [checkRun("j1")] }, last: { nodes: [checkRun("j2")] } }] });
    await assert.rejects(readHeads(ask, "o/r", "Arms", FROM, TO), /has 201 jobs, and the read has 2/);
    const none = async (query: string) => (query.startsWith("query { search") ? { search: { nodes: [node()] } } : { nodes: [] });
    await assert.rejects(readHeads(none, "o/r", "Arms", FROM, TO), /has no jobs/);
  });

  it("puts the window and the ids into the queries as quoted texts", async () => {
    assert.match(pullsQuery("o/r", FROM, TO), /query: "repo:o\/r is:pr created:<2026-12-10T00:00:00Z updated:>=2026-12-03T00:00:00Z sort:created-desc"/);
    assert.match(jobsQuery(["a", "b"]), /ids: \["a","b"\]/);
  });
});
