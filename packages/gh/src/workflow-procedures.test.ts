/**
 * `gh.workflow.group`, `gh.workflow.schedule`, `gh.workflow.faults` and `gh.run.head-minutes` with a fake shell: the reads that each one
 * sends, the answer, and the reads that give no sure answer.
 */

import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { fakeShell } from "@procedures/shell/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ghModule } from "./module.js";
import type { GhRunHeadMinutesOutput, GhWorkflowFaultsOutput, GhWorkflowGroupOutput, GhWorkflowScheduleOutput } from "./types.js";

beforeEach(() => vi.stubEnv("TZ", "UTC"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** One read of the fake GitHub: the endpoint and the fields of `gh api`. */
interface Read {
  readonly endpoint: string;
  readonly fields: Readonly<Record<string, string>>;
}

/** A fake GitHub: the shell answers each `gh api` with the JSON of `answer`, and it keeps the reads. */
function fakeGitHub(answer: (read: Read) => unknown) {
  const reads: Read[] = [];
  const shell = fakeShell(({ args }) => {
    const words = args ?? [];
    expect(words[0]).toBe("api");
    const fields = Object.fromEntries(words.flatMap((word, at) => (word === "-f" || word === "-F" ? [(words[at + 1] ?? "").split(/=(.*)/s).slice(0, 2)] : [])) as [string, string][]);
    const read = { endpoint: words[1] ?? "", fields };
    reads.push(read);
    // Each read of these procedures is a GET, or the POST of a GraphQL query.
    expect(words[words.indexOf("--method") + 1]).toBe(read.endpoint === "graphql" ? "POST" : "GET");
    return { stdout: JSON.stringify(answer(read)) };
  });
  const registry = createRegistry(shell.module, ghModule);
  const call = async <T>(name: string, input: unknown): Promise<T> => {
    const path = name.split(".");
    return outputValue(await invokePath<T>(path, input, { registry }), path);
  };
  return { reads, calls: shell.calls, call };
}

const SHA = "a".repeat(40);
const OTHER = "b".repeat(40);
const RUNS = "https://github.com/o/r/actions/runs";

describe("gh.workflow.group", () => {
  const groupFile = (concurrency: string): string => `name: Bench\non: workflow_dispatch\n${concurrency}jobs:\n  a:\n    runs-on: ubuntu-latest\n    concurrency: one\n    steps: []\n`;
  const run = (id: number, status: string, over: object = {}) => ({ id, html_url: `${RUNS}/${id}`, status, event: "workflow_dispatch", head_branch: "main", head_sha: SHA, ...over });

  /** A repository with one workflow file and its active runs. */
  function repository(concurrency: string, runs: readonly ReturnType<typeof run>[] = []) {
    return fakeGitHub(({ endpoint, fields }) => {
      if (endpoint === "repos/{owner}/{repo}") return { default_branch: "main" };
      if (endpoint.includes("/contents/")) return { content: Buffer.from(groupFile(concurrency)).toString("base64") };
      if (endpoint.includes("/commits/")) return { sha: SHA };
      return { workflow_runs: runs.filter((each) => each.status === fields["status"]) };
    });
  }

  it("names the runs that a dispatch cancels, and leaves out a run of a different group", async () => {
    const github = repository("concurrency:\n  group: bench-${{ github.sha }}\n  cancel-in-progress: true\n", [run(1, "in_progress"), run(2, "in_progress", { head_sha: OTHER })]);
    const answer = await github.call<GhWorkflowGroupOutput>("gh.workflow.group", { workflow: "bench.yml", repo: "o/r" });
    expect(answer).toMatchObject({ ref: "main", group: "bench-${{ github.sha }}", jobGroups: ["a"], verdict: "cancels", complete: true });
    expect(answer.cancels).toEqual([{ run: 1, url: `${RUNS}/1`, status: "in_progress", event: "workflow_dispatch", branch: "main", sha: SHA }]);
    expect(github.calls.every((each) => (each.env as Record<string, string> | undefined)?.["GH_REPO"] === "o/r")).toBe(true);
    expect(github.reads.map((read) => read.endpoint).filter((endpoint) => endpoint.includes("/commits/"))).toEqual(["repos/{owner}/{repo}/commits/main"]);
  });

  it("names the run to wait for when a dispatch with inputs waits, because a newer run can replace it", async () => {
    const github = repository("concurrency: bench\n", [run(1, "in_progress")]);
    const input = { workflow: "bench.yml", repo: "o/r", ref: "feature" };
    const answer = await github.call<GhWorkflowGroupOutput>("gh.workflow.group", { ...input, inputs: ["target=a"] });
    expect(answer).toMatchObject({ ref: "feature", verdict: "waits", behind: [{ run: 1 }], waitFirst: { run: 1 } });
    expect((await github.call<GhWorkflowGroupOutput>("gh.workflow.group", input)).waitFirst).toBeUndefined();
    // A given ref needs no read of the default branch, and a group with no commit needs no read of the commit.
    expect(github.reads.some((read) => read.endpoint === "repos/{owner}/{repo}" || read.endpoint.includes("/commits/"))).toBe(false);
    expect(github.reads[0]).toEqual({ endpoint: "repos/{owner}/{repo}/contents/.github/workflows/bench.yml", fields: { ref: "feature" } });
    // A run that waits already is the one that GitHub cancels.
    const pending = await repository("concurrency: bench\n", [run(1, "in_progress"), run(2, "pending")]).call<GhWorkflowGroupOutput>("gh.workflow.group", input);
    expect([pending.verdict, pending.cancels.map((each) => each.run), pending.behind.map((each) => each.run)]).toEqual(["cancels", [2], [1]]);
  });

  it("waits behind each run of a group with queue: max, and names no run to wait for first", async () => {
    const github = repository("concurrency:\n  group: release\n  queue: max\n", [run(1, "in_progress"), run(2, "pending")]);
    const answer = await github.call<GhWorkflowGroupOutput>("gh.workflow.group", { workflow: "release.yml", repo: "o/r", inputs: ["only=a"] });
    expect(answer).toMatchObject({ verdict: "waits", cancels: [], behind: [{ run: 2 }, { run: 1 }] });
    expect(answer.waitFirst).toBeUndefined();
  });

  it("gives free with no read of the runs for a workflow with no group", async () => {
    const github = repository("");
    expect(await github.call("gh.workflow.group", { workflow: "bench.yml" })).toMatchObject({ verdict: "free", jobGroups: ["a"], cancels: [], behind: [], unsure: [] });
    expect(github.reads).toHaveLength(2);
  });

  it("gives unknown with the runs that it cannot place for a group of an input, and tells when a page is full", async () => {
    const many = Array.from({ length: 100 }, (_, at) => run(at + 1, "queued"));
    const answer = await repository("concurrency: bench-${{ inputs.target }}\n", many).call<GhWorkflowGroupOutput>("gh.workflow.group", { workflow: "bench.yml" });
    expect([answer.verdict, answer.unsure.length, answer.complete]).toEqual(["unknown", 100, false]);
  });

  it("refuses a workflow that is a path, and a ref that is an option", async () => {
    const github = repository("");
    for (const input of [{ workflow: "../secrets.yml" }, { workflow: "a/b.yml" }, { workflow: "bench.yml", ref: "-x" }]) await expect(github.call("gh.workflow.group", input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(github.reads).toEqual([]);
  });
});

describe("gh.workflow.schedule", () => {
  const NOW = Date.parse("2026-12-20T12:00:00Z");
  const FILE = 'name: Nightly\non:\n  schedule:\n    - cron: "0 3 * * *"\njobs: {}\n';
  const iso = (text: string): string => new Date(text).toISOString();
  const scheduled = (day: string, over: object = {}) => ({ id: Number(day), status: "completed", conclusion: "success", created_at: iso(`2026-12-${day}T03:20:00Z`), html_url: `${RUNS}/${day}`, event: "schedule", ...over });

  /** A repository with one nightly workflow. Its cron line came with one commit. */
  function repository(options: { readonly text?: string | null; readonly changed?: string; readonly runs?: readonly ReturnType<typeof scheduled>[]; readonly greens?: readonly unknown[]; readonly errors?: unknown; readonly state?: string }) {
    const { text = FILE, changed = "2026-12-01T00:00:00Z", runs = [], greens = [] } = options;
    return fakeGitHub(({ endpoint, fields }) => {
      if (endpoint === "graphql") {
        if (options.errors !== undefined) return { data: { k0: null }, errors: options.errors };
        const target = { within: { nodes: [], pageInfo: { hasNextPage: false } }, before: { nodes: text === null ? [] : [{ oid: SHA, committedDate: changed, file: { object: { text } } }] } };
        return { data: { rateLimit: { cost: 1, remaining: 4999 }, k0: { defaultBranchRef: { name: "main", target } } } };
      }
      if (endpoint === "repos/{owner}/{repo}") return { full_name: "o/r", default_branch: "main" };
      if (!endpoint.endsWith("/runs")) return { name: "Nightly", path: ".github/workflows/nightly.yml", state: options.state ?? "active", html_url: "https://github.com/o/r/actions/workflows/nightly.yml" };
      return { workflow_runs: fields["event"] === "schedule" ? runs : greens };
    });
  }
  const read = (github: ReturnType<typeof repository>, input: object = {}) => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    return github.call<GhWorkflowScheduleOutput>("gh.workflow.schedule", { workflow: "nightly.yml", repo: "o/r", ...input });
  };

  it("counts each period of the window with a scheduled run, and has no problem", async () => {
    const github = repository({ runs: ["20", "19", "18"].map((day) => scheduled(day)) });
    expect(await read(github, { days: 3 })).toEqual({
      name: "Nightly", path: ".github/workflows/nightly.yml", url: "https://github.com/o/r/actions/workflows/nightly.yml", state: "active",
      crons: ["0 3 * * *"], since: "2026-12-01T00:00:00.000Z", periodMs: 86_400_000, next: "2026-12-21T03:00:00.000Z",
      record: { slots: 3, scheduled: 3, dropped: 0, filled: 0, unserved: 0, rate: 0 },
    });
    expect(github.reads.find((each) => each.fields["event"] === "schedule")?.fields).toMatchObject({ created: ">=2026-12-17T12:00:00.000Z", per_page: "100" });
  });

  it("counts a dropped period, and tells when a green run of a different event filled it", async () => {
    const hand = { ...scheduled("19", { event: "workflow_dispatch" }), id: 190 };
    const answer = await read(repository({ runs: [scheduled("20"), scheduled("18")], greens: [hand] }), { days: 3 });
    expect(answer.record).toMatchObject({ slots: 3, scheduled: 2, dropped: 1, filled: 1, unserved: 0, newestDrop: "2026-12-19T03:00:00.000Z" });
    const unserved = await read(repository({ runs: [scheduled("20"), scheduled("18")] }), { days: 3 });
    expect(unserved.record).toMatchObject({ dropped: 1, filled: 0, unserved: 1 });
  });

  it("does not count a period from before the last change of the cron lines", async () => {
    const answer = await read(repository({ changed: "2026-12-19T12:00:00Z", runs: [scheduled("20")] }));
    expect(answer.record).toMatchObject({ slots: 1, scheduled: 1, dropped: 0 });
  });

  it("gives the problem of a red run", async () => {
    const answer = await read(repository({ runs: [scheduled("20", { conclusion: "failure" }), scheduled("19")] }), { days: 2 });
    expect(answer.problem).toMatchObject({ kind: "red", url: `${RUNS}/20` });
  });

  it("gives the state as the problem of a workflow that GitHub turned off after a red run, and no next time", async () => {
    const answer = await read(repository({ state: "disabled_inactivity", runs: [scheduled("20", { conclusion: "failure" })] }), { days: 2 });
    expect(answer).toMatchObject({ state: "disabled_inactivity", problem: { kind: "schedule-off" } });
    expect(answer.next).toBeUndefined();
  });

  it("gives no record for a workflow with no schedule, and fails when the history does not read", async () => {
    expect(await read(repository({ text: "name: Nightly\non: push\njobs: {}\n" }))).toEqual({ name: "Nightly", path: ".github/workflows/nightly.yml", url: "https://github.com/o/r/actions/workflows/nightly.yml", state: "active", crons: [] });
    await expect(read(repository({ errors: [{ path: ["k0"], type: "FORBIDDEN" }] }))).rejects.toThrow("the history of .github/workflows/nightly.yml does not read: graphql FORBIDDEN");
  });

  it("stops a window with too many runs, and does not give a cut count", async () => {
    const page = Array.from({ length: 100 }, () => scheduled("20"));
    const github = repository({ runs: page });
    await expect(read(github)).rejects.toThrow("more than 1000 scheduled runs");
    expect(github.reads.filter((each) => each.fields["event"] === "schedule").map((each) => each.fields["page"])).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
  });
});

describe("gh.workflow.faults", () => {
  const FILTERED = "on:\n  pull_request:\n    paths:\n      - src/a.ts\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps: []\n";

  it("starts with the rule of the lock file, and names the rule of each fault", async () => {
    const github = fakeGitHub(() => ({}));
    const faults = async (input: object) => (await github.call<GhWorkflowFaultsOutput>("gh.workflow.faults", { text: FILTERED, ...input })).faults;
    expect((await faults({})).map((fault) => fault.rule)).toEqual(["lock"]);
    expect(await faults({ lock: "src/a.ts" })).toEqual([]);
    expect(await faults({ rules: ["path"], paths: ["src/a.ts"] })).toEqual([]);
    expect(await faults({ rules: ["path"], paths: ["src/a.ts", "src/b.ts"] })).toEqual([{ rule: "path", text: "the path filter does not have src/b.ts" }]);
    // A rule that the input names two times gives its faults one time.
    expect(await faults({ rules: ["lock", "lock"] })).toHaveLength(1);
    expect(new Set((await faults({ rules: ["paid"] })).map((fault) => fault.rule))).toEqual(new Set(["paid"]));
    expect(github.reads).toEqual([]);
  });
});

describe("gh.run.head-minutes", () => {
  const window = { repo: "o/r", workflow: "CI", from: "2026-12-01T00:00:00Z", to: "2026-12-08T00:00:00Z" };
  const suite = (id: string) => ({ totalCount: 1, nodes: [{ id, createdAt: "2026-12-02T00:00:00Z", conclusion: "SUCCESS", workflowRun: { event: "pull_request", workflow: { name: "CI" } } }] });

  it("counts the minutes of a replaced head and of the last head", async () => {
    const jobs = (id: string) => ({ totalCount: 1, nodes: [{ id: `${id}-1`, name: "a", conclusion: "SUCCESS", startedAt: "2026-12-02T00:00:00Z", completedAt: "2026-12-02T00:02:30Z" }] });
    const github = fakeGitHub(({ fields }) => {
      const query = fields["query"] ?? "";
      if (query.includes("CheckSuite {")) return { data: { nodes: ["s1", "s2"].map((id) => ({ id, first: jobs(id), last: jobs(id) })) } };
      const commits = [SHA, OTHER].map((oid, at) => ({ commit: { oid, checkSuites: suite(`s${at + 1}`) } }));
      return { data: { search: { issueCount: 1, pageInfo: { hasNextPage: false }, nodes: [{ number: 7, isDraft: false, closedAt: null, headRefOid: OTHER, commits: { totalCount: 2, nodes: commits }, timelineItems: { filteredCount: 0, nodes: [] } }] } } };
    });
    const answer = await github.call<GhRunHeadMinutesOutput>("gh.run.head-minutes", window);
    const one = { runs: 1, minutes: 3, weekMinutes: 3 };
    const none = { runs: 0, minutes: 0, weekMinutes: 0 };
    expect(answer).toEqual({ fates: { cancelled: none, replaced: one, last: one, failed: none }, neverDraft: one, pulls: 1, drafted: 0, lostHeads: 0 });
    expect(github.reads.map((read) => read.endpoint)).toEqual(["graphql", "graphql"]);
  });

  it("refuses a window with no length before the first read, and an answer with no data", async () => {
    const github = fakeGitHub(() => ({ data: null }));
    await expect(github.call("gh.run.head-minutes", { ...window, to: window.from })).rejects.toThrow("`to` must be a time after `from`");
    expect(github.reads).toEqual([]);
    await expect(github.call("gh.run.head-minutes", window)).rejects.toThrow("no data for the GraphQL query");
    await expect(fakeGitHub(() => []).call("gh.run.head-minutes", window)).rejects.toThrow("no GraphQL answer");
  });
});
