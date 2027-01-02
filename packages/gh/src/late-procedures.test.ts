/**
 * The procedures of the late reads with a fake shell and a fake status page: the commands, the answers, the incident and the telemetry.
 * All names in these tests are made up.
 */
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, type ProcedurePath } from "@procedures/client";
import { captureCall, describeCallTelemetry } from "@procedures/client/testing";
import { fakeShell, type FakeShellResult } from "@procedures/shell/testing";
import { httpRequest } from "@procedures/http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LATE_READ_METRIC } from "./late-reads.js";
import { ghModule } from "./module.js";

vi.mock("@procedures/http", async (original) => ({ ...(await original<typeof import("@procedures/http")>()), httpRequest: vi.fn() }));

const SHA = "a".repeat(40);
const repo = "example-owner/busy-repo";
const OPEN = { name: "Incident with Actions", created_at: new Date(Date.now() - 60_000).toISOString(), resolved_at: null, shortlink: "https://stspg.io/x" };
const status = (body: unknown, code = 200) => vi.mocked(httpRequest).mockResolvedValue({ status: code, body } as never);
const json = (value: unknown): FakeShellResult => ({ stdout: JSON.stringify(value) });
/** A fake `gh`. Each list of this commit stays empty, unless a test gives the answers. */
let answers: FakeShellResult[] = [];
const shell = fakeShell(() => answers.shift() ?? json({ check_runs: [], workflow_runs: [], mergeable: null, state: "open" }));
const registry = () => createRegistry(shell.module, ghModule);
const register = () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
const late = { repo, sha: SHA, reads: 2, waitMs: 0 };

