/**
 * The procedures on the pure modules of the pull requests and the runs: `gh.pr.verdict`, `gh.pr.stacks`, `gh.pr.restack`,
 * `gh.pr.hot-spots`, `gh.run.skips` and `gh.call.parse`, with a fake shell, and their telemetry.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import { fakeShell, type FakeShellResult } from "@procedures/shell/testing";
import { ghModule } from "./module.js";
import { VERDICT_METRIC } from "./procedures/gh/pr/verdict.js";
import { isPullRef, pullFieldsQuery, pullStatesOf, pullStatesQuery } from "./states.js";

beforeEach(() => vi.stubEnv("TZ", "UTC"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** A registry with a fake gh that gives the answers in turn. */
function fake(...answers: Array<unknown | FakeShellResult>) {
  const shell = fakeShell((_input, index) => {
    const answer = answers[index];
    return answer !== null && typeof answer === "object" && "exitCode" in answer ? (answer as FakeShellResult) : { stdout: JSON.stringify(answer) };
  });
  const registry = createRegistry(shell.module, ghModule);
  const call = async <T = unknown>(key: string, input: unknown): Promise<T> => {
    const path = key.split(".");
    return outputValue(await invokePath<T>(path, input, { registry }), path);
  };
  return { calls: shell.calls, registry, call };
}

const HEAD = "a".repeat(40);
const run = (id: number, conclusion: string, name = "test") => ({ __typename: "CheckRun", name, workflowName: "CI", status: "COMPLETED", conclusion, detailsUrl: `https://github.com/o/r/actions/runs/${id}/job/1` });
const open = (number: number, headRefName: string, baseRefName = "main") => ({ number, headRefName, baseRefName, title: `t${number}`, isDraft: false, isCrossRepository: false });
const OPEN = [open(1, "a"), open(2, "b", "a"), open(3, "c", "b"), open(4, "d")];

describe("gh.pr.verdict", () => {
  it("passes a head whose cancelled run has a later green run, with one call of gh", async () => {
    const { calls, call } = fake({ number: 7, headRefOid: HEAD, statusCheckRollup: [run(1, "CANCELLED"), run(2, "SUCCESS")] });
    expect(await call("gh.pr.verdict", { repo: "o/r", pr: "7" })).toEqual({ pr: 7, head: HEAD, verdict: "passed", failed: [], pending: [], unread: 0, superseded: 1, cancelledCopies: 1 });
    expect(calls.map((c) => c.args)).toEqual([["pr", "view", "7", "--json", "number,headRefOid,statusCheckRollup,mergeStateStatus", "--repo", "o/r"]]);
  });

  it("names the failed check, and refuses a value that gh reads as an option", async () => {
    const { calls, call } = fake({ number: 7, headRefOid: HEAD, statusCheckRollup: [run(1, "SUCCESS"), run(2, "FAILURE")] });
    expect(await call("gh.pr.verdict", { pr: "7" })).toMatchObject({ verdict: "failed", failed: ["test"] });
    await expect(call("gh.pr.verdict", { pr: "--web" })).rejects.toThrow('starts with "-"');
    expect(calls).toHaveLength(1);
  });
});

describe("gh.pr.stacks", () => {
  it("gives each open pull request with its depth and its parent", async () => {
    const { items, deepest } = await fake(OPEN).call<{ items: Array<{ pr: number; depth: number; parent?: number }>; deepest: number }>("gh.pr.stacks", { repo: "o/r" });
    expect(items.map((item) => [item.pr, item.depth, item.parent])).toEqual([[1, 1, undefined], [2, 2, 1], [3, 3, 2], [4, 1, undefined]]);
    expect(deepest).toBe(3);
    expect(await fake([]).call("gh.pr.stacks", {})).toEqual({ items: [], deepest: 0 });
  });

  it("throws for an answer that is no list, so no caller reads it as no pull request", async () => {
    await expect(fake({}).call("gh.pr.stacks", {})).rejects.toThrow("gave no list");
  });
});

