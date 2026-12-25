import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "@mark1russell7/sqlite";
import type { Result } from "@mark1russell7/optional";
import { afterEach, describe, expect, it } from "vitest";
import {
  CURSOR_UNKNOWN,
  MAX_APPEND_EVENTS,
  buildEvent,
  decodeCatalogEntry,
  decodeCursor,
  encodeCursor,
  openLog,
  type AppendResult,
  type Appender,
  type EventEnvelope,
  type EventTypeEntry,
  type Log,
  type LogOptions,
} from "./index.js";
import { ENTRY, FACT, entryInput, valueOf } from "../test/samples.js";

/** The clock of the tests: one minute after the time of the sample fact. */
const NOW: number = Date.parse("2026-03-04T05:07:07.089Z");

const SITE: Appender = { producer: "site", authtype: "service", authid: "site" };

/** This function gives the value of a good result of the log. It throws on an error. */
function okOf<T>(result: Result<T, unknown>): T {
  if (result.tag === "err") throw new Error(`an error where the test expects a value: ${String(result.error)}`);
  return result.value;
}

/** A second catalog entry: its data has a title of text. */
const NOTE_ENTRY: EventTypeEntry = valueOf(
  decodeCatalogEntry({
    ...entryInput(),
    type: "note.added",
    key: ["data.id"],
    versions: [{ version: 1, schema: { type: "object", required: ["id"], properties: { title: { type: "string" } } }, started: "2026-01-02" }],
  }),
);

const open: DatabaseSync[] = [];
afterEach(() => {
  for (const db of open.splice(0)) db.close();
});

/** This function opens a log on a new database in memory, or on a database of the caller. */
function makeLog(options: Partial<LogOptions> = {}): { log: Log; db: DatabaseSync } {
  const db = (options.db as DatabaseSync | undefined) ?? openDatabase(":memory:");
  if (options.db === undefined) open.push(db);
  return { log: openLog({ db, catalog: [ENTRY, NOTE_ENTRY], now: () => NOW, ...options }), db };
}

/** This function gives a document event with a number, in a workspace. */
function doc(n: number, workspace = "example", title = "Notes"): EventEnvelope {
  return valueOf(buildEvent(ENTRY, { ...FACT, workspace, subject: `document/${String(n)}`, data: { id: String(n), version: 1, title } }));
}

/** This function gives a note event. */
function note(n: number, title: unknown = "A note"): EventEnvelope {
  return valueOf(buildEvent(NOTE_ENTRY, { source: "/example/site", schemaversion: 1, time: FACT.time, workspace: "example", data: { id: String(n), title: title as string } }));
}

/** This function gives the kinds of the results of an append. */
function kinds(results: readonly AppendResult[]): string[] {
  return results.map((result) => (result.kind === "refused" ? `refused:${result.code}` : result.kind));
}

