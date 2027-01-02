// The change of a run: the reads with fakes, the reads on a real git checkout, the live body, and the telemetry of each decision.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeClock, realClock, type Clock } from "@mark1russell7/algebra/clock";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { execProgramSync } from "@procedures/shell/command";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { ghModule } from "./module.js";
import { changeOfRun, githubGet, liveBodyOf, noChangeReason, readEvent, runChangeReads, RUN_CHANGE_TELEMETRY, type LiveBodyReads, type RunChangeReads } from "./run-change.js";
import type { GhRunChangeOutput } from "./types.js";

// ---------- the reader ----------

const reads = (env: Readonly<Record<string, string>>, files: Readonly<Record<string, string>> = {}): RunChangeReads => ({
  env,
  readFile: (path) => files[path] ?? assert.fail(`no file ${path}`),
  git: (args) => {
    assert.deepEqual(args, ["merge-base", "b".repeat(40), "HEAD"]);
    return `${"a".repeat(40)}\n`;
  },
});

test("a run of the event pull_request reads its merge commit and its event file", () => {
  const event = { "/e.json": JSON.stringify({ pull_request: { number: 5, body: "text" } }) };
  assert.deepEqual(changeOfRun(reads({ GITHUB_EVENT_NAME: "pull_request", GITHUB_EVENT_PATH: "/e.json", CONVENTIONS_BASE: "", CONVENTIONS_PULL_REQUEST: "" }, event)), { number: 5, body: "text", from: "HEAD^1", dispatched: false });
  assert.throws(() => changeOfRun(reads({ GITHUB_EVENT_NAME: "pull_request" })), /the pull request of the run/);
  assert.throws(() => changeOfRun(reads({ GITHUB_EVENT_NAME: "pull_request", GITHUB_EVENT_PATH: "/e.json" }, { "/e.json": "{}" })), /the pull request of the run/);
});

test("a dispatched run reads the change from the merge base to its head", () => {
  const env = { GITHUB_EVENT_NAME: "workflow_dispatch", CONVENTIONS_BASE: "b".repeat(40), CONVENTIONS_PULL_REQUEST: "/p.json" };
  assert.deepEqual(changeOfRun(reads(env, { "/p.json": '{"number":7,"title":"t","body":"b","commits":2}' })), { number: 7, body: "b", from: "a".repeat(40), dispatched: true });
  for (const bad of ["", "[]", '{"title":"t"}']) assert.throws(() => changeOfRun(reads(env, { "/p.json": bad })), /the pull request of the run/, bad);
  assert.equal(changeOfRun(reads({})), null, "a run on a computer");
  assert.equal(changeOfRun(reads({ GITHUB_EVENT_NAME: "schedule", GITHUB_EVENT_PATH: "/e.json" }, { "/e.json": '{"schedule":"57 6 * * *"}' })), null);
});

test("the caller can give other names of the two variables, and the errors name them", () => {
  const variables = { pullRequest: "STEP_PULL", base: "STEP_BASE" };
  const env = { GITHUB_EVENT_NAME: "workflow_dispatch", STEP_BASE: "b".repeat(40), STEP_PULL: "/p.json" };
  assert.deepEqual(changeOfRun({ ...reads(env, { "/p.json": '{"number":7,"body":"b"}' }), variables }), { number: 7, body: "b", from: "a".repeat(40), dispatched: true });
  assert.equal(changeOfRun(reads(env)), null, "the default names have no value");
  assert.throws(() => changeOfRun({ ...reads({ ...env, STEP_PULL: "" }), variables }), /STEP_PULL/);
  assert.throws(() => changeOfRun({ ...reads({ ...env, STEP_BASE: "" }, { "/p.json": '{"number":7}' }), variables }), /STEP_BASE/);
});

test("a run with no change tells the reason, also for the two events that are for a pull request", () => {
  for (const [event, reason] of [["pull_request_target", "base-checkout"], ["merge_group", "merge-queue"], ["schedule", "other-event"], [undefined, "no-run"]] as const) {
    const env = event === undefined ? {} : { GITHUB_EVENT_NAME: event, GITHUB_EVENT_PATH: "/e.json" };
    assert.equal(changeOfRun(reads(env, { "/e.json": '{"pull_request":{"number":5}}' })), null);
    assert.equal(noChangeReason(env), reason);
  }
});

test("the event file gives the number and the body of a pull request, and null for another event", () => {
  assert.deepEqual(readEvent(JSON.stringify({ pull_request: { number: 217, body: "text of the body" } })), { number: 217, body: "text of the body" });
  assert.deepEqual(readEvent(JSON.stringify({ pull_request: { number: 5, body: null } })), { number: 5, body: "" });
  assert.equal(readEvent(JSON.stringify({ schedule: "57 6 * * *" })), null);
});

