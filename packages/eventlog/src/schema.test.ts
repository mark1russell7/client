import { Validator, type Schema } from "@cfworker/json-schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import schema from "../schema/envelope.schema.json" with { type: "json" };
import { ENVELOPE_FIELDS, ENVELOPE_PATTERNS, MAX_DATA_BYTES, MAX_DATA_DEPTH, decodeEvent, type EventEnvelope } from "./index.js";
import { event, storedEvent } from "../test/arbitraries.js";
import { BAD_VALUES, LONE, STORED, eventInput, eventWith } from "../test/samples.js";

const validator = new Validator(schema as unknown as Schema, "2020-12", false);

/** This function is true when the JSON Schema of the envelope accepts a value. */
function schemaAccepts(value: unknown): boolean {
  return validator.validate(value).valid;
}

/** This function is true when the decoder of the envelope accepts a value. */
function decoderAccepts(value: unknown): boolean {
  return decodeEvent(value).tag === "ok";
}

/** This function gives a list that holds a list, `levels` times. */
function nested(levels: number): unknown {
  let value: unknown = "leaf";
  for (let level = 0; level < levels; level += 1) value = [value];
  return value;
}

/** The good samples: the two checks accept each of them. */
const GOOD: readonly (readonly [name: string, value: unknown])[] = [
  ["the sample event", eventInput()],
  ["an event with each optional field", eventWith(STORED)],
  ["an event with no subject and no data", eventWith({ subject: undefined, data: undefined })],
  ["an event with a dataref", eventWith({ data: undefined, dataref: "blob/1f" })],
  ["data that is a text", eventWith({ data: "text" })],
  ["data that is a number", eventWith({ data: -1.5e-7 })],
  ["data that is the value false", eventWith({ data: false })],
  ["data that is a list", eventWith({ data: [null, 1, "a", [], {}] })],
  ["an empty record as data", eventWith({ data: {} })],
  ["a traceparent with no tracestate", eventWith({ traceparent: STORED["traceparent"] })],
  ["an authtype with no authid", eventWith({ authtype: "anonymous" })],
  ["a tracestate of 512 characters", eventWith({ ...STORED, tracestate: "a".repeat(512) })],
  ["a schema version of the largest safe integer", eventWith({ schemaversion: Number.MAX_SAFE_INTEGER })],
  ["a text with a space inside it", eventWith({ subject: "a document", workspace: "a b", partitionkey: "a b" })],
  ["a text of one character", eventWith({ subject: "a" })],
  ["a text that is not ASCII", eventWith({ subject: "r\u00e9sum\u00e9 \u6587\u66f8 \u{1f600}" })],
  ["a source of one segment", eventWith({ source: "/a" })],
  ["a type of three names", eventWith({ type: "document.title.changed-2" })],
  ["the first millisecond of the year 0000", eventWith({ time: "0000-01-01T00:00:00.000Z" })],
  ["the last day of February in a leap year", eventWith({ time: "2028-02-29T23:59:59.999Z" })],
];

/** The bad samples that the schema can state: the two checks refuse each of them. */
const BAD_FOR_BOTH: readonly (readonly [name: string, value: unknown])[] = [
  ["a text", "event"],
  ["a list", [eventInput()]],
  ["the value null", null],
  ["an unknown field", eventWith({ dataschema: "https://example.com/schema" })],
  ["data and dataref together", eventWith({ dataref: "blob/1f" })],
  ["a tracestate with no traceparent", eventWith({ tracestate: "vendor=value" })],
  ["an authid with no authtype", eventWith({ authid: "site" })],
  ["data that is null", eventWith({ data: null })],
  ["a lone surrogate in a text", eventWith({ subject: `a${LONE}` })],
  ["a tab in a text", eventWith({ workspace: "a\tb", partitionkey: "a\tb" })],
];

