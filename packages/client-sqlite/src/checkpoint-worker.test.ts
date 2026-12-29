/**
 * The procedures of a worker of checkpoints. Each telemetry test probes one class of fault: a call with no span of the
 * worker, a span with no parent, a call with no duration metric, or a call with no log record. The worker is a thread, so
 * the span of a file proves that the trace of the caller reaches the work of the thread.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Worker } from "node:worker_threads";
import { openDatabase, setAutocheckpoint, type CheckpointNote } from "@mark1russell7/sqlite";
import { CHECKPOINT_REQUEST_DURATION } from "@mark1russell7/sqlite/otel";
import { captureTelemetry, type OwnSdkTelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { createRegistry, HandleScope, invokePath, outputValue, type ProcedureRegistry } from "@procedures/client";
import { confineToRoot } from "@procedures/fs/module";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sqliteModule } from "./module.js";
import { CHECKPOINT_WORKER_CALL_DURATION, recordEnd, recordNote, type CheckpointRoundOutput, type CheckpointStartLogOutput, type CheckpointWorkerRef } from "./procedures/db/checkpoint-worker.js";

/** A time between two timer rounds that no test reaches. */
const NEVER_MS = 1_000_000;

let folder: string;
let file: string;
let db: DatabaseSync;
let scope: HandleScope;
let capture: OwnSdkTelemetryCapture;
let unregister: () => void;
const registry = createRegistry(sqliteModule);

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "checkpoint-private-"));
  file = join(folder, "a.sqlite");
  db = openDatabase(file, { wal: true, synchronous: "NORMAL" });
  setAutocheckpoint(db, 0);
  db.exec("CREATE TABLE rows (body TEXT)");
  db.exec("INSERT INTO rows VALUES ('x')");
  scope = new HandleScope();
  capture = captureTelemetry();
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});