describe("the late reads as procedures", () => {
  const capture = captureTelemetry();
  let stop: () => void;
  beforeAll(() => {
    register();
    stop = capture.register();
  });
  afterAll(async () => {
    stop();
    await capture.shutdown();
    context.disable();
  });
  beforeEach(() => {
    answers = [];
    vi.mocked(httpRequest).mockReset();
  });
  const call = (path: ProcedurePath, input: unknown) => captureCall(capture, registry(), path, input);

  it("gh.commit.checks reads an empty list again", async () => {
    answers = [json({ check_runs: [] }), json({ check_runs: [{ name: "test", status: "queued", conclusion: null }] })];
    const { output, points } = await call(["gh", "commit", "checks"], late);
    expect(output).toMatchObject({ sha: SHA, state: "found", checks: [{ name: "test", status: "queued", conclusion: null, url: null }], reads: 2, at: [expect.any(Number), expect.any(Number)] });
    expect(points.find((point) => point.name === LATE_READ_METRIC)?.attributes).toEqual({ "gh.fact": "check of a head", "gh.outcome": "found" });
  });

  it("read again after a gh that the time limit stopped", async () => {
    answers = [{ timedOut: true, timeLimitMs: 20, signal: "SIGTERM" }, json({ check_runs: [{ name: "test", status: "queued", conclusion: null }] })];
    expect((await call(["gh", "commit", "checks"], late)).output).toMatchObject({ state: "found", reads: 2 });
  });

  it("gh.commit.run gives the newest run of the workflow", async () => {
    answers = [json({ workflow_runs: [{ id: 5, status: "queued", event: "push", created_at: "2026-12-01T10:00:00Z" }] })];
    expect((await call(["gh", "commit", "run"], { ...late, workflow: "ci.yml" })).output).toMatchObject({ state: "found", run: { id: 5, attempt: 1, conclusion: null }, reads: 1 });
    expect(shell.calls.at(-1)?.args).toEqual(["api", `repos/{owner}/{repo}/actions/workflows/ci.yml/runs?event=push&head_sha=${SHA}&per_page=100&page=1`, "--method", "GET"]);
    expect(String((await call(["gh", "commit", "run"], { ...late, workflow: "../ci.yml" })).error)).toContain("a file name");
  });

  it("give the incident with its name, in the answer and in a record, only when the caller asks for it", async () => {
    status({ incidents: [OPEN] });
    const { output, points } = await call(["gh", "commit", "checks"], { ...late, incidents: true });
    expect(output).toMatchObject({ state: "incident", checks: [], incident: { name: OPEN.name, url: OPEN.shortlink, open: true } });
    expect(points.find((point) => point.name === LATE_READ_METRIC)?.attributes).toEqual({ "gh.fact": "check of a head", "gh.outcome": "incident" });
    const [record] = await capture.logRecords();
    expect(record).toMatchObject({ body: "GitHub gave no check of a head: incident", attributes: { "gh.reads": 2, "gh.incident.name": OPEN.name, "gh.incident.url": OPEN.shortlink } });
    expect(record?.spanContext?.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect((await call(["gh", "pr", "mergeable"], { repo, pr: 7, reads: 1, incidents: true })).output).toMatchObject({ state: "incident" });
    vi.mocked(httpRequest).mockClear();
    expect((await call(["gh", "commit", "run"], late)).output).toMatchObject({ state: "unknown", run: null });
    expect(httpRequest).not.toHaveBeenCalled();
  });

  it("read again after a 5xx status of GitHub and then give the incident, and throw a 404 at once", async () => {
    status({ incidents: [OPEN] });
    const fault: FakeShellResult = { exitCode: 1, stderr: "gh: Bad Gateway (HTTP 502)" };
    answers = [fault, fault];
    expect((await call(["gh", "commit", "checks"], { ...late, incidents: true })).output).toMatchObject({ state: "incident", reads: 2, incident: { name: OPEN.name } });
    answers = [fault, json({ check_runs: [{ name: "test", status: "queued", conclusion: null }] })];
    expect((await call(["gh", "commit", "checks"], late)).output).toMatchObject({ state: "found", reads: 2 });
    vi.mocked(httpRequest).mockClear();
    const calls = shell.calls.length;
    answers = [{ exitCode: 1, stderr: "gh: Not Found (HTTP 404)" }];
    expect(String((await call(["gh", "commit", "checks"], { ...late, incidents: true })).error)).toContain("HTTP 404");
    expect(shell.calls).toHaveLength(calls + 1);
    expect(httpRequest).not.toHaveBeenCalled();
  });

  it("give unknown when the status page has a fault, and not-yet before the time limit", async () => {
    status(null, 503);
    expect((await call(["gh", "commit", "pulls"], { ...late, incidents: true })).output).toMatchObject({ state: "unknown", pulls: [] });
    expect((await call(["gh", "commit", "pulls"], { ...late, limitMs: 3_600_000 })).output).toMatchObject({ state: "not-yet", pulls: [], reads: 2 });
  });

  it("count the time limit from the event of a caller that reads one time in each of its rounds", async () => {
    status({ incidents: [OPEN] });
    const round = { ...late, reads: 1, limitMs: 600_000, incidents: true };
    expect((await call(["gh", "commit", "checks"], { ...round, ageMs: 60_000 })).output).toMatchObject({ state: "not-yet" });
    expect((await call(["gh", "commit", "checks"], { ...round, ageMs: 600_000 })).output).toMatchObject({ state: "incident", incident: { name: OPEN.name } });
    status({ incidents: [] });
    expect((await call(["gh", "commit", "checks"], { ...round, ageMs: 600_000 })).output).toMatchObject({ state: "unknown" });
  });

  it("name the list of a short SHA by its template in the metric", async () => {
    const { points } = await call(["gh", "commit", "checks"], { ...late, sha: "abc1234" });
    expect(points.find((point) => point.name === "gh.list.reads")?.attributes).toMatchObject({ "gh.list": "/repos/{owner}/{repo}/commits/{sha}/check-runs" });
  });

  it("gh.status.incidents gives the incidents and the one of now, and an error for no list", async () => {
    status({ incidents: [OPEN, { ...OPEN, name: "Incident with Copilot" }] });
    const { output } = await call(["gh", "status", "incidents"], {});
    expect(output).toMatchObject({ incidents: [{ name: OPEN.name }], current: { name: OPEN.name, open: true } });
    expect((await call(["gh", "status", "incidents"], { services: ["Copilot"] })).output).toMatchObject({ current: { name: "Incident with Copilot" } });
    expect(vi.mocked(httpRequest).mock.calls[0]?.[0]).toEqual({ method: "GET", url: "https://www.githubstatus.com/api/v2/incidents.json", responseType: "json", timeoutMs: 8_000 });
    status({});
    expect(String((await call(["gh", "status", "incidents"], {})).error)).toContain("no list of incidents");
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "the late reads of @procedures/gh",
    registry: () => {
      status({ incidents: [] });
      return registry();
    },
    registerContext: register,
    capture: captureTelemetry(),
    cases: [
      { path: ["gh", "commit", "checks"], input: late },
      { path: ["gh", "commit", "run"], input: late },
      { path: ["gh", "commit", "pulls"], input: late },
      { path: ["gh", "pr", "mergeable"], input: { repo, pr: 7, reads: 1 } },
      { path: ["gh", "status", "incidents"], input: {} },
    ],
  },
);