// ---------- the live body ----------

const live = (env: Readonly<Record<string, string>>, answer: unknown, asked: string[] = []): LiveBodyReads => ({
  env,
  get: async (path) => {
    asked.push(path);
    if (answer instanceof Error) throw answer;
    return answer;
  },
});

test("the live body replaces the body of the event, and the read asks for the pull request of the repository", async () => {
  const asked: string[] = [];
  const read = await liveBodyOf({ number: 7, body: "old" }, live({ GH_TOKEN: "t", GITHUB_REPOSITORY: "o/r" }, { number: 7, body: "new text" }, asked));
  assert.deepEqual(read, { body: "new text", source: "live", note: "" });
  assert.deepEqual(asked, ["repos/o/r/pulls/7"]);
  assert.equal((await liveBodyOf({ number: 7, body: "old" }, live({ GITHUB_TOKEN: "t", GITHUB_REPOSITORY: "o/r" }, { number: 7, body: null }))).body, "", "a null body is empty");
});

test("with no token or no repository the body of the event stays and the note tells why, with no call", async () => {
  const asked: string[] = [];
  for (const [env, why] of [[{ GITHUB_REPOSITORY: "o/r" }, /GH_TOKEN/], [{ GH_TOKEN: "t" }, /GITHUB_REPOSITORY/]] as const) {
    const read = await liveBodyOf({ number: 7, body: "old" }, live(env, { number: 7, body: "new" }, asked));
    assert.equal(read.body, "old");
    assert.equal(read.source, "event");
    assert.match(read.note, why);
  }
  assert.deepEqual(asked, []);
});

test("with a token, a failed read or a wrong pull request fails closed", async () => {
  const env = { GH_TOKEN: "t", GITHUB_REPOSITORY: "o/r" };
  await assert.rejects(liveBodyOf({ number: 7, body: "old" }, live(env, new Error("HTTP 502"))), /the pull request of the run cannot be read: the live body: HTTP 502/);
  for (const answer of [{ number: 8, body: "x" }, [], { body: "x" }]) await assert.rejects(liveBodyOf({ number: 7, body: "old" }, live(env, answer)), /the pull request of the run cannot be read: the live body/);
});

// ---------- a real checkout: a dispatched run on the head of a branch, and main moved after the start of the branch ----------

let root = "";
let repo = "";
let start = "";
let tip = "";

const git = (...args: readonly string[]): string =>
  execProgramSync("git", ["-c", "core.autocrlf=false", "-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

const commit = (name: string): string => {
  writeFileSync(join(repo, name), name);
  git("add", "-A");
  git("commit", "-q", "-m", name);
  return git("rev-parse", "HEAD");
};

const json = (name: string, value: unknown): string => {
  const path = join(root, name);
  writeFileSync(path, JSON.stringify(value));
  return path;
};

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "run-change-"));
  repo = join(root, "repo");
  mkdirSync(repo);
  git("init", "-q", "-b", "main");
  start = commit("start");
  git("switch", "-q", "-c", "pr");
  commit("change");
  git("switch", "-q", "main");
  tip = commit("later");
  git("switch", "-q", "pr");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));
afterEach(() => vi.unstubAllEnvs());

const call = async (input: Record<string, unknown>): Promise<GhRunChangeOutput> => outputValue(await invokePath<GhRunChangeOutput>(["gh", "run", "change"], input, { registry: createRegistry(ghModule) }));

/** This function sets the environment of a dispatched step for the pull request 7. */
const dispatchedStep = (over: Record<string, string> = {}): void => {
  const env = { GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_EVENT_PATH: "", CONVENTIONS_BASE: tip, CONVENTIONS_PULL_REQUEST: json("pull.json", { number: 7, body: "old" }), GH_TOKEN: "", GITHUB_TOKEN: "", GITHUB_REPOSITORY: "o/r", ...over };
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
};

test("gh.run.change starts the change at the merge base, so a later commit of main is not in it", async () => {
  dispatchedStep();
  expect(await call({ cwd: repo })).toEqual({ change: { number: 7, body: "old", from: start, dispatched: true }, source: "event" });
  expect(await call({ cwd: repo, live: true })).toMatchObject({ source: "event", note: expect.stringContaining("GH_TOKEN") });
});