describe("gh.pr.restack", () => {
  it("plans the move, the rebase and the push of each child of a merged parent, and runs none of them", async () => {
    const { calls, call } = fake({ number: 1, state: "MERGED", headRefName: "a", baseRefName: "main", headRefOid: HEAD }, OPEN.slice(1));
    expect(await call("gh.pr.restack", { repo: "o/r", pr: "1" })).toEqual({
      parent: { pr: 1, state: "MERGED", branch: "a", base: "main", head: HEAD },
      steps: [
        {
          pr: 2,
          branch: "b",
          move: ["pr", "edit", "2", "-R", "o/r", "--base", "main"],
          rebase: ["rebase", "--onto", "origin/main", HEAD, "b"],
          push: ["push", "--force-with-lease", "--force-if-includes", "origin", "b:refs/heads/b"],
        },
      ],
    });
    expect(calls.map((c) => c.args.slice(0, 2))).toEqual([["pr", "view"], ["pr", "list"]]);
  });

  it("gives no rebase before the merge, and an error for an answer with no parent", async () => {
    const parent = { number: 1, state: "OPEN", headRefName: "a", baseRefName: "main", headRefOid: HEAD };
    expect(await fake(parent, OPEN).call("gh.pr.restack", { pr: "1" })).toMatchObject({ steps: [{ pr: 2, rebase: null, push: null }] });
    await expect(fake({}).call("gh.pr.restack", { pr: "1" })).rejects.toThrow("gh pr restack: gh pr view gave no number");
  });
});

describe("gh.pr.hot-spots", () => {
  const pull = (number: number, ...paths: string[]) => ({ number, mergedAt: "2026-12-20T00:00:00Z", files: paths.map((path) => ({ path })) });

  it("counts the pull requests of each file, from 7 days before now", async () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-20T12:00:00Z"), toFake: ["Date"] });
    const { calls, call } = fake([pull(1, "a.ts", "b.ts"), pull(2, "a.ts")]);
    expect(await call("gh.pr.hot-spots", { repo: "o/r", base: "main", limit: 1 })).toEqual({ since: "2026-12-13", pulls: 2, rows: [{ file: "a.ts", prs: 2, over: true }, { file: "b.ts", prs: 1, over: false }], cut: [] });
    expect(calls[0]!.args).toEqual(["pr", "list", "--state", "merged", "--search", "merged:>=2026-12-13", "--limit", "500", "--json", "number,mergedAt,files", "--repo", "o/r", "--base", "main"]);
  });

  it("names a pull request with a cut list, and throws for a window that one read does not hold", async () => {
    const wide = pull(5, ...Array.from({ length: 100 }, (_, i) => `f${i}.ts`));
    expect(await fake([wide]).call("gh.pr.hot-spots", { since: "2026-12-01", top: 1 })).toMatchObject({ cut: [5], rows: [{ prs: 1 }] });
    await expect(fake(Array.from({ length: 500 }, (_, i) => pull(i + 1, "a.ts"))).call("gh.pr.hot-spots", { since: "2026-12-01" })).rejects.toThrow("500 pull requests or more");
    await expect(fake([]).call("gh.pr.hot-spots", { since: "last week" })).rejects.toThrow();
  });
});

describe("gh.run.skips", () => {
  const green = (databaseId: number, day: number) => ({ databaseId, conclusion: "success", createdAt: `2026-12-0${day}T00:00:00Z`, event: "schedule" });
  const jobs = (...list: Array<[string, string]>) => [{ jobs: list.map(([name, conclusion]) => ({ name, conclusion })) }];

  it("gives the green runs with a skipped job and their streak", async () => {
    const { calls, call } = fake([green(3, 3), green(2, 2), green(1, 1)], jobs(["gate", "success"], ["work", "skipped"]), jobs(["work", "skipped"], ["CI OK", "success"]), jobs(["work", "success"]));
    expect(await call("gh.run.skips", { repo: "o/r", workflow: "eval.yml", branch: "main", limit: 3 })).toEqual({
      runs: 3,
      skips: [
        { run: 3, createdAt: "2026-12-03T00:00:00Z", event: "schedule", skipped: ["work"], noneRan: false },
        { run: 2, createdAt: "2026-12-02T00:00:00Z", event: "schedule", skipped: ["work"], noneRan: true },
      ],
      streak: 2,
    });
    expect(calls[0]!.args).toEqual(["run", "list", "--workflow", "eval.yml", "--status", "success", "--json", "databaseId,conclusion,createdAt,event", "--limit", "3", "--repo", "o/r", "--branch", "main"]);
    expect(calls).toHaveLength(4);
  });
});

