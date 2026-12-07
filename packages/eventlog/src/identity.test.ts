import { describe, expect, it } from "vitest";
import {
  HASH_SKIPPED_FIELDS,
  ID_PREFIX,
  buildEvent,
  checkEventOfType,
  decodeCatalogEntry,
  decodeEvent,
  encodeEvent,
  eventHash,
  eventId,
  eventKey,
  parseEvent,
  type EventEnvelope,
  type EventFact,
} from "./index.js";
import { ENTRY, EVENT, EVENT_HASH, EVENT_ID, EVENT_TEXT, FACT, STORED, entryInput, errorOf, eventInput, eventWith, valueOf } from "../test/samples.js";

/** This function gives the sample event with some fields changed. The decoder examines the result. */
function eventOf(changes: Record<string, unknown>): EventEnvelope {
  return valueOf(decodeEvent(eventWith(changes)));
}

describe("eventId", () => {
  it("gives the pinned id of the sample key", () => {
    expect(eventId("/example/site", "document.changed", ["42", 7])).toBe(EVENT_ID);
  });

  it("starts with the prefix, and has 32 hex digits after it", () => {
    expect(ID_PREFIX).toBe("e1-");
    expect(eventId("/a", "a.b", [])).toMatch(/^e1-[0-9a-f]{32}$/);
  });

  it("gives another id for another source, type or key", () => {
    const ids = new Set([
      eventId("/example/site", "document.changed", ["42", 7]),
      eventId("/example/other", "document.changed", ["42", 7]),
      eventId("/example/site", "document.removed", ["42", 7]),
      eventId("/example/site", "document.changed", ["42", 8]),
      eventId("/example/site", "document.changed", ["42", "7"]),
      eventId("/example/site", "document.changed", [["42", 7]]),
      eventId("/example/site", "document.changed", ["427"]),
    ]);
    expect(ids.size).toBe(7);
  });

  it("does not read the order of the fields of a key value", () => {
    expect(eventId("/a", "a.b", [{ x: 1, y: 2 }])).toBe(eventId("/a", "a.b", [{ y: 2, x: 1 }]));
  });
});

describe("eventKey", () => {
  it("gives the values of the key fields, in the order of the key", () => {
    expect(valueOf(eventKey(EVENT, ["data.version", "time", "data.id", "workspace"]))).toEqual([7, "2026-03-04T05:06:07.089Z", "42", "example"]);
  });

  it("gives a record or a list as one value", () => {
    expect(valueOf(eventKey(EVENT, ["data"]))).toEqual([{ id: "42", version: 7, title: "Notes" }]);
  });

  it("names the key field that has no value", () => {
    expect(errorOf(eventKey(EVENT, ["data.id", "data.owner.id"]))).toEqual({ path: ["data", "owner", "id"], expected: "a value of the key field", found: "undefined" });
    expect(errorOf(eventKey(eventOf({ subject: undefined }), ["subject"])).path).toEqual(["subject"]);
  });

  it("does not read a field of a prototype", () => {
    expect(errorOf(eventKey(EVENT, ["data.constructor"])).path).toEqual(["data", "constructor"]);
  });

  it("accepts null as the value of a key field", () => {
    expect(valueOf(eventKey(eventOf({ data: { id: null } }), ["data.id"]))).toEqual([null]);
  });
});

describe("eventHash", () => {
  it("gives the pinned hash of the sample event", () => {
    expect(eventHash(EVENT)).toBe(EVENT_HASH);
  });

  it("does not read the fields of the log and of the trace", () => {
    expect(HASH_SKIPPED_FIELDS).toEqual(["sequence", "recordedtime", "traceparent", "tracestate"]);
    const { traceparent, tracestate, sequence, recordedtime } = STORED;
    expect(eventHash(eventOf({ traceparent, tracestate, sequence, recordedtime }))).toBe(EVENT_HASH);
  });

  it.each([
    ["the data", { data: { id: "42", version: 7, title: "Notes 2" } }],
    ["the time", { time: "2026-03-04T05:06:07.090Z" }],
    ["the subject", { subject: "document/43" }],
    ["the causation id", { causationid: STORED["causationid"] }],
    ["the actor", { authtype: "service", authid: "site" }],
    ["the schema version", { schemaversion: 3 }],
  ])("gives another hash when %s changes", (_name, changes) => {
    expect(eventHash(eventOf(changes))).not.toBe(EVENT_HASH);
  });
});

