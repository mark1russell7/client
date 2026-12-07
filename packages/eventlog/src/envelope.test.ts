import { describe, expect, it } from "vitest";
import { ENVELOPE_FIELDS, MAX_DATA_BYTES, MAX_DATA_DEPTH, MAX_TIME_AHEAD_MS, decodeEvent, eventDecoder, type EventEnvelope } from "./index.js";
import { BAD_VALUES, EVENT_ID, LONE, STORED, errorOf, eventInput, eventWith, valueOf } from "../test/samples.js";

/** The append time that is equal to the time of the sample event. */
const AT: number = Date.parse("2026-03-04T05:06:07.089Z");

/** This function gives a list that holds a list, `levels` times. */
function nested(levels: number): unknown {
  let value: unknown = "leaf";
  for (let level = 0; level < levels; level += 1) value = [value];
  return value;
}

/** A list of 3 items with a hole at index 1. */
const SPARSE: unknown[] = new Array<unknown>(3);
SPARSE[0] = 1;
SPARSE[2] = 3;

describe("decodeEvent: a good event", () => {
  it("gives the same event, with no change", () => {
    const input = eventInput();
    const event = valueOf(decodeEvent(input));
    expect(event).toStrictEqual(input);
    expect(event.data).toBe(input["data"]);
  });

  it("gives an event with each optional field", () => {
    const input = eventWith(STORED);
    expect(valueOf(decodeEvent(input))).toStrictEqual(input);
  });

  it("gives no field for an absent field", () => {
    const input = eventWith({ subject: undefined, data: undefined });
    const event = valueOf(decodeEvent({ ...input, subject: undefined, tracestate: undefined }));
    expect(Object.keys(event).sort()).toEqual(Object.keys(input).sort());
    expect("subject" in event).toBe(false);
  });

  it("accepts a dataref with no data", () => {
    const event = valueOf(decodeEvent(eventWith({ data: undefined, dataref: "blob/1f" })));
    expect(event.dataref).toBe("blob/1f");
    expect(event.data).toBeUndefined();
  });

  it.each([["a text", "text"], ["a number", 0], ["a boolean", false], ["a list", [null, 1]], ["a record", { a: null }]])("accepts data that is %s", (_name, data) => {
    expect(valueOf(decodeEvent(eventWith({ data }))).data).toStrictEqual(data);
  });

  it("names each field of the envelope, in the order of the checks", () => {
    expect(ENVELOPE_FIELDS).toEqual([
      "specversion",
      "id",
      "source",
      "type",
      "schemaversion",
      "time",
      "subject",
      "datacontenttype",
      "data",
      "dataref",
      "workspace",
      "partitionkey",
      "traceparent",
      "tracestate",
      "causationid",
      "correlationid",
      "authtype",
      "authid",
      "sequence",
      "recordedtime",
    ]);
  });
});

describe("decodeEvent: a bad event names its bad field", () => {
  it.each([["a text", "event"], ["a list", []], ["null", null], ["no value", undefined]])("refuses %s with an empty path", (_name, value) => {
    expect(errorOf(decodeEvent(value)).path).toEqual([]);
  });

  const required: readonly (keyof EventEnvelope)[] = [
    "specversion",
    "id",
    "source",
    "type",
    "schemaversion",
    "time",
    "datacontenttype",
    "workspace",
    "partitionkey",
    "correlationid",
  ];
  it.each(required)("refuses an event with no %s", (field) => {
    expect(errorOf(decodeEvent(eventWith({ [field]: undefined }))).path).toEqual([field]);
  });

  it.each(ENVELOPE_FIELDS)("refuses null for %s", (field) => {
    expect(errorOf(decodeEvent(eventWith({ ...STORED, [field]: null }))).path).toEqual([field]);
  });

  it.each(BAD_VALUES)("refuses %s with %s", (field, _name, value) => {
    expect(errorOf(decodeEvent(eventWith({ ...STORED, [field]: value }))).path).toEqual([field]);
  });

  it("accepts a tracestate of 512 characters", () => {
    const tracestate = "a".repeat(512);
    expect(valueOf(decodeEvent(eventWith({ ...STORED, tracestate }))).tracestate).toBe(tracestate);
  });

  it("refuses an unknown field", () => {
    expect(errorOf(decodeEvent(eventWith({ dataschema: "https://example.com/schema" }))).path).toEqual(["dataschema"]);
  });

  it.each(["__proto__", "constructor", "toString", ""])("refuses the unknown field %j of a JSON text", (field) => {
    // The JSON text of an event, with one more field at its start. A JSON text can have each name as an own field.
    const text = `{${JSON.stringify(field)}:1,${JSON.stringify(eventInput()).slice(1)}`;
    const input: unknown = JSON.parse(text);
    expect(errorOf(decodeEvent(input)).path).toEqual([field]);
  });

  it("gives the expected value and the kind of the found value", () => {
    expect(errorOf(decodeEvent(eventWith({ schemaversion: "1" })))).toEqual({ path: ["schemaversion"], expected: "a whole number from 1", found: "string" });
  });

  it("gives the first bad field in the order of the checks", () => {
    expect(errorOf(decodeEvent(eventWith({ workspace: "", source: "site" }))).path).toEqual(["source"]);
  });
});

