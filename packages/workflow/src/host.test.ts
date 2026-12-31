/** The procedures `workflows.*` in process: their answers, their refusals, the fate of a run and their telemetry. */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { applyOperation } from "@mark1russell7/workflow";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { CATALOG, DOC } from "../test/fixtures.js";
import { endOf, hostModules, memoryStores, testRunner, type Answer, type TestEntry } from "../test/host.js";
import { createWorkflowHostModule, type WorkflowServiceOptions } from "./host.js";
import type { RunView } from "./host-types.js";
import { HOST_OPERATIONS } from "./operations.js";
import { RUN_TO_END, WORKFLOW_ATTRIBUTES, WORKFLOW_DURATION, WORKFLOW_FAILURE_EVENT, WORKFLOW_SCOPE } from "./telemetry.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret-51c0de";
const TIME = Date.UTC(2026, 0, 2, 3, 4, 5);

const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** This function gives the calls of a host as the caller `writer`, or with the extra fields of a call. */
function hostOf(options: Partial<WorkflowServiceOptions<TestEntry>> = {}, runner = testRunner()) {
  const store = memoryStores();
  const registry = createRegistry(...hostModules({ store, now: () => TIME, ...options }, runner));
  const call = async (id: string, input: unknown, extra: object = { principal: { id: "writer", via: "test" } }): Promise<Answer> =>
    (await outputValue(await invokePath(["workflows", id], input, { registry, ...extra }))) as Answer;
  return { store, runner, call };
}

const at = { workspace: "team", workflow: "nightly" };
const runOf = (answer: Answer): RunView => (answer as unknown as { run: RunView }).run;
/** The outcome or the error type of each span of the package, by the name of the span. */
const outcomes = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === WORKFLOW_SCOPE).map((span) => [span.name, span.attributes[WORKFLOW_ATTRIBUTES.outcome]]);

describe("the store operations", () => {
  it("saves, lists, reads and removes a workflow", async () => {
    const { store, call } = hostOf();
    const unnamed = applyOperation(DOC, { op: "setName" });
    if (!unnamed.ok) throw new Error(unnamed.why);
    const { doc } = unnamed;
    const facts = { id: "nightly", name: "nightly", mode: "general", workspace: "team", updated: "2026-01-02T03:04:05.000Z" };
    expect(await call("save", { ...at, doc })).toMatchObject({ ok: true, created: true, workflow: facts });
    for (const id of ["weekly", "daily"]) await call("save", { workspace: "team", workflow: id, doc });
    expect(await call("list", { workspace: "team" })).toEqual({ ok: true, skipped: [], workflows: [{ ...facts, id: "daily", name: "daily" }, facts, { ...facts, id: "weekly", name: "weekly" }] });
    const read = await call("read", at);
    expect(read).toMatchObject({ ok: true, workflow: { ...facts, doc: { type: "workflow", value: { workspace: "team" } } } });
    expect(await call("remove", at)).toEqual({ ok: true, removed: "nightly" });
    expect([...store("team").saved.keys()]).toEqual(["weekly", "daily"]);
  });

  it("replaces a document, takes its name and keeps the mode of the saved workflow", async () => {
    const { store, call } = hostOf();
    await store("team").save({ id: "nightly", name: "Old", mode: "github", workspace: "team", updated: "", doc: DOC });
    const named = applyOperation(DOC, { op: "setName", name: "New" });
    if (!named.ok) throw new Error(named.why);
    expect(await call("save", { ...at, doc: named.doc })).toMatchObject({ ok: true, created: false, workflow: { name: "New", mode: "github" } });
  });

  it("writes the workspace of the call into the document, so a caller cannot save for a different workspace", async () => {
    const { store, call } = hostOf();
    const placed = applyOperation(DOC, { op: "setWorkspace", workspace: "other" });
    if (!placed.ok) throw new Error(placed.why);
    await call("save", { ...at, doc: placed.doc });
    expect(store("team").saved.get("nightly")?.doc).toMatchObject({ value: { workspace: "team" } });
    expect(store("other").saved.size).toBe(0);
  });

  it("saves a draft with problems, and lists them", async () => {
    const { store, call } = hostOf({ catalog: () => CATALOG });
    const draft = applyOperation(DOC, { op: "set", at: ["value", "jobs", "test", "value", "needs"], value: ["none"] });
    if (!draft.ok) throw new Error(draft.why);
    const saved = await call("save", { ...at, doc: draft.doc });
    expect(saved["ok"]).toBe(true);
    expect((saved["issues"] as { level: string }[]).some(({ level }) => level === "error")).toBe(true);
    expect([...store("team").saved.keys()]).toEqual(["nightly"]);
  });

  it("refuses a value that is not a workflow, and a name that the workspace does not have", async () => {
    const { store, call } = hostOf();
    for (const doc of [{ type: "note", value: {} }, { type: "workflow", value: "text" }, { type: "workflow", value: [] }, null, "text"]) expect(await call("save", { ...at, doc }), JSON.stringify(doc)).toMatchObject({ ok: false, code: "invalid" });
    expect(store("team").saved.size).toBe(0);
    const why = "The workspace team has no workflow nightly.";
    for (const id of ["read", "remove", "run"]) expect(await call(id, at), id).toEqual({ ok: false, code: "not-found", why });
    expect(await call("readRun", { workspace: "team", run: "none" })).toEqual({ ok: false, code: "not-found", why: "The workspace team has no run none." });
    expect(new Set((await outcomes()).map(([, outcome]) => outcome))).toEqual(new Set(["refused"]));
    expect(await capture.logRecords()).toEqual([]);
  });

  it("asks for the right before it reads something", async () => {
    let reads = 0;
    const { call } = hostOf({
      store: () => {
        reads += 1;
        throw new Error("a read");
      },
    });
    const why = "A caller with no name has no read right on team.";
    expect(await call("read", at, {})).toEqual({ ok: false, code: "forbidden", why });
    expect(await call("readRun", { workspace: "team", run: "any" }, {})).toEqual({ ok: false, code: "forbidden", why });
    expect(reads).toBe(0);
  });
});