describe("the append of the log", () => {
  it("adds an event, gives a duplicate for the same event, and a conflict for another event with its id", () => {
    const { log } = makeLog();
    const first = log.append([doc(1)], SITE);
    expect(first).toEqual([{ kind: "added", id: doc(1).id, partition: "example", sequence: "0000000000000001" }]);
    expect(kinds(log.append([doc(1)], SITE))).toEqual(["duplicate"]);
    expect(kinds(log.append([doc(1, "example", "Another title")], SITE))).toEqual(["conflict"]);
    expect(log.append([doc(2)], SITE)[0]).toMatchObject({ kind: "added", sequence: "0000000000000002" });
  });

  it("sets the time of the append and the actor, and a read sets the position", () => {
    const { log } = makeLog();
    log.append([doc(1)], SITE);
    const page = okOf(log.read({ topic: { types: ["*"] }, readable: "all" }));
    expect(page.events).toEqual([{ ...doc(1), authtype: "service", authid: "site", recordedtime: new Date(NOW).toISOString(), sequence: "0000000000000001" }]);
  });

  it("refuses each event for its first problem, and writes the other events of the call", () => {
    const { log } = makeLog({ dailyBytes: () => 100_000 });
    const results = log.append(
      [
        { ...doc(1), sequence: "0000000000000009" },
        { ...doc(2), recordedtime: FACT.time },
        { ...doc(3), authid: "someone" },
        valueOf(buildEvent(ENTRY, { ...FACT, time: new Date(NOW + 300_001).toISOString(), data: { id: "4", version: 1 } })),
        { ...doc(5), type: "other.changed" },
        doc(6),
        note(7, 5),
        42,
      ],
      SITE,
    );
    expect(kinds(results)).toEqual(["refused:LOG_FIELD", "refused:LOG_FIELD", "refused:LOG_FIELD", "refused:INVALID", "refused:TYPE_UNKNOWN", "added", "refused:DATA_SCHEMA", "refused:INVALID"]);
    expect(results[0]).toMatchObject({ id: doc(1).id, problem: { path: ["sequence"] } });
    expect(results[6]).toMatchObject({ problem: { path: ["data", "title"] } });
    expect(log.read({ topic: { types: ["*"] }, readable: "all" })).toMatchObject({ tag: "ok", value: { events: [{ id: doc(6).id }] } });
  });

  it("refuses an event of another producer, and a workspace that the access rule refuses", () => {
    const { log } = makeLog();
    expect(kinds(log.append([doc(1)], { ...SITE, producer: "reconciler" }))).toEqual(["refused:TYPE_MISMATCH"]);
    expect(kinds(log.append([doc(1)], { ...SITE, producer: "stranger" }))).toEqual(["refused:TYPE_MISMATCH"]);
    const rule: Appender = { ...SITE, canWrite: (workspace) => workspace === "example" };
    expect(kinds(log.append([doc(2, "example"), doc(3, "private")], rule))).toEqual(["added", "refused:WORKSPACE_DENIED"]);
  });

  it("keeps the daily byte budget of each producer, and starts a new budget on the next day", () => {
    let now = NOW;
    const db = openDatabase(":memory:");
    open.push(db);
    const size = new TextEncoder().encode(JSON.stringify(doc(1))).length;
    const { log } = makeLog({ db, now: () => now, dailyBytes: () => size * 3 });
    expect(kinds(log.append([doc(1), doc(2), doc(3), doc(4)], SITE))).toEqual(["added", "added", "refused:BUDGET", "refused:BUDGET"]);
    // A duplicate costs nothing.
    expect(kinds(log.append([doc(1)], SITE))).toEqual(["duplicate"]);
    now += 24 * 60 * 60 * 1000;
    expect(kinds(log.append([doc(3)], SITE))).toEqual(["added"]);
  });

  it("counts the budget in UTF-8 bytes, not in the characters of the text", () => {
    // Each cat is 2 characters of a JavaScript string and 4 bytes of UTF-8, so the title adds 400 characters and 800 bytes.
    const event = doc(1, "example", "\u{1F408}".repeat(200));
    const characters = JSON.stringify(event).length;
    // The log adds its own fields to the event: less than 300 characters.
    const full = makeLog({ dailyBytes: () => characters + 300 });
    expect(kinds(full.log.append([event], SITE))).toEqual(["refused:BUDGET"]);
    const wide = makeLog({ dailyBytes: () => characters + 400 + 300 });
    expect(kinds(wide.log.append([event], SITE))).toEqual(["added"]);
  });

  it("refuses more than the highest count of events, and a producer id that is not valid", () => {
    const { log } = makeLog();
    expect(() => log.append(Array.from({ length: MAX_APPEND_EVENTS + 1 }, () => doc(1)), SITE)).toThrow(RangeError);
    expect(() => log.append([doc(1)], { ...SITE, producer: "Bad Id" })).toThrow(RangeError);
  });

  it("refuses a catalog with a type two times, or a table name that is not valid", () => {
    expect(() => makeLog({ catalog: [ENTRY, ENTRY] })).toThrow(/two times/u);
    expect(() => makeLog({ table: "Events; DROP" })).toThrow(/table name/u);
  });

  it("refuses a catalog with a schema that the checker does not support", () => {
    const bad = { ...NOTE_ENTRY, versions: [{ ...NOTE_ENTRY.versions[0]!, schema: { type: 5 } }] } as EventTypeEntry;
    expect(() => makeLog({ catalog: [ENTRY, bad] })).toThrow(/is not valid/u);
  });

  it("refuses a field of the log with no id, when the event has no text id", () => {
    const { log } = makeLog();
    expect(log.append([{ sequence: "1" }], SITE)).toEqual([expect.objectContaining({ kind: "refused", code: "LOG_FIELD" })]);
    expect(log.append([{ sequence: "1" }], SITE)[0]).not.toHaveProperty("id");
  });
});