/** The bad samples of rules that JSON Schema cannot state: the schema accepts them, and the decoder refuses them. */
const BAD_FOR_THE_DECODER: readonly (readonly [name: string, value: unknown])[] = [
  ["a partitionkey that is not the workspace", eventWith({ partitionkey: "other" })],
  ["a day that the month does not have", eventWith({ time: "2026-02-30T05:06:07.089Z" })],
  ["the day 02-29 in a year that is not a leap year", eventWith({ time: "2026-02-29T05:06:07.089Z" })],
  ["minute 60", eventWith({ time: "2026-03-04T05:60:07.089Z" })],
  ["data of one byte too many", eventWith({ data: "a".repeat(MAX_DATA_BYTES - 1) })],
  ["data of one level too many", eventWith({ data: nested(MAX_DATA_DEPTH + 1) })],
  ["a lone surrogate in the data", eventWith({ data: { title: LONE } })],
  ["a time of more than 5 minutes after recordedtime", eventWith({ time: "2026-03-04T05:06:07.089Z", recordedtime: "2026-03-04T05:01:07.088Z" })],
];

describe("the schema file and the decoder name the same envelope", () => {
  it("is a schema of draft 2020-12", () => {
    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(schema.type).toBe("object");
    expect(schema.additionalProperties).toBe(false);
  });

  it("has the fields of the decoder, in the same order", () => {
    expect(Object.keys(schema.properties)).toEqual(ENVELOPE_FIELDS);
  });

  it("has the text patterns of the decoder", () => {
    const patterns = Object.fromEntries(Object.entries(schema.$defs).map(([name, definition]) => [name, definition.pattern]));
    expect(patterns).toEqual(ENVELOPE_PATTERNS);
    for (const definition of Object.values(schema.$defs)) expect(definition.type).toBe("string");
  });

  it("uses a pattern for each text field, and a constant for each fixed field", () => {
    const properties: Readonly<Record<string, { readonly $ref?: string; readonly const?: string; readonly type?: unknown }>> = schema.properties;
    const names = new Set<string>(Object.keys(ENVELOPE_PATTERNS));
    for (const field of ENVELOPE_FIELDS) {
      const property = properties[field];
      const reference = property?.$ref;
      if (reference !== undefined) expect(names.has(reference.replace("#/$defs/", "")), field).toBe(true);
      else expect(["specversion", "datacontenttype", "schemaversion", "data"], field).toContain(field);
    }
    expect(properties["specversion"]?.const).toBe("1.0");
    expect(properties["datacontenttype"]?.const).toBe("application/json");
  });

  it("requires the fields that the decoder requires", () => {
    const required = ENVELOPE_FIELDS.filter((field) => {
      const result = decodeEvent(eventWith({ ...STORED, [field]: undefined }));
      return result.tag === "err" && result.error.path.length === 1 && result.error.path[0] === field;
    });
    expect(schema.required).toEqual(required);
  });
});

describe("the schema and the decoder agree on samples", () => {
  it.each(GOOD)("accept %s", (_name, value) => {
    expect(decodeEvent(value)).toMatchObject({ tag: "ok" });
    expect(validator.validate(value).errors).toEqual([]);
  });

  it.each(BAD_FOR_BOTH)("refuse %s", (_name, value) => {
    expect(decoderAccepts(value)).toBe(false);
    expect(schemaAccepts(value)).toBe(false);
  });

  it.each(ENVELOPE_FIELDS)("refuse the value null for %s", (field) => {
    const value = eventWith({ ...STORED, [field]: null });
    expect(decoderAccepts(value)).toBe(false);
    expect(schemaAccepts(value)).toBe(false);
  });

  const required: readonly string[] = schema.required;
  it.each(ENVELOPE_FIELDS)("agree on an event with no %s", (field) => {
    const value = eventWith({ [field]: undefined });
    expect(decoderAccepts(value)).toBe(!required.includes(field));
    expect(schemaAccepts(value)).toBe(!required.includes(field));
  });

  it.each(BAD_VALUES)("agree on %s with %s", (field, _name, bad, inSchema) => {
    const value = eventWith({ ...STORED, [field]: bad });
    expect(decoderAccepts(value)).toBe(false);
    expect(schemaAccepts(value)).toBe(!inSchema);
  });

  it.each(BAD_FOR_THE_DECODER)("only the decoder refuses %s", (_name, value) => {
    expect(decoderAccepts(value)).toBe(false);
    expect(validator.validate(value).errors).toEqual([]);
  });
});

