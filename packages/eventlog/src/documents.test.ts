/**
 * The tests of the event type `db.document.changed`. They examine the names of the changed fields, the catalog entry and
 * the fold of events into one change for each row.
 */

import { openDatabase } from "@mark1russell7/sqlite";
import { canonicalHash, seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  DOCUMENT_CHANGED,
  buildEvent,
  changedRows,
  decodeCatalogEntry,
  documentChangedData,
  documentChangedEntry,
  documentChangedFact,
  openLog,
  type DocumentWrite,
  type EventEnvelope,
} from "./index.js";
import { valueOf } from "../test/samples.js";

const ENTRY = documentChangedEntry({ producers: [{ id: "site", sources: ["/example/site"] }], started: "2026-12-19" });

const OPTIONS = { source: "/example/site", workspace: "alpha", time: "2026-12-19T09:00:00.000Z" };

/** This function gives the event of a write, with a sequence as a read gives it. */
function event(write: DocumentWrite, sequence: number, workspace = "alpha"): EventEnvelope {
  const built = valueOf(buildEvent(ENTRY, documentChangedFact(write, { ...OPTIONS, workspace, time: `2026-12-19T09:00:${String(sequence).padStart(2, "0")}.000Z` })));
  return { ...built, sequence: String(sequence).padStart(16, "0") };
}

describe("documentChangedData", () => {
  it("names the changed top-level fields of an update, with no value", () => {
    const data = documentChangedData({ table: "asks", id: "a1", before: { status: "open", title: "One", tags: ["x"] }, after: { status: "done", title: "One", tags: ["x"], owner: "lane" } });
    expect(data).toEqual({ table: "asks", id: "a1", fields: ["owner", "status"], removed: false, hash: canonicalHash({ status: "done", title: "One", tags: ["x"], owner: "lane" }) });
    expect(JSON.stringify(data)).not.toContain("done");
  });

  it("names each field of a new and of a removed document", () => {
    expect(documentChangedData({ table: "asks", id: "a1", after: { b: 1, a: 2 } })).toMatchObject({ fields: ["a", "b"], removed: false });
    expect(documentChangedData({ table: "asks", id: "a1", before: { b: 1, a: 2 } })).toEqual({ table: "asks", id: "a1", fields: ["a", "b"], removed: true, hash: canonicalHash(null) });
  });

  it("finds no change when only the order of the keys changes", () => {
    expect(documentChangedData({ table: "t", id: "1", before: { n: { a: 1, b: 2 } }, after: { n: { b: 2, a: 1 } } }).fields).toEqual([]);
  });

  it("names exactly the fields whose values differ", () => {
    const doc = fc.dictionary(fc.constantFrom("a", "b", "c", "d"), fc.oneof(fc.integer(), fc.string(), fc.boolean()));
    fc.assert(
      fc.property(doc, doc, (before, after) => {
        const { fields } = documentChangedData({ table: "t", id: "1", before, after });
        const expected = ["a", "b", "c", "d"].filter((name) => before[name] !== after[name]);
        expect(fields).toEqual(expected);
      }),
      { seed: seedOf("eventlog/documents/changed-fields") },
    );
  });
});

describe("documentChangedFact", () => {
  it("puts the trace context of the write in the event, and no empty field without it", () => {
    const write = { table: "asks", id: "a1", after: { status: "open" } };
    const traceparent = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";
    expect(valueOf(buildEvent(ENTRY, documentChangedFact(write, { ...OPTIONS, traceparent }))).traceparent).toBe(traceparent);
    expect(Object.keys(documentChangedFact(write, OPTIONS))).not.toContain("traceparent");
  });
});