describe("the stored rows of the log", () => {
  /** This function appends one event, changes its stored body, and gives the error of a read. */
  const readAfter = (change: (body: Record<string, unknown>) => unknown): (() => unknown) => {
    const { log, db } = makeLog();
    log.append([doc(1)], SITE);
    const row = db.prepare("SELECT body FROM events WHERE seq = 1").get() as { body: string };
    db.prepare("UPDATE events SET body = ? WHERE seq = 1").run(JSON.stringify(change(JSON.parse(row.body) as Record<string, unknown>)));
    return () => log.read({ topic: { types: ["*"] }, readable: "all" });
  };

  it("throws on a stored row that is not a stored event, so the bad row does not pass as an event", () => {
    expect(readAfter(() => [1])).toThrow(/is a record/u);
    expect(readAfter((body) => ({ ...body, event: { ...(body["event"] as object), id: 5 } }))).toThrow(/bad field:/u);
    expect(readAfter((body) => ({ ...body, bytes: "12" }))).toThrow(/bad field of the log/u);
    expect(readAfter((body) => ({ ...body, id: "another" }))).toThrow(/does not agree/u);
  });
});

describe("the read of the log", () => {
  it("reads a topic by type, prefix, workspace and subject", () => {
    const { log } = makeLog();
    log.append([doc(1, "a"), doc(2, "b"), note(3), doc(4, "a")], SITE);
    const ids = (topic: Parameters<Log["read"]>[0]["topic"], readable: readonly string[] | "all" = "all"): string[] =>
      okOf(log.read({ topic, readable })).events.map((event) => event.subject ?? event.id);
    expect(ids({ types: ["*"] })).toEqual(["document/1", "document/2", note(3).id, "document/4"]);
    expect(ids({ types: ["document.*"] })).toEqual(["document/1", "document/2", "document/4"]);
    expect(ids({ types: ["note.added"] })).toEqual([note(3).id]);
    expect(ids({ types: ["docu*"] })).toEqual([]);
    expect(ids({ types: [] })).toEqual([]);
    expect(ids({ types: ["*"], workspaces: ["a"] })).toEqual(["document/1", "document/4"]);
    expect(ids({ types: ["*"] }, ["b"])).toEqual(["document/2"]);
    expect(ids({ types: ["*"], workspaces: ["a"] }, ["b"])).toEqual([]);
    expect(ids({ types: ["*"], subjectPrefix: "document/4" })).toEqual(["document/4"]);
  });

  it("reads in pages, and a short page gives the cursor of the head", () => {
    const { log } = makeLog();
    log.append([1, 2, 3, 4, 5].map((n) => doc(n, n % 2 === 0 ? "even" : "odd")), SITE);
    const first = okOf(log.read({ topic: { types: ["*"], workspaces: ["odd"] }, limit: 2, readable: "all" }));
    expect(first.events.map((event) => event.sequence)).toEqual(["0000000000000001", "0000000000000003"]);
    expect(decodeCursor(first.next)?.position).toBe(3);
    const second = okOf(log.read({ topic: { types: ["*"], workspaces: ["odd"] }, cursor: first.next, limit: 2, readable: "all" }));
    expect(second.events.map((event) => event.sequence)).toEqual(["0000000000000005"]);
    expect(second.next).toBe(log.head());
    const empty = okOf(log.read({ topic: { types: ["*"], workspaces: ["none"] }, readable: "all" }));
    expect(empty).toEqual({ events: [], next: log.head(), head: log.head() });
  });

  it("gives CURSOR_UNKNOWN for a cursor of another log, a position after the head, or a bad text", () => {
    const { log } = makeLog();
    const { log: other } = makeLog();
    log.append([doc(1)], SITE);
    for (const cursor of [other.head(), encodeCursor({ log: log.id, position: 2 }), "abc", "", `${log.head()}=`]) {
      expect(log.read({ topic: { types: ["*"] }, cursor, readable: "all" })).toEqual({ tag: "err", error: CURSOR_UNKNOWN });
    }
    expect(other.id).not.toBe(log.id);
  });
});

