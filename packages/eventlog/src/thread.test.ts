// The log in a thread. The tests of `openLogThread` start a true thread from the built file `dist/log-worker.js`, because
// Node cannot start a TypeScript source as a thread. The other tests put a message channel between the two sides. The
// conformance suite and the matrix have this backend too. No test here reads a time of a run.
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate as turn, setTimeout as pause } from "node:timers/promises";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { openDatabase } from "@mark1russell7/sqlite";
import { captureTelemetry, type TelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { context, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { archiveStep, openLog, sweepLoop, type EventBackend } from "./index.js";
import { openEventlogThreadHost, openLogThread, type LogThreadOptions, type ThreadedLog } from "./thread.js";
import { connectLog, type LogThreadHandle } from "./thread-client.js";
import { channelLog } from "../test/backends.js";
import { DAY_MS, doc, SHORT_ENTRY, SITE, START } from "../test/logs.js";
import { ENTRY } from "../test/samples.js";

const WORKER = new URL("../dist/log-worker.js", import.meta.url);
const EACH = { topic: { types: ["*"] }, readable: "all" } as const;

const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function gives the path of a new log file. */
function newFile(): string {
  const folder = mkdtempSync(join(tmpdir(), "eventlog-thread-"));
  stops.push(() => rmSync(folder, { recursive: true, force: true }));
  return join(folder, "log.db");
}

/** This function opens the log of a file in a true thread. */
async function threadLog(options: Partial<LogThreadOptions> = {}): Promise<ThreadedLog> {
  const log = await openLogThread({ path: newFile(), catalog: [ENTRY], now: () => START, worker: WORKER, ...options });
  stops.push(() => log.close());
  return log;
}

/** This function opens the log of a file with the two sides in this thread. */
async function nearLog({ path = newFile(), catalog = [ENTRY], now = () => START, ...caller }: Partial<LogThreadOptions> = {}): Promise<ThreadedLog> {
  const log = await channelLog({ path, catalog }, { now, ...caller });
  stops.push(() => log.close());
  return log;
}

/** This function gives the ids of each event of a log. */
async function idsOf(log: EventBackend): Promise<string[]> {
  const page = await log.read(EACH);
  if (page.tag === "err") throw new Error("the log does not know the cursor");
  return page.value.events.map((event) => event.id);
}

function startSdk(): TelemetryCapture {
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

beforeAll(() => {
  if (!existsSync(WORKER)) throw new Error("Build the package first: the thread starts dist/log-worker.js.");
});

describe("openLogThread", () => {
  it("lets the event loop turn while an append waits for the file", async () => {
    const path = newFile();
    const log = await threadLog({ path });
    // Another connection holds the write lock, as a slow disk holds a commit. An append on this thread would hold the loop
    const other = openDatabase(path);
    stops.push(() => other.close());
    other.exec("BEGIN IMMEDIATE");
    let done = false;
    const append = Promise.resolve(log.append([doc(1)], SITE)).finally(() => (done = true));
    for (let turns = 0; turns < 500; turns += 1) await turn();
    // The pause lets the append reach the lock. With no wait for the lock, the append fails here on each run
    await pause(200);
    expect(done).toBe(false);
    other.exec("ROLLBACK");
    expect(await append).toMatchObject([{ kind: "added" }]);
    expect(await idsOf(log)).toEqual([doc(1).id]);
  });

  it("puts the events in the same file and form as openLog, so each one opens the file of the other", async () => {
    const path = newFile();
    const log = await threadLog({ path });
    await log.append([doc(1)], SITE);
    const { id } = log;
    await log.close();
    const db = openDatabase(path);
    const direct = openLog({ db, catalog: [ENTRY], now: () => START });
    expect(direct.id).toBe(id);
    expect(direct.append([doc(1), doc(2)], SITE).map((one) => one.kind)).toEqual(["duplicate", "added"]);
    db.close();
    expect(await idsOf(await threadLog({ path }))).toEqual([doc(1).id, doc(2).id]);
  });

  it("does the calls in order, so a read after an append with no await sees its events", async () => {
    const log = await threadLog();
    const [, ids] = await Promise.all([log.append([doc(1), doc(2)], SITE), idsOf(log)]);
    expect(ids).toEqual([doc(1).id, doc(2).id]);
  });

  it("fails when the file does not open, and when the file of the thread is not there", async () => {
    await expect(openLogThread({ path: join(newFile(), "no", "folder.db"), catalog: [ENTRY], now: () => START, worker: WORKER })).rejects.toThrow();
    // The source folder has no log-worker.js. Only the built package has it beside thread.js
    await expect(openLogThread({ path: newFile(), catalog: [ENTRY], now: () => START })).rejects.toThrow(/log-worker/u);
  });

  it("finds the file of the thread in the built package", async () => {
    const built = (await import(new URL("../dist/thread.js", import.meta.url).href)) as { readonly openLogThread: typeof openLogThread };
    const log = await built.openLogThread({ path: newFile(), catalog: [ENTRY], now: () => START });
    expect(await log.append([doc(1)], SITE)).toMatchObject([{ kind: "added" }]);
    await log.close();
  });
});

describe("the two sides of a log in a thread", () => {
  it("gives each function of the log", async () => {
    const log = await nearLog();
    await log.append([doc(1), doc(2)], SITE);
    const head = await log.head();
    expect(await log.ack("reader", head)).toMatchObject({ tag: "ok", value: { consumer: "reader", lag: 0 } });
    expect(await log.positions()).toHaveLength(1);
    expect(await log.position("reader")).toMatchObject({ cursor: head });
    expect(await log.position("stranger")).toBeUndefined();
    expect(await log.get(doc(1).id)).toMatchObject({ id: doc(1).id });
    await log.deadLetters.add("consumer", "reader", { id: doc(1).id, error: "it failed" });
    expect(await log.deadLetters.list({ kind: "consumer" })).toMatchObject([{ actor: "reader" }]);
    expect(await log.deadLetters.requestRetry("reader", doc(1).id)).toBe(true);
    expect(await log.deadLetters.remove("consumer", "reader", doc(1).id)).toBe(true);
    expect(await log.redact(doc(1).id, "a request")).toBeDefined();
    expect(await log.prunes()).toEqual([]);
  });

  it("sweeps and archives the old events, and the sweep loop takes the log", async () => {
    let now = START;
    const sweeping = await nearLog({ catalog: [SHORT_ENTRY], now: () => now });
    // The sweep keeps the last event of the log
    await sweeping.append([doc(1), doc(2), doc(3)], SITE);
    now += 3 * DAY_MS;
    expect(await sweeping.sweep({ limit: 1 })).toMatchObject({ records: [{ count: 1 }], more: true });
    expect(await idsOf(sweeping)).toEqual([doc(2).id, doc(3).id]);
    const timer = fakeClock();
    const loop = sweepLoop(sweeping, { clock: timer });
    loop.start();
    await timer.advance(2 * DAY_MS);
    await loop.stop();
    expect(await idsOf(sweeping)).toEqual([doc(3).id]);
    const archive = { ...ENTRY, options: { retention: { option: "archive", params: { days: 1 } } } } as typeof ENTRY;
    now = START;
    const archiving = await nearLog({ catalog: [archive], now: () => now });
    await archiving.append([doc(1), doc(2)], SITE);
    now += 3 * DAY_MS;
    const blobs: Uint8Array[] = [];
    await archiveStep(archiving, { put: async (bytes) => `blob-${String(blobs.push(bytes))}` });
    expect(blobs).toHaveLength(1);
    expect(await idsOf(archiving)).toEqual([doc(2).id]);
  });

  it("asks the functions of the caller: the access rule, the budget and the ring", async () => {
    const onAppend = vi.fn();
    const dailyBytes = vi.fn(() => 10_000);
    const log = await nearLog({ dailyBytes, onAppend });
    const canWrite = vi.fn((workspace: string) => workspace === "example");
    const kinds = (await log.append([doc(1), doc(2, { workspace: "closed" }), "no event"], { ...SITE, canWrite })).map((one) => one.kind);
    expect(kinds[0]).toBe("added");
    expect(kinds.slice(1)).not.toContain("added");
    expect(canWrite.mock.calls).toEqual([["example"], ["closed"]]);
    expect(dailyBytes).toHaveBeenCalledWith("site");
    expect(onAppend).toHaveBeenCalledTimes(1);
    // An append that adds nothing does not ring
    await log.append([doc(1)], SITE);
    expect(onAppend).toHaveBeenCalledTimes(1);
    dailyBytes.mockReturnValue(1);
    expect((await log.append([doc(3)], SITE))[0]!.kind).not.toBe("added");
  });

  it("keeps the class name and the codes of an error, and the log stays open", async () => {
    const path = newFile();
    const log = await nearLog({ path });
    await expect(log.ack("Bad Id", await log.head())).rejects.toMatchObject({ name: "RangeError", message: "The consumer id Bad Id is not valid." });
    const other = openDatabase(path);
    other.exec("DROP TABLE events_consumers");
    const refused = await Promise.resolve(log.ack("reader", await log.head())).catch((error: unknown) => error);
    other.close();
    expect(refused).toBeInstanceOf(Error);
    // The codes are the ones of `node:sqlite`: a caller tells the kind of a fault from them
    expect(refused).toMatchObject({ code: "ERR_SQLITE_ERROR", errcode: 1 });
    expect(await idsOf(log)).toEqual([]);
  });

  it("refuses a value that a message cannot hold, and serves the next call", async () => {
    const log = await nearLog();
    await expect(log.append([{ ...doc(1), data: { run: () => undefined } }], SITE)).rejects.toThrow();
    expect(await log.append([doc(1)], SITE)).toMatchObject([{ kind: "added" }]);
  });

  it("ends each waiting call and each later call when the thread ends", async () => {
    const listeners = new Map<string, (value: unknown) => void>();
    const sent: { readonly n: number }[] = [];
    const thread = { on: (event: string, listener: (value: unknown) => void) => listeners.set(event, listener), postMessage: (message: { n: number }) => sent.push(message), ref: vi.fn(), unref: vi.fn(), terminate: vi.fn() };
    const opening = connectLog(thread as unknown as LogThreadHandle, { now: () => START });
    listeners.get("message")!({ n: 1, value: "the-log" });
    const log = await opening;
    expect(thread.unref).toHaveBeenCalledTimes(1);
    const thrown = log.head();
    listeners.get("message")!({ n: 2, error: new Error("it failed"), fields: { name: "FollowError" } });
    await expect(thrown).rejects.toMatchObject({ name: "FollowError", message: "it failed" });
    const waiting = log.head();
    listeners.get("exit")!(1);
    await expect(waiting).rejects.toThrow("The thread of the log ended.");
    await expect(log.head()).rejects.toThrow("The thread of the log ended.");
    // An answer after the end changes nothing
    listeners.get("message")!({ n: 3, value: "late" });
    listeners.get("message")!({ n: 3, error: new Error("late"), fields: { name: "Error" } });
    listeners.get("error")!(new Error("a second failure"));
    await expect(log.head()).rejects.toThrow("The thread of the log ended.");
    await log.close();
    expect(sent).toHaveLength(3);
  });

  it("closes after the calls before it, one time, and refuses each later call", async () => {
    const log = await nearLog();
    const append = log.append([doc(1)], SITE);
    await Promise.all([log.close(), log.close()]);
    expect(await append).toMatchObject([{ kind: "added" }]);
    await expect(log.head()).rejects.toThrow("The log is closed.");
  });

  it("records the span and the point of an operation in the trace of the caller", async () => {
    const capture = startSdk();
    const log = await nearLog();
    await trace.getTracer("test").startActiveSpan("request", async (span) => {
      await log.append([doc(1)], SITE);
      span.end();
    });
    await log.close();
    await expect(log.append([doc(2)], SITE)).rejects.toThrow("The log is closed.");
    const spans = await capture.spans();
    const request = spans.find((span) => span.name === "request")!;
    const appends = spans.filter((span) => span.name === "eventlog.append" && span.parentSpanContext?.spanId === request.spanContext().spanId);
    expect(appends).toHaveLength(1);
  });

  it("starts with the port and the data of its thread", async () => {
    const parentPort = { on: vi.fn(), postMessage: vi.fn() };
    vi.doMock("node:worker_threads", () => ({ parentPort, workerData: { path: newFile(), catalog: [ENTRY] } }));
    stops.push(() => vi.doUnmock("node:worker_threads"));
    await import("./log-worker.js");
    expect(parentPort.on).toHaveBeenCalledWith("message", expect.any(Function));
    const serve = parentPort.on.mock.calls[0]![1] as (call: unknown) => void;
    serve({ n: 1, time: START, name: "close", args: [] });
    expect(parentPort.postMessage).toHaveBeenCalledWith({ n: 1, value: undefined });
  });
});

describe("openEventlogThreadHost", () => {
  it("gives the procedures of a host, with the ring of the doorbell on an append", async () => {
    const onAppend = vi.fn();
    const host = await openEventlogThreadHost({ path: newFile(), catalog: [ENTRY], now: () => START, worker: WORKER, onAppend, callerOf: () => ({ readable: "all", appender: SITE, admin: true }) });
    stops.push(() => host.log.close());
    await host.log.append([doc(1)], SITE);
    expect(host.doorbell.count()).toBe(1);
    expect(onAppend).toHaveBeenCalledTimes(1);
    expect(host.module.procedures).toEqual(host.procedures);
    expect(host.procedures.length).toBeGreaterThan(5);
  });
});