describe("encodeEvent and parseEvent", () => {
  it("gives the canonical JSON of the sample event", () => {
    expect(encodeEvent(EVENT)).toBe(EVENT_TEXT);
  });

  it("gives one text for one event, in each order of its fields", () => {
    const reversed = Object.fromEntries(Object.entries(eventInput()).reverse());
    expect(encodeEvent(valueOf(decodeEvent(reversed)))).toBe(EVENT_TEXT);
  });

  it("reads the text back to the same event", () => {
    const stored = eventOf(STORED);
    expect(valueOf(parseEvent(encodeEvent(stored)))).toStrictEqual(stored);
    expect(valueOf(parseEvent(EVENT_TEXT))).toStrictEqual(EVENT);
  });

  it("refuses a text that is not JSON, with an empty path", () => {
    expect(errorOf(parseEvent("{"))).toEqual({ path: [], expected: "a JSON text", found: "string" });
    expect(errorOf(parseEvent(""))).toEqual({ path: [], expected: "a JSON text", found: "string" });
  });

  it("names the bad field of a JSON text", () => {
    expect(errorOf(parseEvent("[]")).path).toEqual([]);
    expect(errorOf(parseEvent(JSON.stringify(eventWith({ id: "42" })))).path).toEqual(["id"]);
    expect(errorOf(parseEvent(JSON.stringify(eventWith({ data: null })))).path).toEqual(["data"]);
  });

  it("uses the append time of its options", () => {
    const appendTime = Date.parse("2026-03-04T05:00:00.000Z");
    expect(errorOf(parseEvent(EVENT_TEXT, { appendTime })).path).toEqual(["time"]);
    expect(parseEvent(EVENT_TEXT, { appendTime: appendTime + 60_000 * 2 }).tag).toBe("ok");
  });
});