describe("the consumers of the log", () => {
  it("keeps the highest position of a consumer, with its lag", () => {
    const { log } = makeLog();
    log.append([doc(1), doc(2), doc(3)], SITE);
    const second = encodeCursor({ log: log.id, position: 2 });
    expect(okOf(log.ack("indexer", second))).toMatchObject({ consumer: "indexer", position: 2, lag: 1, cursor: second });
    expect(okOf(log.ack("indexer", encodeCursor({ log: log.id, position: 1 })))).toMatchObject({ position: 2 });
    log.ack("mailer", log.head());
    expect(log.positions().map((one) => [one.consumer, one.position, one.lag])).toEqual([
      ["indexer", 2, 1],
      ["mailer", 3, 0],
    ]);
    expect(log.ack("indexer", "bad")).toEqual({ tag: "err", error: CURSOR_UNKNOWN });
    expect(() => log.ack("Bad Id", log.head())).toThrow(RangeError);
  });

  it("acks in the transaction of the consumer with a savepoint, so a rollback undoes the ack and the events", () => {
    const db = openDatabase(":memory:");
    open.push(db);
    const { log } = makeLog({ db, nested: "savepoint" });
    log.append([doc(1)], SITE);
    db.exec("BEGIN");
    log.append([doc(2)], SITE);
    log.ack("indexer", log.head());
    db.exec("ROLLBACK");
    expect(log.positions()).toEqual([]);
    expect(okOf(log.read({ topic: { types: ["*"] }, readable: "all" })).events.map((event) => event.id)).toEqual([doc(1).id]);
  });

  it("keeps its id, its events and its consumers when it opens again", () => {
    const db = openDatabase(":memory:");
    open.push(db);
    const { log } = makeLog({ db });
    log.append([doc(1)], SITE);
    log.ack("indexer", log.head());
    const again = openLog({ db, catalog: [ENTRY], now: () => NOW, newLogId: () => "another" });
    expect(again.id).toBe(log.id);
    expect(again.head()).toBe(log.head());
    expect(again.positions()).toEqual(log.positions());
  });
});

describe("the cursor", () => {
  it("has one text for each position, and refuses another text", () => {
    const text = encodeCursor({ log: "log-1", position: 7 });
    expect(decodeCursor(text)).toEqual({ log: "log-1", position: 7 });
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/u);
    // A cursor text has no padding, so each bad JSON text drops its padding. Thus the test reaches the check of each field.
    const text64 = (json: string): string => btoa(json).replaceAll("=", "");
    const jsons = [JSON.stringify({ position: 7, log: "log-1" }), "[]", "{bad", '{"log":"","position":1}', '{"log":5,"position":1}', '{"log":"a","position":-1}', '{"log":"a","position":1.5}', '{"log":"a","position":"1"}', '{"log":"a","position":1,"x":1}'];
    for (const bad of [...jsons.map(text64), "A", "%%", 7]) {
      expect(decodeCursor(bad)).toBeUndefined();
    }
  });
});
