/**
 * The tests of the follow of a live query on the log. A resume after a restart of the host gives only the changes. A
 * cursor that the log does not know gives a reset. A reader gets no event of a workspace that it cannot read.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "@mark1russell7/sqlite";
import { captureTelemetry, type TelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterEach, describe, expect, it } from "vitest";
import {
  CURSOR_UNKNOWN,
  DOCUMENT_CHANGED,
  EVENTLOG_ATTRIBUTES,
  FOLLOW_DURATION,
  FOLLOW_FAILURE_EVENT,
  FOLLOW_SPAN,
  buildEvent,
  changedRows,
  documentChangedEntry,
  documentChangedFact,
  encodeCursor,
  followBackendStep,
  followStep,
  openLog,
  type Appender,
  type DocumentWrite,
  type EventEnvelope,
  type FollowStep,
  type Log,
} from "./index.js";
import { valueOf } from "../test/samples.js";

/** The clock of the tests. */
const NOW: number = Date.parse("2026-12-19T10:00:00.000Z");

const SITE: Appender = { producer: "site", authtype: "service", authid: "site" };

const ENTRY = documentChangedEntry({ producers: [{ id: "site", sources: ["/example/site"] }], started: "2026-12-19" });

const TYPES = { types: [DOCUMENT_CHANGED] };

const stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function makes a new folder for the file of a log. The test removes it at its end. */
function folder(): string {
  const path = mkdtempSync(join(tmpdir(), "eventlog-follow-"));
  stops.push(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

/** This function opens the log of a file, as a start of the host does. */
function start(file: string): { log: Log; db: DatabaseSync } {
  const db = openDatabase(file);
  return { log: openLog({ db, catalog: [ENTRY], now: () => NOW }), db };
}

/** This function gives the event of one write of a document. */
function changed(write: DocumentWrite, workspace = "alpha", time = "2026-12-19T09:00:00.000Z"): EventEnvelope {
  return valueOf(buildEvent(ENTRY, documentChangedFact(write, { source: "/example/site", workspace, time })));
}

/** This function appends events and expects that the log adds each of them. */
function append(log: Log, ...events: EventEnvelope[]): void {
  expect(log.append(events, SITE).map((result) => result.kind)).toEqual(events.map(() => "added"));
}

/** This function gives the events of a step, and fails the test on a reset. */
function eventsOf(step: FollowStep): Extract<FollowStep, { kind: "events" }> {
  if (step.kind !== "events") throw new Error(`a reset where the test expects events: ${JSON.stringify(step)}`);
  return step;
}

describe("followStep", () => {
  it("resumes after a restart of the host with only the second change, not a snapshot", () => {
    const file = join(folder(), "events.db");
    const first = start(file);
    append(first.log, changed({ table: "asks", id: "a1", after: { status: "open", title: "One" } }));
    // The client takes its snapshot and keeps the head of the log as its cursor.
    const cursor = first.log.head();
    first.db.close();

    // The host starts again, and a second write comes.
    const second = start(file);
    stops.push(() => second.db.close());
    expect(second.log.id).toBe(first.log.id);
    append(second.log, changed({ table: "asks", id: "a2", after: { status: "open", title: "Two" } }, "alpha", "2026-12-19T09:01:00.000Z"));

    const step = eventsOf(followStep(second.log, { topic: TYPES, cursor, readable: "all" }));
    expect(step.events.map((event) => event.subject)).toEqual(["asks/a2"]);
    expect(step.caughtUp).toBe(true);
    expect(step.cursor).toBe(second.log.head());
    expect(changedRows(step.events, "asks")).toEqual([
      { table: "asks", id: "a2", fields: ["status", "title"], removed: false, workspace: "alpha", sequence: "0000000000000002" },
    ]);

    // The next step from the new cursor has no event.
    expect(followStep(second.log, { topic: TYPES, cursor: step.cursor, readable: "all" })).toEqual({ kind: "events", events: [], cursor: step.cursor, caughtUp: true });
  });

  it("gives a reset with the head for a cursor of another log", () => {
    const old = start(join(folder(), "events.db"));
    stops.push(() => old.db.close());
    append(old.log, changed({ table: "asks", id: "a1", after: { status: "open" } }));
    const cursor = old.log.head();

    // The file is lost, and the host makes a new log.
    const fresh = start(join(folder(), "events.db"));
    stops.push(() => fresh.db.close());
    append(fresh.log, changed({ table: "asks", id: "a2", after: { status: "open" } }));
    expect(followStep(fresh.log, { topic: TYPES, cursor, readable: "all" })).toEqual({ kind: "reset", reason: CURSOR_UNKNOWN, head: fresh.log.head() });
  });

  it("gives a reset for a cursor after the head, as after a restore of an old backup", () => {
    const { log, db } = start(":memory:");
    stops.push(() => db.close());
    append(log, changed({ table: "asks", id: "a1", after: { status: "open" } }));
    const ahead = encodeCursor({ log: log.id, position: 9 });
    expect(followStep(log, { topic: TYPES, cursor: ahead, readable: "all" })).toEqual({ kind: "reset", reason: CURSOR_UNKNOWN, head: log.head() });
    expect(followStep(log, { topic: TYPES, cursor: "not a cursor", readable: "all" }).kind).toBe("reset");
  });

  it("gives a reader no event of a workspace that it cannot read", () => {
    const { log, db } = start(":memory:");
    stops.push(() => db.close());
    const start0 = log.head();
    append(
      log,
      changed({ table: "asks", id: "a1", after: { status: "open" } }, "alpha"),
      changed({ table: "asks", id: "b1", after: { status: "open" } }, "beta"),
      changed({ table: "asks", id: "a2", after: { status: "open" } }, "alpha", "2026-12-19T09:02:00.000Z"),
    );

    const guest = eventsOf(followStep(log, { topic: TYPES, cursor: start0, readable: ["alpha"] }));
    expect(guest.events.map((event) => event.workspace)).toEqual(["alpha", "alpha"]);
    expect(guest.caughtUp).toBe(true);

    // A topic that names the other workspace gives no event of it.
    const asked = eventsOf(followStep(log, { topic: { ...TYPES, workspaces: ["beta"] }, cursor: start0, readable: ["alpha"] }));
    expect(asked.events).toEqual([]);

    const owner = eventsOf(followStep(log, { topic: TYPES, cursor: start0, readable: "all" }));
    expect(owner.events.map((event) => event.subject)).toEqual(["asks/a1", "asks/b1", "asks/a2"]);
  });

  it("reads one page at a time, and tells when it is caught up", () => {
    const { log, db } = start(":memory:");
    stops.push(() => db.close());
    const from = log.head();
    append(
      log,
      ...[1, 2, 3].map((n) => changed({ table: "asks", id: `a${String(n)}`, after: { n } }, "alpha", `2026-12-19T09:0${String(n)}:00.000Z`)),
    );
    const one = eventsOf(followStep(log, { topic: TYPES, cursor: from, readable: "all", limit: 2 }));
    expect(one.events).toHaveLength(2);
    expect(one.caughtUp).toBe(false);
    const two = eventsOf(followStep(log, { topic: TYPES, cursor: one.cursor, readable: "all", limit: 2 }));
    expect(two.events.map((event) => event.subject)).toEqual(["asks/a3"]);
    expect(two.caughtUp).toBe(true);
  });
});

describe("followBackendStep", () => {
  /** This function gives a log that answers each read with a promise, as a broker does. */
  const remote = (log: Log): Parameters<typeof followBackendStep>[0] => ({ read: async (request) => log.read(request), head: async () => log.head() });

  it("gives the step of followStep for events, for a topic with no event and for each reset", async () => {
    const { log, db } = start(":memory:");
    stops.push(() => db.close());
    append(log, changed({ table: "asks", id: "a1", after: { status: "open" } }), changed({ table: "asks", id: "b1", after: { status: "open" } }, "beta"));
    const zero = encodeCursor({ log: log.id, position: 0 });
    const requests = [
      { topic: TYPES, cursor: zero, readable: "all" as const },
      { topic: TYPES, cursor: zero, readable: ["beta"] },
      { topic: TYPES, cursor: zero, readable: "all" as const, limit: 1 },
      { topic: TYPES, cursor: log.head(), readable: "all" as const },
      { topic: TYPES, cursor: "not a cursor", readable: "all" as const },
      { topic: TYPES, cursor: encodeCursor({ log: log.id, position: 9 }), readable: "all" as const },
    ];
    const steps = await Promise.all(requests.map((request) => followBackendStep(remote(log), request)));
    expect(steps).toEqual(requests.map((request) => followStep(log, request)));
    expect(steps.map((step) => (step.kind === "events" ? step.events.length : step.reason))).toEqual([2, 1, 1, 0, CURSOR_UNKNOWN, CURSOR_UNKNOWN]);
  });
});

describe("the telemetry of followStep", () => {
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

  it("gives one span and one point for each step, with the outcome and no workspace", async () => {
    const capture = startSdk();
    const { log, db } = start(":memory:");
    stops.push(() => db.close());
    append(log, changed({ table: "asks", id: "a1", after: { status: "open" } }));
    followStep(log, { topic: TYPES, cursor: encodeCursor({ log: log.id, position: 0 }), readable: ["alpha"] });
    followStep(log, { topic: TYPES, cursor: "not a cursor", readable: ["alpha"] });

    const spans = (await capture.spans()).filter((span) => span.name === FOLLOW_SPAN);
    expect(spans.map((span) => span.attributes)).toEqual([
      { [EVENTLOG_ATTRIBUTES.outcome]: "events", [EVENTLOG_ATTRIBUTES.events]: 1, [EVENTLOG_ATTRIBUTES.caughtUp]: true },
      { [EVENTLOG_ATTRIBUTES.outcome]: "reset" },
    ]);
    const points = (await capture.metricPoints()).filter((point) => point.name === FOLLOW_DURATION);
    expect(points.map((point) => point.attributes[EVENTLOG_ATTRIBUTES.outcome]).sort()).toEqual(["events", "reset"]);
  });

  it("gives an error span and a log record with the trace link for a failed step", async () => {
    const capture = startSdk();
    const { log, db } = start(":memory:");
    db.close();
    expect(() => followStep(log, { topic: TYPES, cursor: encodeCursor({ log: log.id, position: 0 }), readable: "all" })).toThrow();

    const [span] = (await capture.spans()).filter((one) => one.name === FOLLOW_SPAN);
    expect(span?.status.code).toBe(2);
    expect(span?.attributes[EVENTLOG_ATTRIBUTES.outcome]).toBe("error");
    const records = (await capture.logRecords()).filter((record) => record.eventName === FOLLOW_FAILURE_EVENT);
    expect(records).toHaveLength(1);
    expect(records[0]?.spanContext?.traceId).toBe(span?.spanContext().traceId);
  });

  it("gives the same signals for a step over a broker, also when the broker is away", async () => {
    const capture = startSdk();
    const { log, db } = start(":memory:");
    stops.push(() => db.close());
    append(log, changed({ table: "asks", id: "a1", after: { status: "open" } }));
    const request = { topic: TYPES, cursor: encodeCursor({ log: log.id, position: 0 }), readable: "all" as const };
    await followBackendStep({ read: async (input) => log.read(input), head: async () => log.head() }, request);
    const away = { read: () => Promise.reject(new TypeError("a private address")), head: async () => log.head() };
    await expect(followBackendStep(away, request)).rejects.toThrow("a private address");

    const spans = (await capture.spans()).filter((span) => span.name === FOLLOW_SPAN);
    expect(spans.map((span) => span.attributes)).toEqual([
      { [EVENTLOG_ATTRIBUTES.outcome]: "events", [EVENTLOG_ATTRIBUTES.events]: 1, [EVENTLOG_ATTRIBUTES.caughtUp]: true },
      { [EVENTLOG_ATTRIBUTES.outcome]: "error", [EVENTLOG_ATTRIBUTES.errorType]: "TypeError" },
    ]);
    const points = (await capture.metricPoints()).filter((point) => point.name === FOLLOW_DURATION);
    expect(points.map((point) => point.attributes[EVENTLOG_ATTRIBUTES.outcome]).sort()).toEqual(["error", "events"]);
    const records = (await capture.logRecords()).filter((record) => record.eventName === FOLLOW_FAILURE_EVENT);
    expect(records.map((record) => record.spanContext?.traceId)).toEqual([spans[1]?.spanContext().traceId]);
    expect(JSON.stringify(records.map((record) => [record.body, record.attributes]))).not.toContain("private");
  });

  it("gives the type of a thrown value that is not an error, and no text of it", async () => {
    const capture = startSdk();
    const { log, db } = start(":memory:");
    stops.push(() => db.close());
    const broken: Log = {
      ...log,
      read: () => {
        throw "a private text";
      },
    };
    expect(() => followStep(broken, { topic: TYPES, cursor: log.head(), readable: "all" })).toThrow("a private text");

    const [span] = (await capture.spans()).filter((one) => one.name === FOLLOW_SPAN);
    expect(span?.attributes).toEqual({ [EVENTLOG_ATTRIBUTES.outcome]: "error", [EVENTLOG_ATTRIBUTES.errorType]: "string" });
    const records = (await capture.logRecords()).filter((record) => record.eventName === FOLLOW_FAILURE_EVENT);
    expect(records.map((record) => record.attributes)).toEqual([{ [EVENTLOG_ATTRIBUTES.errorType]: "string" }]);
    expect(JSON.stringify([span?.attributes, span?.status, records[0]?.body, records[0]?.attributes])).not.toContain("private");
  });
});
