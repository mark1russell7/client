/**
 * The workflow procedures over MCP: a client of a real MCP server makes, saves and runs a workflow, and reads the run to
 * its end. The store is in memory, and the runner is a fake with the real interface (`test/host.ts`).
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { WINDOW_PLAN_FORMAT, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { connect, hostModules, memoryStores, startServer, testRunner, type Answer, type TestClient } from "../test/host.js";
import { stepsAt } from "../test/fixtures.js";
import type { RunView } from "./host-types.js";
import { RUN_TO_END } from "./telemetry.js";

const TRACE = "0af7651916cd43dd8448eb211c80319c";
const CALLER_SPAN = "b7ad6b7169203331";

/** The proxy resets each connection from one second after its start. A test moves the clock of the proxy. */
const OUTAGE: FaultPlan = {
  format: WINDOW_PLAN_FORMAT,
  seed: null,
  faults: [],
  windows: [{ window: { from: 1000, to: 2000 }, direction: "down", at: { ms: 0 }, kind: "reset" }],
};

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
const cleanups: (() => Promise<unknown>)[] = [];

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  await capture.reset();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

const runOf = (answer: Answer): RunView => (answer as unknown as { run: RunView }).run;

/** This function starts a server, and gives a function that connects a caller to it. */
async function start(runner = testRunner(), store = memoryStores()) {
  const server = await startServer(hostModules({ store }, runner));
  cleanups.push(server.stop);
  const as = async (user: string, port = server.port): Promise<TestClient> => {
    const client = await connect(port, user);
    cleanups.push(client.close);
    return client;
  };
  return { runner, store, server, as };
}

/** This function does one operation on a document, and gives the new document. */
async function edit(client: TestClient, doc: unknown, operation: string, fields: Record<string, unknown>): Promise<unknown> {
  const answer = await client.call(`workflow.${operation}`, { doc, ...fields });
  expect(answer, operation).toMatchObject({ ok: true });
  return answer["doc"];
}

/** This function makes a workflow with the jobs `main` and `test`, where `test` needs `main`, and saves it. */
async function makeAndSave(client: TestClient): Promise<unknown> {
  let doc = (await client.call("workflow.create", {}))["doc"];
  doc = await edit(client, doc, "setName", { name: "Nightly" });
  doc = await edit(client, doc, "set", { at: [...stepsAt("main"), 0, "value", "do", "value", "url"], value: "https://example.org/a.git" });
  doc = await edit(client, doc, "addJob", { base: "test" });
  doc = await edit(client, doc, "addProcedureStep", { job: "test", procedure: "shell.exec" });
  doc = await edit(client, doc, "setNeed", { job: "test", need: "main", on: true });
  expect(await client.call("workflow.check", { doc })).toMatchObject({ ok: true });
  const saved = await client.call("workflows.save", { workspace: "team", workflow: "nightly", doc });
  expect(saved).toMatchObject({ ok: true, created: true, issues: [], workflow: { id: "nightly", name: "Nightly", mode: "general", workspace: "team" } });
  return doc;
}

/** This function reads a run until it has its end. */
async function readToEnd(client: TestClient, run: string): Promise<RunView> {
  const read = async (): Promise<RunView> => runOf(await client.call("workflows.readRun", { workspace: "team", run }));
  await expect.poll(read, { timeout: 10_000 }).toHaveProperty("ended");
  return read();
}

