/**
 * The spans of the statements of a log. A connection with the trace of `@mark1russell7/sqlite/otel` gives a CLIENT span
 * to each statement, under the active span. A statement that is prepared before the SDK starts gets no span at any
 * time. Thus a log that opens before the SDK starts must prepare its statements at the call.
 */

import { openDatabase } from "@mark1russell7/sqlite";
import { sqliteTrace } from "@mark1russell7/sqlite/otel";
import { captureTelemetry, type TelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { afterEach, describe, expect, it } from "vitest";
import { openLog } from "./index.js";
import { ENTRY } from "../test/samples.js";

const stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function starts the SDK of the test: the capture, its global providers and a context manager. */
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

/** This function gives the names of the parent spans of a span, the nearest first. */
function ancestors(span: ReadableSpan, all: readonly ReadableSpan[]): string[] {
  const names: string[] = [];
  let parent = span.parentSpanContext?.spanId;
  while (parent !== undefined) {
    const found = all.find((one) => one.spanContext().spanId === parent);
    if (found === undefined) break;
    names.push(found.name);
    parent = found.parentSpanContext?.spanId;
  }
  return names;
}

describe("the spans of the statements of a log", () => {
  it("gives a span to a statement of a log that opens before the SDK starts", async () => {
    expect(trace.getTracer("test").startSpan("no SDK").isRecording()).toBe(false);
    const db = openDatabase(":memory:", { trace: sqliteTrace({ namespace: "events" }) });
    stops.push(() => db.close());
    const log = openLog({ db, catalog: [ENTRY], now: () => Date.parse("2026-03-04T05:07:07.089Z") });

    const capture = startSdk();
    trace.getTracer("test").startActiveSpan("request", (span) => {
      expect(log.positions()).toEqual([]);
      span.end();
    });

    const spans = await capture.spans();
    const statements = spans.filter((span) => span.attributes["db.system.name"] === "sqlite");
    expect(statements).toHaveLength(1);
    const [statement] = statements;
    expect(statement!.kind).toBe(SpanKind.CLIENT);
    expect(statement!.attributes).toMatchObject({ "db.namespace": "events", "db.operation.name": "SELECT", "db.collection.name": "events_consumers" });
    expect(ancestors(statement!, spans)).toEqual(["request"]);
  });
});
