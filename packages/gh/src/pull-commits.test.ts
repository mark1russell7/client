/**
 * The commits of a pull request: the query, the reader on a recorded answer, the read in batches, the newest commit, and
 * the procedure `gh.pr.commits` with a fake shell and its telemetry.
 *
 * The answer has the form of an answer of GitHub, with other ids, names and times. Its pull request has a merge commit of
 * the base branch, and then a cherry-pick with a committer time before the time of the commits in front of it.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import { fakeShell, type FakeShellResult } from "@procedures/shell/testing";
import { ghModule } from "./module.js";
import type { GhPrCommitsOutput } from "./types.js";
import { newestCommit, PULL_COMMITS_MAX, pullCommitsOf, pullCommitsQuery, readPullCommits, STATES_BATCH, type PullCommit, type PullCommits } from "./states.js";

const sha = (digit: string): string => digit.repeat(40);
/** One node of the commits, as GitHub gives it. */
const node = (oid: string, committedDate: string, parents = 1, login: string | null = "octo") => ({
  commit: { oid, committedDate, parents: { totalCount: parents }, author: { name: "Octo Cat", user: login === null ? null : { login } } },
});
const RECORDED = {
  totalCount: 5,
  nodes: [
    node(sha("a"), "2026-12-18T01:00:00Z"),
    node(sha("b"), "2026-12-18T01:45:00Z"),
    node(sha("c"), "2026-12-18T01:50:00Z", 2),
    node(sha("d"), "2026-12-17T00:00:00Z", 1, null),
  ],
};
const ONE = [{ repo: "o/a", number: 7 }];
const answerOf = (commits: unknown) => ({ data: { r0: { p0: { commits } } } });
const read = (commits: unknown) => pullCommitsOf(answerOf(commits), pullCommitsQuery(ONE).keys).get("o/a#7");

describe("pullCommitsQuery", () => {
  it("asks for the newest commits of each pull request, with one alias for each", () => {
    const { query, keys } = pullCommitsQuery([...ONE, { repo: "o/b", number: 1 }], 30);
    const field = "commits(last: 30) { totalCount nodes { commit { oid messageHeadline committedDate parents { totalCount } author { name user { login } } } } }";
    expect(query).toBe(`query { r0: repository(owner: "o", name: "a") { p0: pullRequest(number: 7) { ${field} } } r1: repository(owner: "o", name: "b") { p0: pullRequest(number: 1) { ${field} } } }`);
    expect([...keys]).toEqual([["r0.p0", "o/a#7"], ["r1.p0", "o/b#1"]]);
    expect(pullCommitsQuery(ONE).query).toContain(`commits(last: ${PULL_COMMITS_MAX})`);
  });

  it("refuses a bad number and a count that GitHub refuses", () => {
    expect(() => pullCommitsQuery([{ repo: "o/a", number: 0 }])).toThrow(RangeError);
    for (const last of [0, 1.5, PULL_COMMITS_MAX + 1, Number.NaN]) expect(() => pullCommitsQuery(ONE, last)).toThrow(RangeError);
  });
});