describe("gh.call.parse", () => {
  it("reads the words of a command, and runs no program", async () => {
    const { calls, call } = fake();
    expect(await call("gh.call.parse", { words: ["api", "repos/o/r/issues", "-f", "title=x"] })).toEqual({ endpoint: "repos/o/r/issues", method: "POST", fields: [{ flag: "-f", name: "title", value: "x", word: 4 }] });
    expect(await call("gh.call.parse", { words: ["api", "x", "--input", "-"] })).toMatchObject({ input: "-", method: "POST" });
    await expect(call("gh.call.parse", { words: ["pr", "list"] })).rejects.toThrow("must be api");
    expect(calls).toHaveLength(0);
  });
});

describe("the fields of many pull requests", () => {
  it("asks for the fields of the caller, and keeps the query of the states", () => {
    const pulls = [{ repo: "o/a", number: 7 }];
    const { query, keys } = pullFieldsQuery(pulls, "state title");
    expect(query).toBe('query { r0: repository(owner: "o", name: "a") { p0: pullRequest(number: 7) { state title } } }');
    expect(pullStatesOf({ data: { r0: { p0: { state: "OPEN", title: "t" } } } }, keys).get("o/a#7")).toBe("open");
    expect(pullFieldsQuery(pulls, "state")).toEqual(pullStatesQuery(pulls));
    expect(() => pullFieldsQuery([{ repo: "o/a", number: 0 }], "state")).toThrow(RangeError);
  });

  it("knows a ref that GitHub can have", () => {
    expect(isPullRef({ repo: "o/a", number: 1 })).toBe(true);
    for (const ref of [{ repo: "o", number: 1 }, { repo: "o/a/b", number: 1 }, { repo: "o /a", number: 1 }, { repo: "o/a", number: 0 }, { repo: "o/a", number: 2 ** 31 }, { repo: "o/a", number: 1.5 }]) expect(isPullRef(ref)).toBe(false);
  });
});

describe("the telemetry", () => {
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

  it("gives one client span for each call, with an error status for a failed call", async () => {
    const cases: Array<[string, unknown, unknown[]]> = [
      ["gh.pr.verdict", { pr: "7" }, [{ number: 7, headRefOid: HEAD, statusCheckRollup: [] }]],
      ["gh.pr.stacks", {}, [OPEN]],
      ["gh.pr.restack", { pr: "1" }, [{ number: 1, state: "OPEN", headRefName: "a", baseRefName: "main", headRefOid: HEAD }, OPEN]],
      ["gh.pr.hot-spots", {}, [[]]],
      ["gh.run.skips", { workflow: "ci.yml" }, [[]]],
    ];
    for (const [key, input, answers] of cases) {
      const method = pathToMethod(key.split("."));
      await new Client({ transport: new LocalTransport({ registry: fake(...answers).registry }) }).call(method, input);
      const failing = new Client({ transport: new LocalTransport({ registry: fake({ exitCode: 1, stderr: "no answer" }).registry }) });
      await expect(failing.call(method, input)).rejects.toThrow();
      const spans = (await capture.spans()).filter((span) => span.name === key && span.kind === SpanKind.CLIENT);
      expect(spans.map((span) => span.attributes["rpc.method"]), key).toEqual([key, key]);
      expect(spans.map((span) => span.status.code), key).toEqual([SpanStatusCode.UNSET, SpanStatusCode.ERROR]);
    }
  });

  it("writes one record and counts one point for each verdict, with the superseded checks and the merge state of GitHub", async () => {
    const before = (await capture.logRecords()).length;
    await fake({ number: 7, headRefOid: HEAD, statusCheckRollup: [run(1, "CANCELLED"), run(2, "SUCCESS")], mergeStateStatus: "BLOCKED" }).call("gh.pr.verdict", { pr: "7" });
    await fake({ number: 8, headRefOid: HEAD, statusCheckRollup: [{ __typename: "Other" }] }).call("gh.pr.verdict", { pr: "8" });
    const records = (await capture.logRecords()).slice(before).filter((record) => record.body?.toString().startsWith("the checks of a pull request are"));
    expect(records.map((record) => [record.severityText, record.attributes["gh.pr"], record.attributes["gh.verdict"], record.attributes["gh.checks.superseded"], record.attributes["gh.merge_state"]])).toEqual([
      ["INFO", 7, "passed", 1, "BLOCKED"],
      ["WARN", 8, expect.any(String), 0, undefined],
    ]);
    const points = (await capture.metricPoints()).filter((point) => point.name === VERDICT_METRIC);
    expect(points.find((point) => point.attributes["gh.verdict"] === "passed")?.value).toBe(1);
  });
});