test("gh.run.change fails closed for a file or a base that does not read, and has no change for a schedule", async () => {
  for (const broken of [{ CONVENTIONS_PULL_REQUEST: join(root, "none.json") }, { CONVENTIONS_BASE: "" }, { CONVENTIONS_BASE: "0".repeat(40) }, { CONVENTIONS_PULL_REQUEST: "" }]) {
    dispatchedStep(broken);
    await expect(call({ cwd: repo }), JSON.stringify(broken)).rejects.toThrow("the pull request of the run cannot be read");
  }
  dispatchedStep({ GITHUB_EVENT_NAME: "schedule", CONVENTIONS_BASE: "", CONVENTIONS_PULL_REQUEST: "" });
  expect(await call({ cwd: repo })).toEqual({ reason: "other-event" });
  dispatchedStep({ CONVENTIONS_BASE: "", CONVENTIONS_PULL_REQUEST: "", STEP_BASE: tip, STEP_PULL: json("step.json", { number: 9, body: "other" }) });
  expect(await call({ cwd: repo, variables: { pullRequest: "STEP_PULL", base: "STEP_BASE" } })).toMatchObject({ change: { number: 9, from: start } });
});

test("the real reads give the environment, a file and git of a folder", () => {
  const real = runChangeReads(repo);
  expect(real.readFile(join(repo, "start"))).toBe("start");
  expect(real.git(["merge-base", tip, "HEAD"]).trim()).toBe(start);
  expect(real.env).toBe(process.env);
});

// ---------- the GET of the GitHub API on a local server ----------

/** This function gives a real clock whose waits of the retry take no time. The time limits keep their time. */
function runningClock(): Clock {
  return { now: () => performance.now(), after: (ms, run) => realClock.after(ms < 10_000 ? 0 : ms, run) };
}