describe("documentChangedEntry", () => {
  it("is a valid catalog entry with no values", () => {
    expect(valueOf(decodeCatalogEntry(ENTRY))).toEqual(ENTRY);
    expect(ENTRY.values).toEqual([]);
    expect(ENTRY.retention).toEqual({ maxAgeDays: 90 });
  });

  it("lets the log append an event of a write, and refuses an event that holds a value", () => {
    const db = openDatabase(":memory:");
    try {
      const log = openLog({ db, catalog: [ENTRY], now: () => Date.parse("2026-12-19T10:00:00.000Z") });
      const site = { producer: "site", authtype: "service", authid: "site" };
      const good = valueOf(buildEvent(ENTRY, documentChangedFact({ table: "asks", id: "a1", after: { status: "open" } }, OPTIONS)));
      expect(log.append([good], site)[0]).toMatchObject({ kind: "added" });

      const fact = documentChangedFact({ table: "asks", id: "a2", after: { status: "open" } }, OPTIONS);
      const leaky = valueOf(buildEvent(ENTRY, { ...fact, data: { ...(fact.data as object), status: "open" } }));
      expect(log.append([leaky], site)[0]).toMatchObject({ kind: "refused", code: "DATA_SCHEMA" });
    } finally {
      db.close();
    }
  });

  it("gives two events to two writes that give the same document at two times", () => {
    const write = { table: "asks", id: "a1", after: { status: "open" } };
    const one = valueOf(buildEvent(ENTRY, documentChangedFact(write, OPTIONS)));
    const two = valueOf(buildEvent(ENTRY, documentChangedFact(write, { ...OPTIONS, time: "2026-12-19T09:00:01.000Z" })));
    expect(one.id).not.toBe(two.id);
    expect(one.subject).toBe("asks/a1");
    expect(one.type).toBe(DOCUMENT_CHANGED);
  });
});

describe("changedRows", () => {
  it("folds the events of each row into one change, in the order of the last event", () => {
    const events = [
      event({ table: "asks", id: "a1", after: { status: "open" } }, 1),
      event({ table: "asks", id: "a2", after: { status: "open" } }, 2),
      event({ table: "notes", id: "a1", after: { text: "x" } }, 3, "beta"),
      event({ table: "asks", id: "a1", before: { status: "open" }, after: { status: "open", title: "One" } }, 4),
      event({ table: "asks", id: "a2", before: { status: "open" } }, 5),
    ];
    expect(changedRows(events)).toEqual([
      { table: "notes", id: "a1", fields: ["text"], removed: false, workspace: "beta", sequence: "0000000000000003" },
      { table: "asks", id: "a1", fields: ["status", "title"], removed: false, workspace: "alpha", sequence: "0000000000000004" },
      { table: "asks", id: "a2", fields: ["status"], removed: true, workspace: "alpha", sequence: "0000000000000005" },
    ]);
    expect(changedRows(events, "notes").map((row) => row.id)).toEqual(["a1"]);
  });

  it.each<[string, unknown]>([
    ["no record", "asks/a1"],
    ["a table that is not a text", { table: 1 }],
    ["an id that is not a text", { id: 1 }],
    ["a removed flag that is not a boolean", { removed: "no" }],
    ["a hash that is not a text", { hash: null }],
    ["fields that are not a list", { fields: "status" }],
    ["a field name that is not a text", { fields: ["status", 1] }],
  ])("ignores an event whose data has %s", (_name, bad) => {
    const good = event({ table: "asks", id: "a1", after: { status: "open" } }, 1);
    const data = typeof bad === "string" ? bad : { ...(good.data as object), ...(bad as object) };
    expect(changedRows([{ ...good, data } as EventEnvelope])).toEqual([]);
  });

  it("keeps the last known sequence of a row when a later event has none", () => {
    const first = event({ table: "asks", id: "a1", after: { status: "open" } }, 1);
    const { sequence: _sequence, ...later } = event({ table: "asks", id: "a1", before: { status: "open" }, after: { status: "done" } }, 2);
    expect(changedRows([first, later]).map((row) => row.sequence)).toEqual(["0000000000000001"]);
    expect(changedRows([later]).map((row) => row.sequence)).toEqual([""]);
  });

  it("ignores an event of another type", () => {
    const other = { ...event({ table: "asks", id: "a1", after: {} }, 1), type: "note.added" };
    expect(changedRows([other])).toEqual([]);
  });
});