afterEach(async () => {
  await scope.end();
  unregister();
  context.disable();
  await capture.shutdown();
  if (db.isOpen) db.close();
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

/** This function calls a procedure in the handle scope of the test. */
const call = async <T>(path: string, input: unknown, handles: HandleScope = scope, at: ProcedureRegistry = registry): Promise<T> =>
  outputValue(await invokePath<T>(path.split("."), input, { registry: at, handles }));

/** This function starts a worker whose timer does no round in the time of a test. */
const start = (input: Record<string, unknown> = { files: [file] }): Promise<CheckpointWorkerRef> => call("sqlite.startCheckpointWorker", { everyMs: NEVER_MS, ...input });

/** This function calls a procedure of a worker under a span with the name `caller`. */
const underCaller = (path: string, worker: CheckpointWorkerRef): Promise<unknown> =>
  trace.getTracer("test").startActiveSpan("caller", async (span) => {
    try {
      return await call(path, { worker });
    } finally {
      span.end();
    }
  });

const byName = async (name: string): Promise<ReadableSpan[]> => (await capture.spans()).filter((span) => span.name === name);

/** This function runs `work` and gives the threads that start in it. Node.js tells each new thread with the event `worker` of the process. */
async function threadsOf(work: () => Promise<unknown>): Promise<Worker[]> {
  const threads: Worker[] = [];
  const add = (thread: Worker): number => threads.push(thread);
  process.on("worker", add);
  try {
    await work();
  } finally {
    process.off("worker", add);
  }
  return threads;
}

/** This function gives the operations of the duration metric and the count of the records of each. */
async function durations(): Promise<Record<string, number>> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const counts: Record<string, number> = {};
  for (const { metrics } of resourceMetrics.scopeMetrics) {
    for (const metric of metrics) {
      if (metric.descriptor.name !== CHECKPOINT_REQUEST_DURATION) continue;
      for (const point of metric.dataPoints) counts[String(point.attributes["db.operation.name"])] = (point.value as { count: number }).count;
    }
  }
  return counts;
}

describe("the procedures of a worker of checkpoints", () => {
  it("copy the WAL file of a database on request, also in a pause", async () => {
    const worker = await start();
    expect(await call("sqlite.checkpointWorker.pause", { worker })).toEqual({});
    const { outcomes } = await call<CheckpointRoundOutput>("sqlite.checkpointWorker.round", { worker });
    expect(outcomes).toHaveLength(1);
    const [outcome] = outcomes;
    if (outcome?.kind !== "copied") throw new Error(`The outcome is ${String(outcome?.kind)}, not copied.`);
    expect(outcome).toMatchObject({ file: "a.sqlite", busy: false });
    expect(outcome.log).toBeGreaterThan(0);
    expect(outcome.checkpointed).toBe(outcome.log);
    const { outcomes: logs } = await call<CheckpointStartLogOutput>("sqlite.checkpointWorker.startLog", { worker });
    expect(logs).toEqual([expect.objectContaining({ kind: "started", file: "a.sqlite" })]);
    expect(await call("sqlite.checkpointWorker.resume", { worker })).toEqual({});
  });

  it("stop the rounds of the timer in a pause, and start them again after the resume", async () => {
    const worker = await start({ files: [file], everyMs: 1 });
    await call("sqlite.checkpointWorker.pause", { worker });
    db.exec("INSERT INTO rows VALUES ('in the pause')");
    const size = statSync(file).size;
    // A row of 1 MiB makes the database file larger only when a round copies it
    db.prepare("INSERT INTO rows VALUES (?)").run("y".repeat(1_048_576));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(statSync(file).size).toBe(size);
    await call("sqlite.checkpointWorker.resume", { worker });
    await expect.poll(() => statSync(file).size, { timeout: 10_000 }).toBeGreaterThan(size + 1_000_000);
  });

  it.each([
    ["no file and no folder", {}],
    ["two empty lists", { files: [], folders: [] }],
    ["an empty path", { files: [""] }],
    ["a time of 0", { files: ["a.sqlite"], everyMs: 0 }],
    ["a time that a timer cannot hold", { files: ["a.sqlite"], everyMs: 2 ** 31 }],
    ["a part of a page", { files: ["a.sqlite"], behindPages: 1.5 }],
    ["a field that is not there", { files: ["a.sqlite"], onNote: "x" }],
  ])("refuse a start with %s", async (_name, input) => {
    await expect(call("sqlite.startCheckpointWorker", input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(scope.size).toBe(0);
  });

  it.each(["pause", "resume", "round", "startLog"])("refuse %s with no worker, with a different handle and with the handle of another caller", async (name) => {
    const path = `sqlite.checkpointWorker.${name}`;
    const worker = await start();
    const database = await call("sqlite.openDatabase", { path: file });
    for (const input of [{}, { worker: "a" }, { worker: database }, { worker: { handle: "h_none" } }]) {
      await expect(call(path, input), JSON.stringify(input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    await expect(call(path, { worker }, new HandleScope())).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("keep the files of a worker in the root of a host", async () => {
    const root = join(folder, "root");
    mkdirSync(root);
    const confined = createRegistry(sqliteModule);
    confineToRoot(confined, root);
    for (const input of [{ files: [file] }, { folders: [folder] }, { files: ["b.sqlite", "../a.sqlite"] }]) {
      await expect(call("sqlite.startCheckpointWorker", input, scope, confined), JSON.stringify(input)).rejects.toMatchObject({ code: "FORBIDDEN", reason: "outside-root" });
    }
    const worker = await call<CheckpointWorkerRef>("sqlite.startCheckpointWorker", { files: ["b.sqlite"], everyMs: NEVER_MS }, scope, confined);
    expect(await call("sqlite.checkpointWorker.round", { worker }, scope, confined)).toEqual({ outcomes: [] });
    // A round makes no file
    expect(existsSync(join(root, "b.sqlite"))).toBe(false);
  });

  it("stop the worker at the close of its handle, and when the scope takes no more handles", async () => {
    const worker = await start();
    expect(await call("handle.list", {})).toMatchObject({ count: 1, handles: [{ kind: "@mark1russell7/sqlite#CheckpointWorker" }] });
    const object = scope.get<{ round(): Promise<unknown> }>(worker);
    await call("handle.close", { handle: worker.handle });
    await expect(object.round()).rejects.toThrow("ended");
    const full = new HandleScope({ maxHandles: 0 });
    const threads = await threadsOf(() => expect(call("sqlite.startCheckpointWorker", { files: [file] }, full)).rejects.toMatchObject({ code: "RATE_LIMITED" }));
    // The refused start stops its thread. A thread that exited has the id -1
    expect(threads.map((thread) => thread.threadId)).toEqual([-1]);
    // The stop of the caller is not an end with no stop
    expect((await capture.logRecords()).filter((record) => record.severityText === "ERROR" && String(record.body).startsWith("The worker of checkpoints ended"))).toEqual([]);
  });
});

describe("the telemetry of the procedures of a worker of checkpoints", () => {
  it.each([
    ["pause", "pause"],
    ["round", "round"],
    ["startLog", "start-log"],
  ])("gives %s a span under the span of the caller, a duration metric and a log record in the span", async (name, operation) => {
    const worker = await start();
    await underCaller(`sqlite.checkpointWorker.${name}`, worker);
    const [caller] = await byName("caller");
    const requests = await byName(`checkpoint ${operation}`);
    expect(requests).toHaveLength(1);
    const [request] = requests;
    expect(request?.spanContext().traceId).toBe(caller?.spanContext().traceId);
    expect(request?.parentSpanContext?.spanId).toBe(caller?.spanContext().spanId);
    expect(await durations()).toEqual({ [operation]: 1 });
    const records = (await capture.logRecords()).filter((record) => record.body === `checkpoint ${operation}`);
    expect(records.map((record) => [record.severityText, record.spanContext?.spanId])).toEqual([["INFO", request?.spanContext().spanId]]);
  });

  it("gives a start and a resume a span under the caller and a duration metric, and a failed start an ERROR record", async () => {
    const worker = await start();
    await call("sqlite.checkpointWorker.pause", { worker });
    await underCaller("sqlite.checkpointWorker.resume", worker);
    const [caller] = await byName("caller");
    const [resume] = await byName("sqlite.checkpointWorker.resume");
    expect(resume?.parentSpanContext?.spanId).toBe(caller?.spanContext().spanId);
    await expect(call("sqlite.startCheckpointWorker", { files: [file] }, new HandleScope({ maxHandles: 0 }))).rejects.toMatchObject({ code: "RATE_LIMITED" });
    const starts = await byName("sqlite.startCheckpointWorker");
    expect(starts.map((span) => span.status.code)).toEqual([SpanStatusCode.UNSET, SpanStatusCode.ERROR]);
    const errors = (await capture.logRecords()).filter((record) => record.severityText === "ERROR");
    expect(errors.map((record) => [record.body, record.spanContext?.spanId])).toEqual([["sqlite.startCheckpointWorker failed: RATE_LIMITED", starts[1]?.spanContext().spanId]]);
    const { resourceMetrics } = await capture.metricReader.collect();
    let calls = 0;
    for (const metric of resourceMetrics.scopeMetrics.flatMap(({ metrics }) => metrics)) {
      if (metric.descriptor.name !== CHECKPOINT_WORKER_CALL_DURATION) continue;
      for (const point of metric.dataPoints) calls += (point.value as { count: number }).count;
    }
    expect(calls).toBe(3);
  });

  it("gives an ERROR record when the thread of a worker ends with no stop", async () => {
    let worker: CheckpointWorkerRef | undefined;
    const [thread] = await threadsOf(async () => {
      worker = await start();
    });
    await thread?.terminate();
    const ends = async (): Promise<unknown[]> => (await capture.logRecords()).filter((record) => record.body === "The worker of checkpoints ended with no stop.").map((record) => record.severityText);
    await expect.poll(ends).toEqual(["ERROR"]);
    await expect(call("sqlite.checkpointWorker.round", { worker })).rejects.toThrow("ended");
  });

  it("puts the work of the thread on each file under the span of the round, with no folder in a span", async () => {
    const worker = await start();
    await underCaller("sqlite.checkpointWorker.round", worker);
    const [request] = await byName("checkpoint round");
    const files = await byName("checkpoint round file");
    expect(files.map((span) => span.parentSpanContext?.spanId)).toEqual([request?.spanContext().spanId]);
    expect(files[0]?.attributes["sqlite.checkpoint.outcome"]).toBe("copied");
    for (const span of await capture.spans()) expect(JSON.stringify([span.name, span.attributes])).not.toContain("checkpoint-private");
  });

  it("gives a fault of a file as an outcome, an ERROR span and an ERROR log record", async () => {
    const broken = join(folder, "broken.sqlite");
    writeFileSync(broken, "this text is not a database file".repeat(200));
    writeFileSync(`${broken}-wal`, "x");
    const worker = await start({ files: [broken] });
    const { outcomes } = (await underCaller("sqlite.checkpointWorker.round", worker)) as CheckpointRoundOutput;
    expect(outcomes).toEqual([expect.objectContaining({ kind: "fault", file: "broken.sqlite", errcode: 26 })]);
    const [request] = await byName("checkpoint round");
    expect(request?.status.code).toBe(SpanStatusCode.ERROR);
    expect(request?.attributes["error.type"]).toBe("not-a-database");
    const errors = (await capture.logRecords()).filter((record) => record.severityText === "ERROR");
    // The record of the request is in its span. The note of the change of the file has no span
    expect(errors.map((record) => [record.body, record.spanContext?.spanId]).toSorted()).toEqual([
      ["A checkpoint failed.", undefined],
      ["The request checkpoint round failed.", request?.spanContext().spanId],
    ]);
  });

  it("gives a log record to each note and to an end with no stop, with no message of a fault", async () => {
    const notes: CheckpointNote[] = [
      { kind: "behind", file: "a.sqlite", pages: 20_000, checkpointed: 5 },
      { kind: "slow", file: "a.sqlite", ms: 6_000 },
      { kind: "caught-up", file: "a.sqlite", pages: 1 },
      { kind: "fault", file: "a.sqlite", message: "cannot read /private/a.sqlite" },
    ];
    for (const note of notes) recordNote(note);
    recordEnd(undefined);
    const records = await capture.logRecords();
    expect(records.map((record) => [record.severityText, record.attributes["sqlite.checkpoint.note"]])).toEqual([
      ["WARN", "behind"],
      ["WARN", "slow"],
      ["INFO", "caught-up"],
      ["ERROR", "fault"],
      ["ERROR", undefined],
    ]);
    expect(JSON.stringify(records.map((record) => [record.body, record.attributes]))).not.toContain("/private");
  });
});