describe("pullCommitsOf", () => {
  it("reads each commit of a recorded answer, and the count of all the commits", () => {
    const pull = read(RECORDED) as PullCommits;
    expect(pull.total).toBe(5);
    expect(pull.commits.map((c) => [c.oid[0], c.parents, c.author.login])).toEqual([["a", 1, "octo"], ["b", 1, "octo"], ["c", 2, "octo"], ["d", 1, null]]);
    expect(pull.commits[3]).toEqual({ oid: sha("d"), parents: 1, committedAt: "2026-12-17T00:00:00Z", author: { name: "Octo Cat", login: null } });
  });

  it("reads the first line of the message of each commit, and leaves it out when the answer has none", () => {
    const [plain, titled] = [node(sha("a"), "2026-12-18T01:00:00Z"), node(sha("b"), "2026-12-18T01:45:00Z")];
    const pull = read({ totalCount: 2, nodes: [plain, { commit: { ...titled.commit, messageHeadline: "fix: one word" } }] }) as PullCommits;
    expect(pull.commits.map((commit) => commit.headline)).toEqual([undefined, "fix: one word"]);
    expect(pull.commits[0]).not.toHaveProperty("headline");
  });

  it("tells a pull request that GitHub does not find from a read with no answer", () => {
    const { keys } = pullCommitsQuery([...ONE, { repo: "o/gone", number: 1 }]);
    expect([...pullCommitsOf({ data: { r0: { p0: null }, r1: null }, errors: [{ type: "NOT_FOUND" }] }, keys).values()]).toEqual(["missing", "missing"]);
    const refused = { data: { r0: { p0: null }, r1: null }, errors: [{ type: "FORBIDDEN", path: ["r0", "p0"] }, { type: "NOT_FOUND", path: ["r1"] }] };
    expect([...pullCommitsOf(refused, keys).values()]).toEqual([null, "missing"]);
    for (const answer of [null, "text", { data: null }]) expect([...pullCommitsOf(answer, keys).values()]).toEqual([null, null]);
  });

  it("gives null for a list with a bad commit, not a shorter list", () => {
    const good = node(sha("a"), "2026-12-18T01:00:00Z");
    const bad = [null, {}, node(sha("b"), "yesterday"), { commit: { ...good.commit, parents: null } }, { commit: { ...good.commit, oid: 4 } }];
    for (const one of bad) expect(read({ totalCount: 2, nodes: [good, one] })).toBeNull();
    for (const commits of [undefined, { totalCount: 1 }, { nodes: [good] }]) expect(read(commits)).toBeNull();
    expect(read({ totalCount: 1, nodes: [{ commit: { ...good.commit, author: null } }] })).toMatchObject({ commits: [{ author: { name: null, login: null } }] });
  });
});

describe("newestCommit", () => {
  const { commits } = read(RECORDED) as PullCommits;

  it("gives the latest committer time, not the last commit of the list", () => {
    expect(newestCommit(commits)?.oid).toBe(sha("c"));
    expect(newestCommit(commits, { merges: false })?.oid).toBe(sha("b"));
  });

  it("gives undefined for no commit, and for merge commits only", () => {
    expect(newestCommit([])).toBeUndefined();
    expect(newestCommit([commits[2]!], { merges: false })).toBeUndefined();
    expect(newestCommit([commits[2]!], { merges: true })?.oid).toBe(sha("c"));
  });

  it("gives a commit that no other commit is later than", () => {
    const commit = fc.record({ parents: fc.integer({ min: 0, max: 3 }), at: fc.integer({ min: 0, max: 2_000_000_000 }) });
    fc.assert(
      fc.property(fc.array(commit), (list) => {
        const all = list.map(({ parents, at }, i): PullCommit => ({ oid: String(i), parents, committedAt: new Date(at * 1000).toISOString(), author: { name: null, login: null } }));
        const own = all.filter((c) => c.parents < 2);
        const times = own.map((c) => Date.parse(c.committedAt));
        const found = newestCommit(all, { merges: false });
        expect(found === undefined ? [] : [Date.parse(found.committedAt)]).toEqual(times.length === 0 ? [] : [Math.max(...times)]);
      }),
      { seed: seedOf("gh: newestCommit"), numRuns: 200 },
    );
  });
});

describe("readPullCommits", () => {
  it("sends one query for each batch, and joins the answers", async () => {
    const pulls = Array.from({ length: STATES_BATCH + 1 }, (_, i) => ({ repo: "o/a", number: i + 1 }));
    const queries: string[] = [];
    const out = await readPullCommits(
      pulls,
      async (query) => {
        queries.push(query);
        const aliases = [...query.matchAll(/p\d+(?=: pullRequest)/g)].map((m) => m[0]);
        return { data: { r0: Object.fromEntries(aliases.map((alias) => [alias, { commits: RECORDED }])) } };
      },
      5,
    );
    expect(queries).toHaveLength(2);
    expect(queries.every((query) => query.includes("commits(last: 5)"))).toBe(true);
    expect([...out.keys()]).toEqual(pulls.map((p) => `o/a#${p.number}`));
    expect([...out.values()].every((v) => v !== null && v !== "missing" && v.total === 5)).toBe(true);
  });

  it("sends nothing for no pull request, and gives the error of the transport to the caller", async () => {
    expect((await readPullCommits([], () => Promise.reject(new Error("a call")))).size).toBe(0);
    await expect(readPullCommits(ONE, () => Promise.reject(new Error("no network")))).rejects.toThrow("no network");
  });
});