test("the GET sends the token and gives the JSON, and a status that is not 2xx is an error", async () => {
  const seen: (string | undefined)[] = [];
  const server: Server = createServer((request, response) => {
    seen.push(request.url, request.headers.authorization);
    response.writeHead(request.url === "/repos/o/r/pulls/7" ? 200 : 502, { "content-type": "application/json" });
    response.end(JSON.stringify({ number: 7, body: "new" }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const env = { GITHUB_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, GITHUB_TOKEN: "t", GITHUB_REPOSITORY: "o/r" };
    expect(await liveBodyOf({ number: 7, body: "old" }, { env, get: githubGet(env) })).toEqual({ body: "new", source: "live", note: "" });
    expect(seen).toEqual(["/repos/o/r/pulls/7", "Bearer t"]);
    await expect(liveBodyOf({ number: 8, body: "old" }, { env, get: githubGet(env, { clock: runningClock(), random: () => 0 }) })).rejects.toThrow("HTTP 502");
    expect(seen.filter((url) => url === "/repos/o/r/pulls/8")).toHaveLength(3);
  } finally {
    server.close();
  }
});

test("the GET starts again after a 5xx status and a reset connection, and a 4xx status ends it", async () => {
  const ends: ((response: ServerResponse) => void)[] = [(response) => response.writeHead(502).end(), (response) => response.destroy()];
  let requests = 0;
  const server: Server = createServer((request, response) => {
    requests += 1;
    if (request.url === "/repos/o/r/pulls/9") response.writeHead(404).end("{}");
    else (ends.shift() ?? ((good) => good.end('{"number":7,"body":"new"}')))(response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const env = { GITHUB_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, GITHUB_TOKEN: "t", GITHUB_REPOSITORY: "o/r" };
    const get = githubGet(env, { clock: runningClock(), random: () => 0 });
    expect(await liveBodyOf({ number: 7, body: "old" }, { env, get })).toMatchObject({ body: "new", source: "live" });
    expect(requests).toBe(3);
    await expect(liveBodyOf({ number: 9, body: "old" }, { env, get })).rejects.toThrow("HTTP 404");
    expect(requests).toBe(4);
  } finally {
    server.close();
  }
});

// ---------- a wrong first lookup of the name of the API ----------

/** This function runs the GET against a local server. A false resolver gives `answers` in turn, and then the last one again. */
async function getWithAnswers(...answers: readonly string[]) {
  let requests = 0;
  const server: Server = createServer((_request, response) => {
    requests++;
    response.end('{"number":7}');
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const telemetry = captureTelemetry();
  const stop = telemetry.register();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  const clock = fakeClock(0);
  const at: number[] = [];
  try {
    const get = githubGet(
      { GITHUB_API_URL: `http://api.github.example:${(server.address() as AddressInfo).port}`, GITHUB_TOKEN: "zq-token" },
      {
        // The server has the address 127.0.0.1. This entry makes it the good address, and 127.0.0.2 stays the wrong one.
        allow: ["127.0.0.1"],
        clock,
        random: () => 0,
        resolve: async () => {
          at.push(clock.now());
          return [{ address: answers[Math.min(at.length, answers.length) - 1]!, family: 4 }];
        },
      },
    );
    let end: { body?: unknown; error?: unknown } | undefined;
    void get("repos/o/r/pulls/7").then((body) => (end = { body }), (error: unknown) => (end = { error }));
    while (!end && clock.now() < 60_000) {
      if (clock.pending > 0) await clock.advance(100);
      else await new Promise((resolve) => setTimeout(resolve, 1));
    }
    const spans = (await telemetry.spans()).filter((span) => span.name === "http.request");
    const counts = (await telemetry.metricPoints()).filter((point) => point.name === "http.host.lookups");
    return { ...end, at, requests, spans, counts: Object.fromEntries(counts.map((point) => [String(point.attributes["http.host.lookup.outcome"]), point.value])) };
  } finally {
    stop();
    context.disable();
    await telemetry.shutdown();
    server.close();
  }
}

test("a wrong first lookup of the API gets a second lookup, and the span of the GET tells it", async () => {
  const { body, at, requests, spans, counts } = await getWithAnswers("127.0.0.2", "127.0.0.1");
  expect({ body, at, requests }).toEqual({ body: { number: 7 }, at: [0, 1_000], requests: 1 });
  expect(spans.flatMap((span) => span.events).map((event) => [event.name, event.attributes?.["http.host.lookup.outcome"], event.attributes?.["http.host.lookup.number"]])).toEqual([["http.host.lookup", "again", 1], ["http.host.lookup", "recovered", 2]]);
  expect(counts).toEqual({ again: 1, recovered: 1 });
  expect(JSON.stringify(spans.map((span) => [span.attributes, span.events]))).not.toContain("zq-token");
});

test("a good first lookup of the API has a span with no lookup event", async () => {
  const { body, at, spans, counts } = await getWithAnswers("127.0.0.1");
  expect({ body, at, counts }).toEqual({ body: { number: 7 }, at: [0], counts: {} });
  expect(spans.length).toBeGreaterThan(0);
  expect(spans.flatMap((span) => span.events)).toEqual([]);
});

test("the GET refuses a name whose lookups all give an address of the own computer, before its time limit, and sends nothing", async () => {
  const { error, at, requests, counts } = await getWithAnswers("127.0.0.2");
  expect(error).toMatchObject({ code: "FORBIDDEN", message: expect.stringContaining("127.0.0.2 is a loopback address") });
  expect(at.length).toBeGreaterThan(2);
  expect(at.at(-1)).toBeLessThan(30_000);
  expect(requests).toBe(0);
  expect(counts).toEqual({ again: at.length - 1, refused: 1 });
});

// ---------- the telemetry ----------

test("each decision is one count and one log record, and a run on a computer has none", async () => {
  const telemetry = captureTelemetry();
  const stop = telemetry.register();
  try {
    changeOfRun(reads({}));
    changeOfRun(reads({ GITHUB_EVENT_NAME: "schedule" }));
    expect(() => changeOfRun(reads({ GITHUB_EVENT_NAME: "pull_request" }))).toThrow();
    await liveBodyOf({ number: 7, body: "old" }, live({ GH_TOKEN: "t", GITHUB_REPOSITORY: "o/r" }, { number: 7, body: "new" }));
    const records = (await telemetry.logRecords()).filter((record) => record.attributes[RUN_CHANGE_TELEMETRY.outcome] !== undefined);
    expect(records.map((record) => [record.attributes[RUN_CHANGE_TELEMETRY.read], record.attributes[RUN_CHANGE_TELEMETRY.outcome], record.severityText])).toEqual([["change", "none", "INFO"], ["change", "read_failed", "ERROR"], ["body", "live", "INFO"]]);
    expect(records[2]?.attributes[RUN_CHANGE_TELEMETRY.pull]).toBe(7);
    const counts = (await telemetry.metricPoints()).filter((point) => point.name === RUN_CHANGE_TELEMETRY.counter);
    expect(counts.map((point) => [point.attributes[RUN_CHANGE_TELEMETRY.outcome], point.value, point.attributes[RUN_CHANGE_TELEMETRY.pull]])).toEqual([["none", 1, undefined], ["read_failed", 1, undefined], ["live", 1, undefined]]);
    // The body of a pull request is not in a record.
    expect(JSON.stringify(records.map((record) => record.body))).not.toContain("new");
  } finally {
    stop();
    await telemetry.shutdown();
  }
});
