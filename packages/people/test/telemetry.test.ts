// The telemetry of the engine: the spans, the metrics and the log records of each operation, with their trace links and with no private word.
import { captureTelemetry, type OwnSdkTelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterEach, describe, expect, it } from "vitest";
import { HOST_SPAN, memoryProjectsStore, memoryWorkspacesStore, OPERATION_SPAN, PEOPLE_ATTRIBUTES, PEOPLE_METRICS, PEOPLE_SCOPE, type ProjectsCommit, type ProjectsStore, type WorkspacesStore } from "../src/index.js";
import { club, MODEL, NOW, note, refusal } from "./host.js";

const { operation: OPERATION, outcome: OUTCOME, host: HOST, dropped: DROPPED, errorType: ERROR_TYPE } = PEOPLE_ATTRIBUTES;
const MAKE = { kind: "make", workspace: "pond", title: "Pond", why: "A place for the fish." };

const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
});

/** This function starts an SDK with its exporters in memory. */
function startSdk(): OwnSdkTelemetryCapture {
  const capture = captureTelemetry();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  const unregister = capture.register();
  stops.push(async () => {
    unregister();
    context.disable();
    await capture.shutdown();
  });
  return capture;
}

const operations = async (capture: OwnSdkTelemetryCapture) => (await capture.spans()).filter((span) => span.name === OPERATION_SPAN);
const points = async (capture: OwnSdkTelemetryCapture, name: string) => (await capture.metricPoints()).filter((point) => point.name === name).map((point) => point.attributes);
const records = async (capture: OwnSdkTelemetryCapture) => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === PEOPLE_SCOPE);

/** A store of the projects whose commits are stale for the first `count` times. */
function staleStore(count: number): ProjectsStore {
  const base = memoryProjectsStore();
  let left = count;
  return { ...base, commit: (write) => (left-- > 0 ? { ok: false, reason: "stale" } : base.commit(write)) };
}

