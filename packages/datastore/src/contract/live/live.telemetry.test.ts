/**
 * The telemetry of the live queries, with `captureTelemetry` of rigor-testkit. A stream session is one span with a child
 * span for each message with rows. A read is one span and one duration point. Each message is a point of a counter. A
 * reader gives a log record and a point for each new session, and counts the rows that it did not apply. No signal holds
 * the id or a value of a row.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SeverityNumber, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  DATASTORE_ATTRIBUTES as A,
  DATASTORE_DURATION,
  DATASTORE_FAILURE_EVENT,
  DATASTORE_LIVE_ATTRIBUTES as L,
  DATASTORE_LIVE_FALLBACK_EVENT,
  DATASTORE_LIVE_FALLBACKS,
  DATASTORE_LIVE_MESSAGES,
  DATASTORE_LIVE_OPENINGS,
  DATASTORE_LIVE_REOPEN_EVENT,
  DATASTORE_LIVE_REOPENS,
  DATASTORE_LIVE_STALE,
  DATASTORE_SCOPE,
} from "../../telemetry.js";
import { fallbackStrategy } from "./fallback.js";
import type { LiveMessage } from "./format.js";
import { liveQueryProcedures } from "./procedures.js";
import { readLiveQuery, type LiveStrategy } from "./reader.js";
import { liveQueryRemote } from "./remote.js";
import { memoryLiveSource, type LiveSource } from "./source.js";

/** A value that must not go into the telemetry: the id and a cell of a row. */
const SECRET = "secret7f3a";

const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});

