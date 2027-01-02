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
  function repository(concurrency: string, runs: readonly ReturnType<typeof run>[] = [], folder: readonly { readonly name: string; readonly text: string }[] = []) {
    return fakeGitHub(({ endpoint, fields }) => {
      if (endpoint === "repos/{owner}/{repo}") return { full_name: "o/r", default_branch: "main" };
      if (endpoint === "graphql") {
        expect(fields).toMatchObject({ owner: "o", name: "r", folder: expect.stringMatching(/^(main|feature):\.github\/workflows$/) });
        return { data: { repository: { object: { entries: folder.map(({ name, text }) => ({ name, object: { text } })) } } } };
      }
      if (endpoint.includes("/contents/")) return { content: Buffer.from(groupFile(concurrency)).toString("base64") };
      if (endpoint.includes("/commits/")) return { sha: SHA };
      const found = runs.filter((each) => each.status === fields["status"]);
      const page = Number(fields["page"] ?? 1);
      return { total_count: found.length, workflow_runs: found.slice((page - 1) * 100, page * 100) };
    });
  }

  it("names each other file with the same group, and is then not complete", async () => {
    const other = (group: string) => `on: push\nconcurrency: ${group}\njobs: {}\n`;
    const folder = [
      { name: "bench.yml", text: groupFile("concurrency: shared\n") },
      { name: "release.yml", text: other("shared") },
      { name: "job.yaml", text: "on: push\njobs:\n  b:\n    runs-on: x\n    concurrency: shared\n    steps: []\n" },
      { name: "ci.yml", text: other("different") },
      { name: "README.md", text: "concurrency: shared" },
    ];
    const answer = await repository("concurrency: shared\n", [], folder).call<GhWorkflowGroupOutput>("gh.workflow.group", { workflow: "bench.yml", repo: "o/r" });
    expect(answer).toMatchObject({ verdict: "free", sharedWith: ["release.yml", "job.yaml"], complete: false });
    const own = repository("concurrency: ${{ github.workflow }}\n", [], folder);
    expect(await own.call("gh.workflow.group", { workflow: "bench.yml", repo: "o/r" })).toMatchObject({ sharedWith: [], complete: true });
    expect(own.reads.some((read) => read.endpoint === "graphql")).toBe(false);
  });

  it("reads each page of the active runs, and 500 runs of one status are the whole list", async () => {
    const many = (count: number) => Array.from({ length: count }, (_, at) => run(at + 1, "queued"));
    const github = repository("concurrency: bench-${{ inputs.target }}\n", many(500));
    const answer = await github.call<GhWorkflowGroupOutput>("gh.workflow.group", { workflow: "bench.yml", repo: "o/r" });
    expect([answer.unsure.length, answer.complete]).toEqual([500, true]);
    const more = await repository("concurrency: bench-${{ inputs.target }}\n", many(501)).call<GhWorkflowGroupOutput>("gh.workflow.group", { workflow: "bench.yml", repo: "o/r" });
    expect([more.unsure.length, more.complete]).toEqual([500, false]);
  });

  it("names the runs that a dispatch cancels, and leaves out a run of a different group", async () => {
    const github = repository("concurrency:\n  group: bench-${{ github.sha }}\n  cancel-in-progress: true\n", [run(1, "in_progress"), run(2, "in_progress", { head_sha: OTHER })]);
    const answer = await github.call<GhWorkflowGroupOutput>("gh.workflow.group", { workflow: "bench.yml", repo: "o/r" });
    expect(answer).toMatchObject({ ref: "main", group: "bench-${{ github.sha }}", jobGroups: ["a"], verdict: "cancels", complete: true });
    expect(answer.cancels).toEqual([{ run: 1, url: `${RUNS}/1`, status: "in_progress", event: "workflow_dispatch", branch: "main", sha: SHA }]);
    // The GraphQL query has the owner and the name as variables.
    expect(github.calls.filter((each) => each.args?.[1] !== "graphql").every((each) => (each.env as Record<string, string> | undefined)?.["GH_REPO"] === "o/r")).toBe(true);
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

  it("gives free with no read of the runs for a workflow with no group", async () => {
    const github = repository("");
    expect(await github.call("gh.workflow.group", { workflow: "bench.yml" })).toMatchObject({ verdict: "free", jobGroups: ["a"], cancels: [], behind: [], unsure: [] });
    expect(github.reads).toHaveLength(2);
  });

  it("gives unknown with the runs that it cannot place for a group of an input, and has the whole list of one full page", async () => {
    const many = Array.from({ length: 100 }, (_, at) => run(at + 1, "queued"));
    const answer = await repository("concurrency: bench-${{ inputs.target }}\n", many).call<GhWorkflowGroupOutput>("gh.workflow.group", { workflow: "bench.yml" });
    expect([answer.verdict, answer.unsure.length, answer.complete]).toEqual(["unknown", 100, true]);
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

  /** One commit of the workflow file. */
  interface Change {
    readonly at: string;
    readonly text: string | null;
  }
  interface Repository {
    readonly text?: string | null;
    readonly changed?: string;
    /** The commits of the file, the newest first, in place of `text` and `changed` */
    readonly changes?: readonly Change[];
    readonly state?: string;
    readonly runs?: readonly ReturnType<typeof scheduled>[];
    /** The green runs. A run with no `branch` is a run of main */
    readonly greens?: readonly (ReturnType<typeof scheduled> & { readonly branch?: string })[];
    readonly errors?: unknown;
  }

  /** A repository with one nightly workflow. It answers as GitHub does: by the event, the branch, the status, the first time and the page. */
  function repository(options: Repository) {
    const { text = FILE, changed = "2026-12-01T00:00:00Z", state = "active", runs = [], greens = [] } = options;
    const changes = options.changes ?? (text === null ? [] : [{ at: changed, text }]);
    return fakeGitHub(({ endpoint, fields }) => {
      if (endpoint === "graphql") {
        if (options.errors !== undefined) return { data: { k0: null }, errors: options.errors };
        const query = fields["query"] ?? "";
        const [, from = ""] = /since: "([^"]+)"/.exec(query) ?? [];
        const [, most = "0"] = /before: history\([^)]*first: (\d+)\)/.exec(query) ?? [];
        const nodes = changes.map((change, at) => ({ oid: String(at).padStart(40, "0"), committedDate: change.at, file: { object: { text: change.text } } }));
        const isBefore = (node: { readonly committedDate: string }): boolean => Date.parse(node.committedDate) < Date.parse(from);
        const target = { within: { nodes: nodes.filter((node) => !isBefore(node)), pageInfo: { hasNextPage: false } }, before: { nodes: nodes.filter(isBefore).slice(0, Number(most)) } };
        return { data: { rateLimit: { cost: 1, remaining: 4999 }, k0: { defaultBranchRef: { name: "main", target } } } };
      }
      if (endpoint === "repos/{owner}/{repo}") return { full_name: "o/r", default_branch: "main" };
      if (!endpoint.endsWith("/runs")) return { name: "Nightly", path: ".github/workflows/nightly.yml", state, html_url: "https://github.com/o/r/actions/workflows/nightly.yml" };
      const isGreenRead = fields["event"] !== "schedule";
      if (isGreenRead) expect(fields["status"]).toBe("success");
      const list = isGreenRead ? greens.filter((run) => fields["branch"] === undefined || (run.branch ?? "main") === fields["branch"]) : runs;
      const first = Date.parse((fields["created"] ?? ">=1970-01-01T00:00:00Z").slice(2));
      const found = list.filter((run) => Date.parse(run.created_at) >= first);
      const [size, page] = [Number(fields["per_page"] ?? 30), Number(fields["page"] ?? 1)];
      return { total_count: found.length, workflow_runs: found.slice((page - 1) * size, page * size) };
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

  it("gives no record for a workflow with no schedule, and fails when the history does not read", async () => {
    expect(await read(repository({ text: "name: Nightly\non: push\njobs: {}\n" }))).toEqual({ name: "Nightly", path: ".github/workflows/nightly.yml", url: "https://github.com/o/r/actions/workflows/nightly.yml", state: "active", crons: [] });
    await expect(read(repository({ errors: [{ path: ["k0"], type: "FORBIDDEN" }] }))).rejects.toThrow("the history of .github/workflows/nightly.yml does not read: graphql FORBIDDEN");
  });

  it("stops a window with too many runs, and does not give a cut count", async () => {
    const runs = (count: number) => Array.from({ length: count }, (_, at) => ({ ...scheduled("20"), id: at + 1 }));
    const github = repository({ runs: runs(1001) });
    await expect(read(github)).rejects.toThrow("more than 1000 scheduled runs");
    expect(github.reads.filter((each) => each.fields["event"] === "schedule").map((each) => each.fields["page"])).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    // GitHub gives the count of the list, so 1000 runs are the whole list.
    expect((await read(repository({ runs: runs(1000) }))).record).toMatchObject({ scheduled: 1 });
  });

  const green = (day: string, id: number, over: object = {}) => ({ ...scheduled(day, { event: "push", ...over }), id });

  it("dates the cron lines by the commit that made them, and not by a later commit that kept them", async () => {
    const changes = [{ at: "2026-12-10T00:00:00Z", text: FILE.replace("Nightly", "Night") }, { at: "2026-12-05T00:00:00Z", text: FILE }, { at: "2026-10-01T00:00:00Z", text: FILE }];
    expect(await read(repository({ changes }))).toMatchObject({ since: "2026-10-01T00:00:00.000Z" });
  });

  it("reads the newest version of the file as the one in force", async () => {
    const changes = [{ at: "2026-12-18T00:00:00Z", text: FILE.replace("0 3", "0 5") }, { at: "2026-12-15T00:00:00Z", text: FILE }];
    expect(await read(repository({ changes }))).toMatchObject({ crons: ["0 5 * * *"], since: "2026-12-18T00:00:00.000Z" });
  });

  it("does not count a period in the first hour after a change of the cron lines", async () => {
    const answer = await read(repository({ changed: "2026-12-19T02:30:00Z", runs: [scheduled("20")] }));
    expect(answer.record).toMatchObject({ slots: 1, scheduled: 1, dropped: 0 });
  });

  it("gives the same red streak for a short window as for a long one", async () => {
    const runs = ["20", "19", "18"].map((day) => scheduled(day, { conclusion: "failure" }));
    for (const days of [1, 7]) expect((await read(repository({ runs }), { days })).problem, `${String(days)} days`).toMatchObject({ kind: "red-streak" });
  });

  it("names a schedule with no run in the window, and a workflow that is off", async () => {
    const old = [scheduled("10")];
    const missing = await read(repository({ runs: old }), { days: 2 });
    expect(missing).toMatchObject({ record: { scheduled: 0, dropped: 2 }, problem: { kind: "missing" } });
    expect(missing.problem?.text).toContain("its last scheduled run was 10 days ago");
    expect((await read(repository({ runs: old, state: "disabled_inactivity" }), { days: 2 })).problem).toMatchObject({ kind: "schedule-off" });
  });

  it("names a cron line whose date does not exist", async () => {
    const answer = await read(repository({ text: FILE.replace("0 3 * * *", "0 3 31 2 *") }));
    expect(answer).toMatchObject({ crons: ["0 3 31 2 *"], problem: { kind: "never" } });
    expect(answer).not.toHaveProperty("periodMs");
  });

  it("reads each page of the green runs, and only the green runs of the default branch", async () => {
    const runs = [scheduled("20"), scheduled("18")];
    const today = Array.from({ length: 130 }, (_, at) => green("20", 1000 + at));
    const answer = await read(repository({ runs, greens: [...today, green("19", 7)] }), { days: 3 });
    expect(answer.record).toMatchObject({ dropped: 1, filled: 1 });
    expect(answer).not.toHaveProperty("greensCut");
    const topic = await read(repository({ runs, greens: [green("19", 7, { branch: "topic" })] }), { days: 3 });
    expect(topic.record).toMatchObject({ dropped: 1, filled: 0 });
  });

  it("tells when the window has more green runs than it reads", async () => {
    const today = Array.from({ length: 1001 }, (_, at) => green("20", 1000 + at));
    expect(await read(repository({ runs: [scheduled("20")], greens: today }), { days: 3 })).toMatchObject({ greensCut: true });
  });

  it("takes the newest green run from before the window for the problem", async () => {
    const answer = await read(repository({ runs: [scheduled("10")], greens: [green("15", 3)] }), { days: 2 });
    expect(answer.problem?.text).toContain("its last green run (push) was 5 days ago");
  });

  it("gives the times of a schedule in its time zone", async () => {
    const text = 'name: Nightly\non:\n  schedule:\n    - cron: "0 3 * * *"\n      timezone: America/New_York\njobs: {}\n';
    expect(await read(repository({ text }))).toMatchObject({ crons: ["CRON_TZ=America/New_York 0 3 * * *"], next: "2026-12-21T08:00:00.000Z" });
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

describe("the conditions of the rule paid", () => {
  it("reads a condition by its value and not by its text", async () => {
    const file = (condition: string) => `on:\n  pull_request:\n    types: [opened, synchronize, ready_for_review]\nconcurrency:\n  group: ci-\${{ github.ref }}\n  cancel-in-progress: true\njobs:\n  a:\n    if: ${condition}\n    runs-on: ubuntu-latest\n    steps: []\n`;
    const faults = async (condition: string) => (await fakeGitHub(() => ({})).call<GhWorkflowFaultsOutput>("gh.workflow.faults", { text: file(condition), rules: ["paid"] })).faults.length;
    expect(await faults("github.event.pull_request.draft == false")).toBe(0);
    expect(await faults("(github.event.pull_request.draft == false || github.event_name == 'push') && true")).toBe(0);
    expect(await faults("github.event.pull_request.draft == false || github.event_name == 'pull_request'")).toBe(1);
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
      return { data: { search: { pageInfo: { hasNextPage: false }, nodes: [{ number: 7, isDraft: false, closedAt: null, headRefOid: OTHER, commits: { totalCount: 2, nodes: commits }, timelineItems: { filteredCount: 0, nodes: [] } }] } } };
    });
    const answer = await github.call<GhRunHeadMinutesOutput>("gh.run.head-minutes", window);
    const one = { runs: 1, minutes: 3, weekMinutes: 3 };
    const none = { runs: 0, minutes: 0, weekMinutes: 0 };
    expect(answer).toEqual({ fates: { cancelled: none, replaced: one, last: one, failed: none, open: none, skipped: none, other: none }, neverDraft: one, pulls: 1, drafted: 0, lostHeads: 0 });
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