describe("the runner operations", () => {
  it("gives the same run for the same key, during the run and after it", async () => {
    const { runner, call } = hostOf();
    await call("save", { ...at, doc: DOC });
    runner.hold("test");
    const [first, second] = await Promise.all([call("run", { ...at, key: "k" }), call("run", { ...at, key: "k" })]);
    expect(runOf(second).run).toBe(runOf(first).run);
    expect(runOf(first).status).toBe("running");
    runner.release("test");
    const ended = await call("run", { ...at, key: "k", wait: true });
    expect(runOf(ended)).toMatchObject({ run: runOf(first).run, status: "succeeded" });
    expect(await call("run", { ...at, key: "k", wait: true })).toEqual(ended);
    expect(runner.starts()).toBe(1);
    expect(runOf(await call("run", { ...at, wait: true })).run).not.toBe(runOf(first).run);
    expect(runner.starts()).toBe(2);
  });

  it("gives two workflows with equal documents and one key two runs", async () => {
    const { runner, call } = hostOf();
    for (const workflow of ["nightly", "nightly-copy"]) await call("save", { workspace: "team", workflow, doc: DOC });
    const runs = [];
    for (const workflow of ["nightly", "nightly-copy"]) runs.push(runOf(await call("run", { workspace: "team", workflow, key: "k", wait: true })));
    expect(runs.map(({ workflow }) => workflow)).toEqual(["nightly", "nightly-copy"]);
    expect(runner.starts()).toBe(2);
  });

  it("names the workspace as the caller of the run, and the principal in the data", async () => {
    const { runner, call } = hostOf();
    await call("save", { ...at, doc: DOC });
    const { run, status } = runOf(await call("run", { ...at, key: "k", wait: true }));
    expect(status).toBe("succeeded");
    const [start] = await runner.records.read(run);
    expect(start?.["trigger"]).toEqual({ kind: "call", id: "nightly/k", caller: "team", data: { caller: "writer" } });
  });

  it("waits for the end of a run that a different process does", async () => {
    const store = memoryStores();
    const runner = testRunner();
    const [one, two] = [hostOf({ store }, runner), hostOf({ store }, runner)];
    await one.call("save", { ...at, doc: DOC });
    runner.hold("test");
    const { run } = runOf(await one.call("run", { ...at, key: "k" }));
    let answered = false;
    const waiting = two.call("run", { ...at, key: "k", wait: true }).finally(() => {
      answered = true;
    });
    // The second host read the record and did not answer: the run has no end
    await two.call("readRun", { workspace: "team", run });
    expect(answered).toBe(false);
    runner.release("test");
    expect(runOf(await waiting)).toMatchObject({ run, status: "succeeded" });
    expect(runner.starts()).toBe(1);
  });

  it("ends a wait at its time limit with the state of the run, also when no process does the run", async () => {
    const store = memoryStores();
    const runner = testRunner();
    const [one, two] = [hostOf({ store }, runner), hostOf({ store }, runner)];
    await one.call("save", { ...at, doc: DOC });
    runner.hold("test");
    expect(await one.call("run", { ...at, key: "k", inputs: { day: 3 } })).toMatchObject({ ok: true, started: true });
    // The second host has no promise of the run, as a host after a restart. The run keeps its first inputs, and started tells it
    expect(await two.call("run", { ...at, key: "k", inputs: { day: 4 }, wait: true, waitMs: 1 })).toMatchObject({ ok: true, started: false, run: { status: "running" } });
    runner.release("test");
    expect(await one.call("run", { ...at, key: "k", wait: true })).toMatchObject({ started: false, run: { status: "succeeded", outputs: { given: { day: 3 } } } });
  });

  it("keeps the mode of a workflow, and takes a mode for a new one", async () => {
    const { call } = hostOf();
    expect(await call("save", { ...at, doc: DOC })).toMatchObject({ workflow: { mode: "general" } });
    expect(await call("save", { ...at, doc: DOC, mode: "github" })).toMatchObject({ workflow: { mode: "github" } });
    expect(await call("save", { ...at, doc: DOC })).toMatchObject({ workflow: { mode: "github" } });
  });

  it("refuses a save after a different save, and changes nothing", async () => {
    let time = 0;
    const { call } = hostOf({ now: () => (time += 1000) });
    expect(await call("save", { ...at, doc: DOC, updated: "1970-01-01T00:00:00.000Z" })).toMatchObject({ ok: false, code: "conflict" });
    const first = (await call("save", { ...at, doc: DOC })) as unknown as { workflow: { updated: string } };
    const second = (await call("save", { ...at, doc: DOC, updated: first.workflow.updated })) as { ok: boolean; workflow: { updated: string } };
    expect(second.ok).toBe(true);
    expect(await call("save", { ...at, doc: DOC, updated: first.workflow.updated })).toMatchObject({ ok: false, code: "conflict" });
    expect(await call("read", at)).toMatchObject({ workflow: { updated: second.workflow.updated } });
  });

  it("lists the good workflows and names a bad record", async () => {
    const store = memoryStores();
    const { call } = hostOf({ store });
    await call("save", { ...at, doc: DOC });
    await store("team").save({ id: "old", name: "old", mode: "general", workspace: "team", doc: DOC } as never);
    const answer = (await call("list", { workspace: "team" })) as unknown as { workflows: { id: string }[]; skipped: { id: string; why: string }[] };
    expect(answer.workflows.map(({ id }) => id)).toEqual(["nightly"]);
    expect(answer.skipped).toEqual([{ id: "old", why: expect.stringContaining("updated") }]);
    const old = { workspace: "team", workflow: "old" };
    for (const id of ["read", "run"]) expect(await call(id, old)).toMatchObject({ ok: false, code: "invalid", why: expect.stringContaining("updated") });
    // A save repairs the record
    expect(await call("save", { ...old, doc: DOC })).toMatchObject({ ok: true, created: false, workflow: { mode: "general" } });
    expect(await call("list", { workspace: "team" })).toMatchObject({ workflows: [{ id: "nightly" }, { id: "old" }], skipped: [] });
  });

  it("does not lose the good workflows of a store with an empty record", async () => {
    const saved = memoryStores();
    const store: typeof saved = (workspace) => ({ ...saved(workspace), save: (workflow) => saved(workspace).save(workflow), remove: (id) => saved(workspace).remove(id), list: async () => [null as never, { id: 7 } as never, ...(await saved(workspace).list())] });
    const { call } = hostOf({ store });
    await call("save", { ...at, doc: DOC });
    expect(await call("list", { workspace: "team" })).toMatchObject({ workflows: [{ id: "nightly" }], skipped: [{ id: "" }, { id: "" }] });
    expect(runOf(await call("run", { ...at, wait: true })).status).toBe("succeeded");
  });

  it("hides a run of a different workspace", async () => {
    const { call } = hostOf();
    await call("save", { ...at, doc: DOC });
    const { run } = runOf(await call("run", { ...at, wait: true }));
    expect(await call("readRun", { workspace: "other", run })).toEqual({ ok: false, code: "not-found", why: `The workspace other has no run ${run}.` });
  });

  it("gives the reason of a run that failed, as an answer", async () => {
    const { call } = hostOf({}, testRunner({ fails: "main" }));
    await call("save", { ...at, doc: DOC });
    const run = runOf(await call("run", { ...at, wait: true }));
    expect(run).toMatchObject({ status: "failed", why: "The job main failed." });
    expect(run).not.toHaveProperty("outputs");
    expect(await outcomes()).toEqual(expect.arrayContaining([["workflows.run", "ok"]]));
    const span = (await capture.spans()).find(({ name }) => name === RUN_TO_END);
    expect(span?.attributes[WORKFLOW_ATTRIBUTES.runStatus]).toBe("failed");
    expect(await capture.logRecords()).toEqual([]);
  });

  it("ends only the wait when the caller goes away", async () => {
    let onRight: () => void = () => undefined;
    const { runner, call } = hostOf({
      access: () => {
        onRight();
        return { ok: true, why: "" };
      },
    });
    await call("save", { ...at, doc: DOC });
    runner.hold("test");
    const caller = new AbortController();
    const waiting = call("run", { ...at, key: "k", wait: true }, { principal: { id: "writer", via: "test" }, signal: caller.signal });
    await expect.poll(() => runner.starts()).toBe(1);
    caller.abort();
    // The engine drops the answer of a caller that went away, or gives the state of the run
    await waiting.catch(() => undefined);
    // A caller can also go away before the wait starts
    const early = new AbortController();
    onRight = () => early.abort();
    await call("run", { ...at, key: "k", wait: true }, { signal: early.signal }).catch(() => undefined);
    onRight = () => undefined;
    // Each wait ended, and the run did not
    await expect.poll(async () => (await outcomes()).filter(([name, outcome]) => name === "workflows.run" && outcome === "ok").length).toBe(2);
    expect(runOf(await call("run", { ...at, key: "k" })).status).toBe("running");
    runner.release("test");
    expect(runOf(await call("run", { ...at, key: "k", wait: true })).status).toBe("succeeded");
    expect(runner.starts()).toBe(1);
  });

  it("gives the error of a runner that cannot start, with a failure record in the trace of the call", async () => {
    const runner = { ...testRunner(), start: () => Promise.reject(Object.assign(new Error(SECRET), { code: "CLOSED" })) };
    const { call } = hostOf({}, runner);
    await call("save", { ...at, doc: DOC });
    await expect(call("run", at)).rejects.toBeDefined();
    const failures = (await capture.logRecords()).filter((record) => record.eventName === WORKFLOW_FAILURE_EVENT);
    expect(failures.map((record) => record.attributes[WORKFLOW_ATTRIBUTES.errorType])).toEqual(["CLOSED", "CLOSED"]);
    expect(new Set(failures.map((record) => record.spanContext?.traceId)).size).toBe(1);
    expect(JSON.stringify(failures.map(({ body, attributes }) => ({ body, attributes })))).not.toContain(SECRET);
  });

  it("records the failure of a run in the background, which no caller waits for", async () => {
    const base = testRunner();
    let stop: (error: Error) => void = () => undefined;
    const runner = {
      ...base,
      start: async (request: Parameters<typeof base.start>[0]) => {
        base.hold("main");
        void base.start(request);
        return new Promise<never>((_resolve, reject) => {
          stop = reject;
        });
      },
    };
    const { call } = hostOf({}, runner);
    await call("save", { ...at, doc: DOC });
    const { run, status } = runOf(await call("run", at));
    expect(status).toBe("running");
    stop(new RangeError(SECRET));
    await expect.poll(async () => (await capture.logRecords()).map((record) => record.attributes[WORKFLOW_ATTRIBUTES.errorType])).toEqual(["RangeError"]);
    const span = (await capture.spans()).find(({ name }) => name === RUN_TO_END);
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(runOf(await call("readRun", { workspace: "team", run })).status).toBe("running");
  });

  it("gives the reason of the runner for a start that it refused before the first record", async () => {
    const runner = { ...testRunner(), start: async () => ({ run: "x", status: "refused", why: "No grant." }) };
    const { call } = hostOf({}, runner);
    await call("save", { ...at, doc: DOC });
    const answer = await call("run", at);
    expect(answer).toMatchObject({ ok: true, started: true, run: { status: "refused", why: "No grant." } });
    expect(runOf(answer)).not.toHaveProperty("started");
  });

  it("ends a wait for a run with no record at the time limit and at the abort of the caller", async () => {
    const caller = new AbortController();
    let starts = 0;
    const runner = {
      ...testRunner(),
      start: () => {
        // The caller of the second run goes away after the start
        if (++starts === 2) caller.abort();
        return new Promise<never>(() => undefined);
      },
    };
    const { call } = hostOf({}, runner);
    await call("save", { ...at, doc: DOC });
    expect(await call("run", { ...at, wait: true, waitMs: 1 })).toMatchObject({ ok: true, run: { status: "starting", workflow: "nightly" } });
    expect(await call("run", { ...at, wait: true }, { principal: { id: "writer", via: "test" }, signal: caller.signal })).toMatchObject({ run: { status: "starting" } });
  });

  it("starts a run one time when the first read of the record is slow", async () => {
    const runner = testRunner();
    const slow = Promise.withResolvers<void>();
    let reads = 0;
    // The first read sees no record, and it answers only after the second call is in work
    const records = {
      read: async (run: string) => {
        const entries = await runner.records.read(run);
        reads += 1;
        if (reads === 1) await slow.promise;
        return entries;
      },
    };
    const { call } = hostOf({ records }, runner);
    await call("save", { ...at, doc: DOC });
    const calls = [call("run", { ...at, key: "k", wait: true }), call("run", { ...at, key: "k", wait: true })];
    await expect.poll(() => reads).toBeGreaterThan(0);
    slow.resolve();
    const answers = (await Promise.all(calls)) as unknown as { started: boolean; run: RunView }[];
    expect(answers.map(({ started }) => started).sort()).toEqual([false, true]);
    expect(answers.map(({ run }) => run.status)).toEqual(["succeeded", "succeeded"]);
    expect(runner.starts()).toBe(1);
  });

  it("reads a run that started with no saved workflow", async () => {
    const runner = testRunner();
    const { call } = hostOf({}, runner);
    const placed = applyOperation(DOC, { op: "setWorkspace", workspace: "team" });
    if (!placed.ok) throw new Error(placed.why);
    const { run } = await runner.start({ doc: placed.doc, owner: "team", trigger: { kind: "schedule", id: "1" } });
    const view = runOf(await call("readRun", { workspace: "team", run }));
    expect(view).toMatchObject({ run, status: "succeeded" });
    expect(view).not.toHaveProperty("workflow");
  });

  it("uses the clock of the platform and the registry of the call, and names no caller for a local call", async () => {
    const runner = testRunner();
    const registry = createRegistry(createWorkflowHostModule<TestEntry>({ store: memoryStores(), runner, records: runner.records, endOf, access: () => ({ ok: true, why: "" }) }));
    const before = Date.now();
    const saved = (await outputValue(await invokePath(["workflows", "save"], { ...at, doc: DOC }, { registry }))) as { workflow: { updated: string } };
    expect(Date.parse(saved.workflow.updated)).toBeGreaterThanOrEqual(before);
    const { run } = runOf((await outputValue(await invokePath(["workflows", "run"], { ...at, wait: true }, { registry }))) as Answer);
    const [start] = await runner.records.read(run);
    expect(start?.["trigger"]).not.toHaveProperty("data");
  });
});