afterEach(async () => {
  await capture.reset();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

const ownSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);

/** This function reads the metrics one time, and gives a function that gives the points of one metric. */
async function readPoints() {
  const { resourceMetrics } = await capture.metricReader.collect();
  return (name: string) =>
    resourceMetrics.scopeMetrics.flatMap((scope) => scope.metrics.filter((metric) => metric.descriptor.name === name).flatMap((metric) => metric.dataPoints.map(({ attributes, value }) => ({ attributes, value }))));
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** This function gives a client in process with the procedures of one live query over a source. */
function setup(of: (source: LiveSource) => LiveSource = (source) => source) {
  const source = memoryLiveSource();
  source.write({ type: "set", id: SECRET, values: { note: SECRET } });
  const registry = createRegistry();
  for (const procedure of liveQueryProcedures({ path: ["test", "live"], sourceOf: () => of(source), beatMs: 50 })) registry.register(procedure);
  return { source, client: new Client(new LocalTransport({ registry })) };
}

describe("the telemetry of the live queries", () => {
  it("gives a stream session a span, a child span for each message with rows, and a point for each message", async () => {
    const { source, client } = setup();
    const types: string[] = [];
    for await (const message of client.stream<object, LiveMessage>({ service: "test.live", operation: "watch" }, {})) {
      types.push(message.type);
      if (message.type === "caught-up") source.write({ type: "delete", id: SECRET });
      if (message.type === "changes") break;
    }
    expect(types).toEqual(["snapshot", "caught-up", "changes"]);
    await sleep(20);
    const spans = await ownSpans();
    const session = spans.find(({ name }) => name === "datastore.live.session")!;
    expect([session.kind, session.attributes]).toEqual([SpanKind.INTERNAL, { [A.method]: "test.live.watch", [L.messages]: 3 }]);
    const sends = spans.filter(({ name }) => name === "datastore.live.send");
    expect(sends.map(({ attributes }) => attributes)).toEqual([
      { [L.type]: "snapshot", [A.rows]: 1, [L.position]: 1 },
      { [L.type]: "changes", [A.rows]: 1, [L.position]: 2 },
    ]);
    for (const send of sends) expect(send.parentSpanContext?.spanId).toBe(session.spanContext().spanId);
    const points = await readPoints();
    expect(points(DATASTORE_LIVE_MESSAGES).map(({ attributes, value }) => [attributes[L.type], attributes[L.side], value])).toEqual([
      ["snapshot", "server", 1],
      ["caught-up", "server", 1],
      ["changes", "server", 1],
    ]);
    expect(JSON.stringify(spans.map(({ attributes }) => attributes))).not.toContain(SECRET);
  });

  it("gives a session that fails a span and a log record with the class of the error, not its text", async () => {
    const { client } = setup((source) => ({ ...source, wait: () => Promise.reject(new RangeError(SECRET)) }));
    const types: string[] = [];
    await expect(
      (async () => {
        for await (const message of client.stream<object, LiveMessage>({ service: "test.live", operation: "watch" }, {})) types.push(message.type);
      })(),
    ).rejects.toThrow();
    expect(types).toEqual(["snapshot", "caught-up"]);
    const session = (await ownSpans()).find(({ name }) => name === "datastore.live.session")!;
    expect(session.status).toEqual({ code: SpanStatusCode.ERROR, message: "RangeError" });
    expect(session.attributes).toEqual({ [A.method]: "test.live.watch", [A.errorType]: "RangeError", [L.messages]: 2 });
    expect(session.events.map(({ name, attributes }) => [name, attributes])).toEqual([["exception", { "exception.type": "RangeError" }]]);
    const records = (await capture.logRecords()).filter(({ eventName }) => eventName === DATASTORE_FAILURE_EVENT);
    expect(records.map(({ severityNumber, attributes, spanContext }) => [severityNumber, attributes, spanContext?.spanId])).toEqual([
      [SeverityNumber.ERROR, { [A.method]: "test.live.watch", [A.errorType]: "RangeError" }, session.spanContext().spanId],
    ]);
    expect(JSON.stringify([session.status, session.attributes, session.events, records.map(({ body, attributes }) => [body, attributes])])).not.toContain(SECRET);
  });

  it("names an idle session in the log record of the new session", async () => {
    let opened = 0;
    const strategy: LiveStrategy = {
      name: "test",
      async *open() {
        if (++opened > 1) yield { type: "snapshot", position: 0, rows: [] };
        await new Promise(() => undefined);
      },
    };
    const reader = readLiveQuery(strategy, { idleMs: 5, retryMs: 1 });
    await reader.ready;
    reader.close();
    const records = (await capture.logRecords()).filter(({ eventName }) => eventName === DATASTORE_LIVE_REOPEN_EVENT);
    expect(records.map(({ attributes }) => attributes)).toEqual([{ [L.strategy]: "test", [L.reason]: "error", [A.errorType]: "LiveIdleError" }]);
  });

  it("gives a fallback a log record and a point for each strategy with no message, with the class of the error", async () => {
    const refused = (name: string): LiveStrategy => ({
      name,
      async *open() {
        throw new RangeError(SECRET);
      },
    });
    const poll: LiveStrategy = {
      name: "poll",
      async *open() {
        yield { type: "snapshot", position: 0, rows: [] };
        await new Promise(() => undefined);
      },
    };
    const reader = readLiveQuery(fallbackStrategy([refused("websocket"), refused("http-stream"), poll]), { retryMs: 1 });
    await reader.ready;
    reader.close();
    await expect(fallbackStrategy([refused("websocket")]).open(undefined, new AbortController().signal)[Symbol.asyncIterator]().next()).rejects.toThrow(RangeError);
    const expected = [
      { [L.strategy]: "websocket", [L.next]: "http-stream", [A.errorType]: "RangeError" },
      { [L.strategy]: "http-stream", [L.next]: "poll", [A.errorType]: "RangeError" },
      { [L.strategy]: "websocket", [L.next]: "none", [A.errorType]: "RangeError" },
    ];
    const records = (await capture.logRecords()).filter(({ eventName }) => eventName === DATASTORE_LIVE_FALLBACK_EVENT);
    expect(records.map(({ severityNumber, attributes }) => [severityNumber, attributes])).toEqual(expected.map((attributes) => [SeverityNumber.WARN, attributes]));
    const points = await readPoints();
    expect(points(DATASTORE_LIVE_FALLBACKS)).toEqual(expected.map((attributes) => ({ attributes, value: 1 })));
    expect(JSON.stringify(records.map(({ body, attributes }) => [body, attributes]))).not.toContain(SECRET);
  });

  it("gives a read a span and a duration point", async () => {
    const { client } = setup();
    const answer = await client.call<object, { messages: LiveMessage[] }>({ service: "test.live", operation: "read" }, {});
    expect(answer.messages.map(({ type }) => type)).toEqual(["snapshot", "caught-up"]);
    const read = (await ownSpans()).find(({ name }) => name === "test.live.read")!;
    expect(read.attributes).toEqual({ [A.method]: "test.live.read", [A.outcome]: "ok", [A.rows]: 1 });
    const points = await readPoints();
    expect(points(DATASTORE_DURATION).map(({ attributes }) => attributes)).toEqual([{ [A.method]: "test.live.read", [A.outcome]: "ok" }]);
  });

  it("gives a reader a log record and a point for each new session, and counts the rows that it did not apply", async () => {
    const row = { id: SECRET, version: 1, values: { note: SECRET } };
    let opened = 0;
    const strategy: LiveStrategy = {
      name: "test",
      async *open() {
        opened++;
        if (opened === 1) throw new RangeError(SECRET);
        yield { type: "snapshot", position: 1, rows: [row] };
        yield { type: "changes", from: 0, position: 1, rows: [row], out: [] };
        await new Promise(() => undefined);
      },
    };
    const reader = readLiveQuery(strategy, { retryMs: 1 });
    await reader.ready;
    // The repeated row comes after the snapshot.
    await sleep(10);
    reader.close();
    expect(reader.rows()).toEqual([row]);
    const records = (await capture.logRecords()).filter(({ eventName }) => eventName === DATASTORE_LIVE_REOPEN_EVENT);
    expect(records.map(({ severityNumber, attributes }) => [severityNumber, attributes])).toEqual([[SeverityNumber.WARN, { [L.strategy]: "test", [L.reason]: "error", [A.errorType]: "RangeError" }]]);
    const points = await readPoints();
    expect(points(DATASTORE_LIVE_REOPENS).map(({ attributes, value }) => [attributes, value])).toEqual([[{ [L.strategy]: "test", [L.reason]: "error" }, 1]]);
    expect(points(DATASTORE_LIVE_STALE).map(({ attributes, value }) => [attributes, value])).toEqual([[{ [L.strategy]: "test" }, 1]]);
    expect(JSON.stringify(records)).not.toContain(SECRET);
  });

  it("counts the starts of the sessions of a saved copy, and gives the log record of each new session", async () => {
    const row = { id: SECRET, version: 1, values: { note: SECRET } };
    let opened = 0;
    const strategy: LiveStrategy = {
      name: "test",
      async *open(since) {
        opened++;
        if (opened === 2) throw new RangeError(SECRET);
        if (since === undefined) yield { type: "snapshot", position: 1, rows: [row] };
        yield { type: "caught-up", position: 1 };
        if (since !== undefined) await new Promise(() => undefined);
      },
    };
    const remote = liveQueryRemote(strategy, { retryMs: 1 });
    // The first session ends after its start, the second one fails, and the third one starts at the saved position.
    let cursor: string | undefined;
    const pull = async (): Promise<void> => void (cursor = (await remote.getChangesSince(cursor)).version);
    remote.subscribe({ onChanges: () => undefined, onGap: () => void pull().catch(() => undefined) });
    await sleep(40);
    await remote.close();
    expect(opened).toBe(3);
    const records = (await capture.logRecords()).filter(({ eventName }) => eventName === DATASTORE_LIVE_REOPEN_EVENT);
    expect(records.map(({ severityNumber, attributes }) => [severityNumber, attributes])).toEqual([
      [SeverityNumber.INFO, { [L.strategy]: "test", [L.reason]: "end" }],
      [SeverityNumber.WARN, { [L.strategy]: "test", [L.reason]: "error", [A.errorType]: "RangeError" }],
    ]);
    const points = await readPoints();
    expect(points(DATASTORE_LIVE_OPENINGS).map(({ attributes, value }) => [attributes, value])).toEqual([
      [{ [L.strategy]: "test", [L.opening]: "snapshot" }, 1],
      [{ [L.strategy]: "test", [L.opening]: "changes" }, 1],
    ]);
    expect(JSON.stringify(records)).not.toContain(SECRET);
  });
});