describe("an MCP client of the workflow procedures", () => {
  it("makes a workflow with two jobs, saves it, runs it and reads the run to its end, in one trace", async () => {
    const { runner, store, as } = await start();
    const client = await as("writer");
    await makeAndSave(client);
    expect(await client.call("workflows.list", { workspace: "team" })).toMatchObject({ ok: true, workflows: [{ id: "nightly", name: "Nightly" }] });
    // The store has the record that the builder shows: the document has two jobs, the edge and its workspace
    expect(store("team").saved.get("nightly")?.doc).toMatchObject({ value: { workspace: "team", jobs: { main: {}, test: { value: { needs: ["main"] } } } } });

    runner.hold("test");
    const started = runOf(await client.call("workflows.run", { workspace: "team", workflow: "nightly", inputs: { day: 3 } }, { traceparent: `00-${TRACE}-${CALLER_SPAN}-01` }));
    expect(started).toMatchObject({ workspace: "team", workflow: "nightly", status: "running" });
    expect(started).not.toHaveProperty("ended");
    expect(runOf(await client.call("workflows.readRun", { workspace: "team", run: started.run }))).toEqual(started);

    runner.release("test");
    const ended = await readToEnd(client, started.run);
    expect(ended).toMatchObject({ run: started.run, status: "succeeded", outputs: { given: { day: 3 } } });
    const { entries } = await client.call("workflows.readRun", { workspace: "team", run: started.run, entries: true });
    expect((entries as { type: string; instance?: string }[]).map(({ type, instance }) => instance ?? type)).toEqual(["start", "main", "test", "end"]);

    // One trace: from the span of the MCP client, over the call, to the last job of the run
    const spans = (await capture.spans()).filter((span) => span.spanContext().traceId === TRACE);
    const byId = new Map(spans.map((span) => [span.spanContext().spanId, span]));
    const last = spans.find((span) => span.name === "workflow.job test");
    const chain: string[] = [];
    let at = last;
    let root: string | undefined;
    while (at !== undefined) {
      chain.unshift(at.name);
      root = at.parentSpanContext?.spanId;
      at = root === undefined ? undefined : byId.get(root);
    }
    expect(root).toBe(CALLER_SPAN);
    expect(chain.slice(-4)).toEqual(["workflows.run", RUN_TO_END, "workflow.run", "workflow.job test"]);
  });

  it("gives a caller with no write right an answer with the reason, and changes nothing", async () => {
    const { runner, store, as } = await start();
    const doc = await makeAndSave(await as("writer"));
    const before = store("team").saved.get("nightly");
    const reader = await as("reader");
    const why = "reader has no write right on team.";
    for (const [tool, input] of [
      ["workflows.save", { workspace: "team", workflow: "nightly", doc }],
      ["workflows.save", { workspace: "team", workflow: "other", doc }],
      ["workflows.remove", { workspace: "team", workflow: "nightly" }],
      ["workflows.run", { workspace: "team", workflow: "nightly" }],
    ] as const) {
      expect(await reader.call(tool, input), tool).toEqual({ ok: false, code: "forbidden", why });
    }
    expect([...store("team").saved.values()]).toEqual([before]);
    expect(runner.starts()).toBe(0);
    // The same caller reads, and it uses the document operations, because they store nothing
    expect(await reader.call("workflows.read", { workspace: "team", workflow: "nightly" })).toMatchObject({ ok: true, workflow: { id: "nightly" } });
    await edit(reader, doc, "setName", { name: "Mine" });
    // A refusal is no failure: no error record and no error type
    expect(await capture.logRecords()).toEqual([]);
    const refusals = (await capture.spans()).filter((span) => span.attributes["procedures.workflow.outcome"] === "refused");
    expect(refusals.map((span) => span.name)).toEqual(["workflows.save", "workflows.save", "workflows.remove", "workflows.run"]);
  });

  it("goes on with a run after a cut connection, and a second client reads its state", async () => {
    const { runner, server, as } = await start();
    const second = await as("reader");
    await makeAndSave(await as("writer"));
    runner.hold("test");

    const clock = fakeClock();
    const proxy = await startFaultProxy({ target: { port: server.port }, plan: OUTAGE, protocol: "http", clock });
    cleanups.push(() => proxy.close());
    const first = await connect(proxy.port, "writer");
    cleanups.push(first.close);
    const lost = first.call("workflows.run", { workspace: "team", workflow: "nightly", key: "night-1", wait: true }).then(
      () => "an answer",
      () => "no answer",
    );
    await expect.poll(() => runner.starts(), { timeout: 10_000 }).toBe(1);
    await clock.advance(1000);
    await expect.poll(() => proxy.records.map(({ kind }) => kind), { timeout: 10_000 }).toContain("reset");
    // The client of the SDK keeps the call open after the reset, so the client goes away here
    await first.close();
    expect(await lost).toBe("no answer");

    // The second client finds the run with the same key. A reader cannot start a run, so a writer asks for it
    const writer = await as("writer");
    const { run, status } = runOf(await writer.call("workflows.run", { workspace: "team", workflow: "nightly", key: "night-1" }));
    expect(status).toBe("running");
    expect(runOf(await second.call("workflows.readRun", { workspace: "team", run }))).toMatchObject({ run, status: "running" });
    runner.release("test");
    expect(await readToEnd(second, run)).toMatchObject({ run, status: "succeeded" });
    expect(runner.starts()).toBe(1);
  });
});