/** A registry with a fake gh that gives one answer. */
function fake(result: FakeShellResult) {
  const shell = fakeShell(() => result);
  return { calls: shell.calls, registry: createRegistry(shell.module, ghModule) };
}

describe("gh.pr.commits", () => {
  const call = async (registry: ReturnType<typeof fake>["registry"], input: unknown) =>
    outputValue(await invokePath<GhPrCommitsOutput>(["gh", "pr", "commits"], input, { registry }), ["gh", "pr", "commits"]);

  it("sends one GraphQL query through gh, and gives the commits", async () => {
    const titled = { ...RECORDED, nodes: RECORDED.nodes.map(({ commit }) => ({ commit: { ...commit, messageHeadline: `work ${commit.oid[0]}` } })) };
    const { calls, registry } = fake({ stdout: JSON.stringify(answerOf(titled)) });
    const out = await call(registry, { repo: "o/a", pr: 7, last: 4 });
    expect(out).toEqual({ total: 5, commits: (read(titled) as PullCommits).commits });
    expect(out.commits[0]?.headline).toBe("work a");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ command: "gh", args: ["api", "graphql", "--method", "POST", "-f", `query=${pullCommitsQuery(ONE, 4).query}`] });
  });

  it("throws for a pull request that GitHub does not find, and for an answer that is not complete", async () => {
    await expect(call(fake({ stdout: JSON.stringify({ data: { r0: { p0: null } }, errors: [{ type: "NOT_FOUND", path: ["r0", "p0"] }] }) }).registry, { repo: "o/a", pr: 7 })).rejects.toThrow("does not find o/a#7");
    await expect(call(fake({ stdout: JSON.stringify(answerOf({ totalCount: 1, nodes: [null] })) }).registry, { repo: "o/a", pr: 7 })).rejects.toThrow("no full list");
    await expect(call(fake({ exitCode: 1, stderr: "Could not resolve to a PullRequest" }).registry, { repo: "o/a", pr: 7 })).rejects.toThrow("Could not resolve");
  });

  it("refuses an input with no repository or a bad count, and starts no gh", async () => {
    const { calls, registry } = fake({ stdout: "{}" });
    for (const input of [{ pr: 7 }, { repo: "o/a", pr: 0 }, { repo: "o/a", pr: 7, last: PULL_COMMITS_MAX + 1 }]) await expect(call(registry, input)).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe("the telemetry of gh.pr.commits", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives one client span for each call, and an error status for a failed call", async () => {
    const method = pathToMethod(["gh", "pr", "commits"]);
    await new Client({ transport: new LocalTransport({ registry: fake({ stdout: JSON.stringify(answerOf(RECORDED)) }).registry }) }).call(method, { repo: "o/a", pr: 7 });
    const failing = new Client({ transport: new LocalTransport({ registry: fake({ exitCode: 1, stderr: "no answer" }).registry }) });
    await expect(failing.call(method, { repo: "o/a", pr: 7 })).rejects.toThrow();
    const spans = (await capture.spans()).filter((span) => span.name === "gh.pr.commits" && span.kind === SpanKind.CLIENT);
    expect(spans.map((span) => span.attributes["rpc.method"])).toEqual(["gh.pr.commits", "gh.pr.commits"]);
    expect(spans.map((span) => span.status.code)).toEqual([SpanStatusCode.UNSET, SpanStatusCode.ERROR]);
  });
});