describe("buildEvent", () => {
  it("builds the sample event from its fact", () => {
    expect(valueOf(buildEvent(ENTRY, FACT))).toStrictEqual(EVENT);
  });

  it("gives an event that the decoder and the check of the type accept", () => {
    const event = valueOf(buildEvent(ENTRY, FACT));
    expect(valueOf(decodeEvent(event))).toStrictEqual(event);
    expect(valueOf(checkEventOfType(event, ENTRY))).toBe(event);
  });

  it("gives one id and one hash for two builds of one fact", () => {
    const first = valueOf(buildEvent(ENTRY, FACT));
    const second = valueOf(buildEvent(ENTRY, { ...FACT, traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01", tracestate: "vendor=value" }));
    expect(second.id).toBe(first.id);
    expect(eventHash(second)).toBe(eventHash(first));
    expect(second.traceparent).toBe("00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01");
  });

  it("gives three ids for a value that changes and comes back", () => {
    const version = (number: number): EventFact => ({ ...FACT, data: { id: "42", version: number, title: number === 2 ? "B" : "A" } });
    const ids = [1, 2, 3].map((number) => valueOf(buildEvent(ENTRY, version(number))).id);
    expect(new Set(ids).size).toBe(3);
  });

  it("gives one id and two hashes when a field outside the key changes", () => {
    const first = valueOf(buildEvent(ENTRY, FACT));
    const second = valueOf(buildEvent(ENTRY, { ...FACT, data: { id: "42", version: 7, title: "Other" } }));
    expect(second.id).toBe(first.id);
    expect(eventHash(second)).not.toBe(eventHash(first));
  });

  it("sets the correlation id to the id of the event, or keeps the given id", () => {
    expect(valueOf(buildEvent(ENTRY, FACT)).correlationid).toBe(EVENT_ID);
    const correlationid = "e1-00000000000000000000000000000002";
    const event = valueOf(buildEvent(ENTRY, { ...FACT, correlationid, causationid: correlationid }));
    expect(event.id).toBe(EVENT_ID);
    expect(event.correlationid).toBe(correlationid);
    expect(event.causationid).toBe(correlationid);
  });

  it("keeps the actor and a dataref", () => {
    const entry = valueOf(decodeCatalogEntry({ ...entryInput(), key: ["dataref"] }));
    const { data: _data, ...fact } = FACT;
    const event = valueOf(buildEvent(entry, { ...fact, dataref: "blob/1f", authtype: "service", authid: "site" }));
    expect(event).toMatchObject({ dataref: "blob/1f", authtype: "service", authid: "site" });
    expect("data" in event).toBe(false);
    expect(event.id).toBe(eventId("/example/site", "document.changed", ["blob/1f"]));
  });

  it.each([
    ["a bad source", { source: "site" }, ["source"]],
    ["a bad time", { time: "2026-03-04" }, ["time"]],
    ["an empty workspace", { workspace: "" }, ["workspace"]],
    ["a bad correlation id", { correlationid: "42" }, ["correlationid"]],
    ["data that is not JSON", { data: { id: "42", version: Number.NaN } }, ["data", "version"]],
    ["a tracestate with no traceparent", { tracestate: "vendor=value" }, ["tracestate"]],
    ["a version that the type does not have", { schemaversion: 3 }, ["schemaversion"]],
    ["a retired version", { schemaversion: 1 }, ["schemaversion"]],
    ["a source of no producer", { source: "/example/other" }, ["source"]],
    ["no value of a key field", { data: { id: "42" } }, ["data", "version"]],
    ["no data", { data: undefined }, ["data", "id"]],
  ])("refuses a fact with %s", (_name, changes, path) => {
    expect(errorOf(buildEvent(ENTRY, { ...FACT, ...changes } as EventFact)).path).toEqual(path);
  });

  it("accepts a source of the producer of the options only", () => {
    expect(buildEvent(ENTRY, FACT, { producer: "site" }).tag).toBe("ok");
    expect(buildEvent(ENTRY, { ...FACT, source: "/example/reconciler/backfill" }, { producer: "reconciler" }).tag).toBe("ok");
    expect(errorOf(buildEvent(ENTRY, FACT, { producer: "reconciler" }))).toEqual({ path: ["source"], expected: "a source of the producer", found: "string" });
  });

  it("refuses a producer that the entry does not name, with an empty path", () => {
    expect(errorOf(buildEvent(ENTRY, FACT, { producer: "other" }))).toEqual({ path: [], expected: "a producer of the type document.changed", found: "string" });
  });
});

describe("checkEventOfType", () => {
  it("accepts the sample event, with or without the fields of the log", () => {
    expect(valueOf(checkEventOfType(EVENT, ENTRY))).toBe(EVENT);
    expect(checkEventOfType(eventOf(STORED), ENTRY, { producer: "site" }).tag).toBe("ok");
  });

  it.each([
    ["another type", { type: "document.removed" }, ["type"]],
    ["a version that the type does not have", { schemaversion: 9 }, ["schemaversion"]],
    ["a retired version", { schemaversion: 1 }, ["schemaversion"]],
    ["a source of no producer", { source: "/example/other" }, ["source"]],
    ["no value of a key field", { data: { id: "42" } }, ["data", "version"]],
    ["an id that is not the id of its key fields", { id: "e1-00000000000000000000000000000003" }, ["id"]],
    ["a key value that the id does not agree with", { data: { id: "42", version: 8 } }, ["id"]],
  ])("refuses an event with %s", (_name, changes, path) => {
    expect(errorOf(checkEventOfType(eventOf(changes), ENTRY)).path).toEqual(path);
  });

  it("gives the expected value of a wrong type and of a wrong id", () => {
    expect(errorOf(checkEventOfType(eventOf({ type: "document.removed" }), ENTRY)).expected).toBe("the type document.changed");
    expect(errorOf(checkEventOfType(eventOf({ id: "e1-00000000000000000000000000000003" }), ENTRY)).expected).toBe("the id of the key fields of the event");
  });

  it("refuses a source of another producer of the type", () => {
    expect(errorOf(checkEventOfType(EVENT, ENTRY, { producer: "reconciler" })).path).toEqual(["source"]);
    expect(errorOf(checkEventOfType(EVENT, ENTRY, { producer: "other" })).path).toEqual([]);
  });

  it("examines the type before the producer and the id", () => {
    const event = eventOf({ type: "document.removed", source: "/example/other", id: "e1-00000000000000000000000000000003" });
    expect(errorOf(checkEventOfType(event, ENTRY, { producer: "other" })).path).toEqual(["type"]);
  });
});