describe("the telemetry of the host operations", () => {
  it("gives one duration point for each procedure, and none for the time of a run", async () => {
    const { call } = hostOf();
    await call("save", { ...at, doc: DOC });
    const { run } = runOf(await call("run", { ...at, wait: true }));
    await call("list", { workspace: "team" });
    await call("read", at);
    await call("readRun", { workspace: "team", run });
    await call("remove", at);
    await call("remove", at);
    const points = (await capture.metricPoints()).filter(({ name }) => name === WORKFLOW_DURATION);
    const counts = points.map(({ attributes, value }) => [attributes[WORKFLOW_ATTRIBUTES.method], attributes[WORKFLOW_ATTRIBUTES.outcome], (value as { count: number }).count].join(" "));
    expect(counts.sort()).toEqual([...Object.keys(HOST_OPERATIONS).map((id) => `workflows.${id} ok 1`), "workflows.remove refused 1"].sort());
  });

  it("puts no value of a document, an input or an output into the telemetry", async () => {
    const { call } = hostOf();
    const named = applyOperation(DOC, { op: "setName", name: SECRET });
    if (!named.ok) throw new Error(named.why);
    await call("save", { ...at, doc: named.doc });
    const { run } = runOf(await call("run", { ...at, inputs: { word: SECRET }, wait: true }));
    expect(JSON.stringify(await call("readRun", { workspace: "team", run }))).toContain(SECRET);
    await call("list", { workspace: "team" });
    await call("read", at);
    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === WORKFLOW_SCOPE);
    expect(spans.length).toBeGreaterThanOrEqual(6);
    expect(JSON.stringify([spans.map(({ name, attributes, events }) => ({ name, attributes, events })), await capture.metricPoints()])).not.toContain(SECRET);
  });
});