describe("the telemetry of an operation", () => {
  it("is one span with a child for each call of the host, one count and the durations", async () => {
    const capture = startSdk();
    await club().project("bo", "Beds", "garden", [note("plan")]);
    const [span, ...more] = await operations(capture);
    expect(more).toEqual([]);
    expect(span?.attributes).toEqual({ [OPERATION]: "projects.create", [OUTCOME]: "done" });
    const children = (await capture.spans()).filter((one) => one.name === HOST_SPAN);
    expect(children.map((one) => one.attributes[HOST])).toEqual(["caller", "workspaces.read", "projects.read", "member.facts", "projects.commit"]);
    for (const child of children) expect(child.parentSpanContext?.spanId).toBe(span?.spanContext().spanId);
    // Each read of the points takes them out of the capture, so one read gives all of them
    const all = await capture.metricPoints();
    const of = (name: string) => all.filter((point) => point.name === name).map((point) => point.attributes);
    expect(of(PEOPLE_METRICS.operations)).toEqual([{ [OPERATION]: "projects.create", [OUTCOME]: "done" }]);
    expect(of(PEOPLE_METRICS.operationDuration)).toEqual([{ [OPERATION]: "projects.create", [OUTCOME]: "done" }]);
    expect(of(PEOPLE_METRICS.hostDuration).map((attributes) => attributes[HOST])).toEqual(children.map((one) => one.attributes[HOST]));
    expect(await records(capture)).toEqual([]);
  });

  it("is a child of the active span of the caller", async () => {
    const capture = startSdk();
    await trace.getTracer("test").startActiveSpan("caller", async (span) => {
      await club().call("bo", "workspaces.users");
      span.end();
    });
    const parent = (await capture.spans()).find((span) => span.name === "caller");
    const [span] = await operations(capture);
    expect(span?.spanContext().traceId).toBe(parent?.spanContext().traceId);
    expect(parent).toBeDefined();
  });

  it("tells a write with no effect from a write", async () => {
    const capture = startSdk();
    const host = club();
    const project = await host.project("bo", "Beds", "garden", [note("plan")]);
    await host.call("bo", "projects.add", { project, members: [note("plan")] });
    expect((await operations(capture)).map((span) => span.attributes[OUTCOME])).toEqual(["done", "unchanged"]);
  });

  it("is one span and one count for each move, for its preview and for a move that is refused", async () => {
    const capture = startSdk();
    const host = club();
    const project = await host.project("ann", "Beds", "garden", [note("plan")]);
    const to = await host.project("ann", "Plot", "garden");
    await host.call("ann", "projects.preview-move", { project, workspace: "shed" });
    await host.call("ann", "projects.move", { project, workspace: "shed" });
    await host.call("ann", "projects.move-member", { member: note("plan"), from: project, to });
    await refusal(host.call("bo", "projects.move-member", { member: note("plan"), from: to, to: project }));
    const outcomes = [["projects.preview-move", "done"], ["projects.move", "done"], ["projects.move-member", "done"], ["projects.move-member", "refused"]];
    expect((await operations(capture)).slice(2).map((span) => [span.attributes[OPERATION], span.attributes[OUTCOME]])).toEqual(outcomes);
    const counted = (await points(capture, PEOPLE_METRICS.operations)).map((attributes) => [attributes[OPERATION], attributes[OUTCOME]]);
    expect(counted).toEqual(expect.arrayContaining(outcomes));
    expect((await records(capture)).map((record) => [record.severityText, record.attributes[OPERATION]])).toEqual([["WARN", "projects.move-member"]]);
  });

  it("is one span and one count for a nest and for a nest that is refused, and the event has the trace", async () => {
    const capture = startSdk();
    const at = new Date(NOW).toISOString();
    const grants = ["shed", "garden"].map((to) => ({ from: "porter", to, access: ["read"], why: "a", approvals: (to === "shed" ? ["ann", "di"] : ["ann"]).map((person) => ({ person, at })) }));
    const model = { ...MODEL, workspaces: [...MODEL.workspaces, { id: "porter", title: "Porter", members: [{ person: "ann", role: "owner" }], budget: { share: 0 } }], grants };
    const host = club({ model, workspaces: { proveDecision: () => ({ ok: true, approvals: [{ person: "di", at }] }) } });
    const input = { child: "porter", parent: "atlas", title: "Atlas", why: "The full join." };
    await refusal(host.call("di", "workspaces.nest", input));
    await host.call("ann", "workspaces.nest", input);
    const spans = await operations(capture);
    const outcomes = [["workspaces.nest", "refused"], ["workspaces.nest", "done"]];
    expect(spans.map((span) => [span.attributes[OPERATION], span.attributes[OUTCOME]])).toEqual(outcomes);
    const counted = (await points(capture, PEOPLE_METRICS.operations)).map((attributes) => [attributes[OPERATION], attributes[OUTCOME]]);
    expect(counted).toEqual(expect.arrayContaining(outcomes));
    expect((await records(capture)).map((record) => [record.severityText, record.attributes[OPERATION]])).toEqual([["WARN", "workspaces.nest"]]);
    const { traceId, spanId } = spans[1]!.spanContext();
    expect(host.store.events().map((event) => event.traceparent)).toEqual([`00-${traceId}-${spanId}-01`]);
  });

  it("gives the trace of its span to the event of the workspaces and to the commit of the projects", async () => {
    const capture = startSdk();
    const base = memoryProjectsStore();
    const commits: ProjectsCommit[] = [];
    const host = club({ projects: { ...base, commit: (write) => (commits.push(write), base.commit(write)) } });
    await host.call("bo", "workspaces.propose", MAKE);
    await host.project("bo", "Beds", "garden");
    const links = (await operations(capture)).map((span) => `00-${span.spanContext().traceId}-${span.spanContext().spanId}-01`);
    expect(links).toHaveLength(2);
    expect([host.store.events()[0]?.traceparent, commits[0]?.traceparent]).toEqual(links);
  });
});