describe("decodeEvent: the data", () => {
  it.each([
    ["a number that is not finite in a list", { list: [1, Number.NaN] }, ["data", "list", 1]],
    ["an infinite number", Number.POSITIVE_INFINITY, ["data"]],
    ["a date", { at: new Date(0) }, ["data", "at"]],
    ["a map", new Map(), ["data"]],
    ["a function", { f: (): number => 1 }, ["data", "f"]],
    ["a value that is not defined", { a: { b: undefined } }, ["data", "a", "b"]],
    ["a big integer", [1n], ["data", 0]],
    ["a lone surrogate in a text", { title: LONE }, ["data", "title"]],
    ["a lone surrogate in a key", { [LONE]: 1 }, ["data", LONE]],
    ["a hole in a list", SPARSE, ["data", 1]],
  ])("refuses %s", (_name, data, path) => {
    expect(errorOf(decodeEvent(eventWith({ data }))).path).toEqual(path);
  });

  it("accepts the most levels, and refuses one level more", () => {
    expect(decodeEvent(eventWith({ data: nested(MAX_DATA_DEPTH) })).tag).toBe("ok");
    const error = errorOf(decodeEvent(eventWith({ data: nested(MAX_DATA_DEPTH + 1) })));
    expect(error.path).toEqual(["data", ...new Array<number>(MAX_DATA_DEPTH).fill(0)]);
    expect(error.expected).toBe("64 levels or less of lists and records");
  });

  it("refuses a list that holds itself", () => {
    const data: unknown[] = [];
    data.push(data);
    expect(errorOf(decodeEvent(eventWith({ data }))).path).toHaveLength(MAX_DATA_DEPTH + 1);
  });

  it("accepts data of the most bytes, and refuses one byte more", () => {
    // The JSON text of a text has two quotation marks.
    expect(decodeEvent(eventWith({ data: "a".repeat(MAX_DATA_BYTES - 2) })).tag).toBe("ok");
    expect(errorOf(decodeEvent(eventWith({ data: "a".repeat(MAX_DATA_BYTES - 1) }))).path).toEqual(["data"]);
  });

  it("counts the bytes of UTF-8, not the characters", () => {
    // The character U+00E9 has 2 bytes. Thus 32,768 characters have 65,536 bytes, and the quotation marks make the text too large.
    const half = MAX_DATA_BYTES / 2;
    expect(decodeEvent(eventWith({ data: "\u00e9".repeat(half - 1) })).tag).toBe("ok");
    expect(errorOf(decodeEvent(eventWith({ data: "\u00e9".repeat(half) }))).path).toEqual(["data"]);
  });
});

describe("decodeEvent: the rules between the fields", () => {
  it("refuses a partitionkey that is not the workspace", () => {
    expect(errorOf(decodeEvent(eventWith({ partitionkey: "other" }))).path).toEqual(["partitionkey"]);
  });

  it("refuses data and dataref together", () => {
    expect(errorOf(decodeEvent(eventWith({ dataref: "blob/1f" }))).path).toEqual(["dataref"]);
  });

  it("refuses a tracestate with no traceparent", () => {
    expect(errorOf(decodeEvent(eventWith({ tracestate: "vendor=value" }))).path).toEqual(["tracestate"]);
  });

  it("refuses an authid with no authtype", () => {
    expect(errorOf(decodeEvent(eventWith({ authid: "site" }))).path).toEqual(["authid"]);
  });

  it("accepts an authtype with no authid", () => {
    expect(valueOf(decodeEvent(eventWith({ authtype: "anonymous" }))).authtype).toBe("anonymous");
  });

  it("accepts a causationid that is not the id of the event", () => {
    expect(valueOf(decodeEvent(eventWith({ causationid: STORED["causationid"] }))).correlationid).toBe(EVENT_ID);
  });
});

describe("decodeEvent: the time against the time of the append", () => {
  /** This function gives the time text of a count of milliseconds after the time of the sample event. */
  const after = (ms: number): string => new Date(AT + ms).toISOString();

  it("accepts a time of 5 minutes after recordedtime, and refuses 1 ms more", () => {
    const recordedtime = after(0);
    expect(decodeEvent(eventWith({ recordedtime, time: after(MAX_TIME_AHEAD_MS) })).tag).toBe("ok");
    const error = errorOf(decodeEvent(eventWith({ recordedtime, time: after(MAX_TIME_AHEAD_MS + 1) })));
    expect(error).toEqual({ path: ["time"], expected: "a time of 5 minutes or less after recordedtime", found: "string" });
  });

  it("accepts a time of 5 minutes after the append time, and refuses 1 ms more", () => {
    const decode = eventDecoder({ appendTime: AT });
    expect(decode(eventWith({ time: after(MAX_TIME_AHEAD_MS) })).tag).toBe("ok");
    const error = errorOf(decode(eventWith({ time: after(MAX_TIME_AHEAD_MS + 1) })));
    expect(error).toEqual({ path: ["time"], expected: "a time of 5 minutes or less after the append time", found: "string" });
  });

  it("accepts an old time: the time of a fact can be long before its append", () => {
    expect(eventDecoder({ appendTime: AT })(eventWith({ time: "1999-12-31T23:59:59.999Z" })).tag).toBe("ok");
  });

  it("has no time rule with no append time and no recordedtime", () => {
    expect(decodeEvent(eventWith({ time: "9999-12-31T23:59:59.999Z" })).tag).toBe("ok");
    expect(eventDecoder({})(eventWith({ time: "9999-12-31T23:59:59.999Z" })).tag).toBe("ok");
  });

  it("refuses each event when the append time is not a number", () => {
    expect(errorOf(eventDecoder({ appendTime: Number.NaN })(eventInput())).path).toEqual(["time"]);
  });

  it("examines the fields before the time", () => {
    const decode = eventDecoder({ appendTime: AT });
    expect(errorOf(decode(eventWith({ time: after(MAX_TIME_AHEAD_MS + 1), partitionkey: "other" }))).path).toEqual(["partitionkey"]);
  });
});