describe("the schema and the decoder agree on generated values", () => {
  it("the schema accepts each event that the decoder accepts", () => {
    fc.assert(
      fc.property(fc.oneof(event, storedEvent), (value) => {
        expect(decoderAccepts(value)).toBe(true);
        expect(validator.validate(value).errors).toEqual([]);
      }),
    );
  });

  /** The fields whose only rule is a text pattern. The time has more rules in the decoder: a real day and a real time. */
  const patternFields: readonly (keyof EventEnvelope)[] = [
    "id",
    "source",
    "type",
    "subject",
    "dataref",
    "workspace",
    "traceparent",
    "tracestate",
    "causationid",
    "correlationid",
    "authtype",
    "authid",
    "sequence",
  ];

  /** A text near a good value: the good value with one character removed, added or changed. */
  const nearText = (good: string): fc.Arbitrary<string> =>
    fc
      .tuple(fc.nat({ max: good.length }), fc.constantFrom("", "0", "a", "A", "g", "/", ".", "-", " ", "\n", "\u00e9", "e1-", "00"), fc.boolean())
      .map(([at, insert, remove]) => good.slice(0, at) + insert + good.slice(remove ? at + 1 : at));

  it("give one answer for a text near a good value of a pattern field", () => {
    const base: Readonly<Record<string, unknown>> = eventWith({ ...STORED, data: undefined, dataref: "blob/1f" });
    const cases = fc.constantFrom(...patternFields).chain((field) => fc.tuple(fc.constant(field), nearText(String(base[field]))));
    fc.assert(
      fc.property(cases, ([field, text]) => {
        // The partition key is equal to the workspace: this rule is not a text pattern.
        const value = { ...base, [field]: text, ...(field === "workspace" ? { partitionkey: text } : {}) };
        expect(schemaAccepts(value)).toBe(decoderAccepts(value));
      }),
      { numRuns: 1000 },
    );
  });

  it("give one answer for each text of letters, spaces and refused characters in a text field", () => {
    const units = ["a", "B", "7", " ", "\t", "\n", "\u00a0", "\u2028", "\ufeff", "\u00e9", "\u{1f600}", "\u0000", "\u001f", "\u007f", "\u0085", "\u009f", "\u00a1"];
    const refused = ["\ufdd0", "\ufdef", "\ufdf0", "\ufffd", "\ufffe", "\uffff", "\u{1fffe}", "\u{10ffff}", "\u{10fffd}", LONE, String.fromCharCode(0xdc00)];
    const text = fc.string({ unit: fc.constantFrom(...units, ...refused), maxLength: 4 });
    fc.assert(
      fc.property(text, fc.constantFrom<keyof EventEnvelope>("subject", "authtype", "authid"), (value, field) => {
        const input = eventWith({ ...STORED, [field]: value });
        expect(schemaAccepts(input)).toBe(decoderAccepts(input));
      }),
      { numRuns: 500 },
    );
  });

  it("the decoder refuses each event that the schema refuses", () => {
    const anyValue = fc.oneof(fc.jsonValue({ maxDepth: 1 }), fc.constantFrom<unknown>("", " ", "1.0", 1, 0, 1.5, true, null, [], {}));
    fc.assert(
      fc.property(storedEvent, fc.constantFrom(...ENVELOPE_FIELDS), anyValue, (value, field, other) => {
        const input = JSON.parse(JSON.stringify({ ...value, [field]: other })) as unknown;
        if (!schemaAccepts(input)) expect(decoderAccepts(input)).toBe(false);
      }),
      { numRuns: 500 },
    );
  });
});