describe("the telemetry of a refusal and of a failure", () => {
  it("is an error span and a WARN record with the trace link, for a refusal", async () => {
    const capture = startSdk();
    expect(await refusal(club().call("ed", "projects.create", { name: "Racks", workspace: "shed" }))).toMatch(/^FORBIDDEN: /);
    const [span] = await operations(capture);
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(span?.attributes).toEqual({ [OPERATION]: "projects.create", [OUTCOME]: "refused", [ERROR_TYPE]: "right" });
    const [record, ...more] = await records(capture);
    expect(more).toEqual([]);
    expect(record?.severityText).toBe("WARN");
    expect(record?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect(record?.attributes).toMatchObject({ [OPERATION]: "projects.create", [ERROR_TYPE]: "right" });
    expect(await points(capture, PEOPLE_METRICS.operations)).toEqual([{ [OPERATION]: "projects.create", [OUTCOME]: "refused", [ERROR_TYPE]: "right" }]);
  });

  it("is an ERROR record with the class of the first error, for a store that fails", async () => {
    const capture = startSdk();
    const store: WorkspacesStore = { ...memoryWorkspacesStore(MODEL), commit: () => Promise.reject(new RangeError("the disk is full")) };
    expect(await refusal(club({ workspaces: { store } }).call("bo", "workspaces.propose", MAKE))).not.toBe("no refusal");
    const [span] = await operations(capture);
    expect(span?.attributes).toEqual({ [OPERATION]: "workspaces.propose", [OUTCOME]: "error", [ERROR_TYPE]: "STORE_FAILED" });
    const failed = (await capture.spans()).filter((one) => one.name === HOST_SPAN && one.status.code === SpanStatusCode.ERROR);
    expect(failed.map((one) => one.attributes)).toEqual([{ [HOST]: "workspaces.commit", [ERROR_TYPE]: "RangeError" }]);
    const [record, ...more] = await records(capture);
    expect(more).toEqual([]);
    expect(record?.severityText).toBe("ERROR");
    expect(record?.attributes).toMatchObject({ "exception.type": "RangeError", "error.record.id": expect.any(String) });
    expect(record?.spanContext?.traceId).toBe(span?.spanContext().traceId);
  });

  it("counts each new attempt after a stale commit, and ends as stale after five", async () => {
    const capture = startSdk();
    await club({ projects: staleStore(4) }).project("bo", "Beds", "garden");
    expect((await operations(capture)).map((span) => span.attributes[OUTCOME])).toEqual(["done"]);
    expect(await points(capture, PEOPLE_METRICS.retries)).toEqual([{ [OPERATION]: "projects.create" }]);
    expect((await capture.spans()).filter((one) => one.attributes[HOST] === "projects.commit")).toHaveLength(5);
    expect(await refusal(club({ projects: staleStore(5) }).project("bo", "Beds", "garden"))).toMatch(/^VERSION_CONFLICT: /);
    const last = (await operations(capture)).at(-1);
    expect(last?.attributes).toEqual({ [OPERATION]: "projects.create", [OUTCOME]: "stale", [ERROR_TYPE]: "stale" });
  });

  it("is a WARN record with a count, for the stored values that a read cannot use", async () => {
    const capture = startSdk();
    const base = memoryProjectsStore();
    const projects: ProjectsStore = { ...base, read: async () => ({ ...(await base.read()), projects: [{ id: "broken-row" }, 7], members: ["broken-row"] }) };
    expect(await club({ projects }).call("bo", "projects.list")).toMatchObject({ projects: [] });
    const [record, ...more] = await records(capture);
    expect(more).toEqual([]);
    expect(record?.severityText).toBe("WARN");
    expect(record?.attributes).toMatchObject({ [HOST]: "projects.read", [DROPPED]: 3 });
    expect(JSON.stringify([record?.body, record?.attributes])).not.toMatch(/broken/);
  });
});

describe("the private words", () => {
  it("are in no span, no point and no refusal record", async () => {
    const capture = startSdk();
    const host = club();
    const project = await host.project("bo", "Zucchini", "garden", [note("plan")]);
    const other = await host.project("ann", "Quince", "garden", [note("seeds")]);
    await host.call("bo", "projects.merge", { project: other, into: project });
    await host.call("bo", "workspaces.propose", MAKE);
    for (const [person, path, input] of [["di", "projects.get", { project }], ["bo", "projects.add", { project, members: [note("keys")] }], ["bo", "projects.create", { name: "Zucchini", workspace: "vault" }], ["bo", "workspaces.archive", { workspace: "garden" }], ["ed", "workspaces.decide", { change: "pond", verdict: "approve" }]] as const) {
      expect([path, await refusal(host.call(person, path, input))]).not.toEqual([path, "no refusal"]);
    }
    const spans = (await capture.spans()).map((span) => [span.name, span.attributes, span.status, span.events]);
    const logs = (await records(capture)).map((record) => [record.body, record.attributes]);
    expect(logs).toHaveLength(5);
    const text = JSON.stringify([spans, await capture.metricPoints(), logs]);
    for (const word of [project, other, "Zucchini", "Quince", "garden", "vault", "pond", "Pond", "fish", "seeds", "Plan of the beds", "bo", "di", "ed", "ann"]) expect(text).not.toContain(word.length > 3 ? word : `"${word}"`);
  });
});
