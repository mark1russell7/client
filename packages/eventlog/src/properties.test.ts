import { checkRelations, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  ENVELOPE_FIELDS,
  buildEvent,
  checkEventOfType,
  decodeCatalogEntry,
  decodeEvent,
  encodeEvent,
  eventDecoder,
  eventHash,
  parseEvent,
  type EventEnvelope,
  type EventFact,
  type JsonValue,
} from "./index.js";
import { event, exactText, fact, idText, sequenceText, storedEvent, timeText, traceparentText, tracestateText } from "../test/arbitraries.js";
import { ENTRY, entryInput, errorOf, valueOf } from "../test/samples.js";

/** This function gives a JSON value with the fields of each record in the opposite order. */
function reversed(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(reversed);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .reverse()
      .map(([key, field]): [string, JsonValue] => [key, reversed(field)]),
  );
}

/** A value that each field of the envelope refuses, apart from `data`. */
const badField: fc.Arbitrary<unknown> = fc.oneof(
  fc.constant(null),
  fc.boolean(),
  fc.constant([]),
  fc.constant({}),
  fc.double({ max: 0.5, noNaN: true }),
  fc.string().map((text) => ` ${text}`),
);

/** A value that `data` refuses. */
const badData: fc.Arbitrary<unknown> = fc.constantFrom<unknown>(null, Number.NaN, Number.NEGATIVE_INFINITY, 1n, new Date(0), Symbol.iterator);

describe("an event survives encode and decode", () => {
  it("gives the same event from its text", () => {
    fc.assert(
      fc.property(fc.oneof(event, storedEvent), (value) => {
        const text = encodeEvent(value);
        const read = valueOf(parseEvent(text));
        expect(read).toStrictEqual(value);
        expect(encodeEvent(read)).toBe(text);
        expect(eventHash(read)).toBe(eventHash(value));
      }),
    );
  });

  it("gives the same event from the decoder, and the check of the type accepts it", () => {
    fc.assert(
      fc.property(fc.oneof(event, storedEvent), (value) => {
        expect(valueOf(decodeEvent(value))).toStrictEqual(value);
        expect(valueOf(checkEventOfType(value, ENTRY))).toBe(value);
      }),
    );
  });

  it("gives one text for each order of the fields", () => {
    fc.assert(
      fc.property(event, (value) => {
        // An event is a JSON value.
        const other = valueOf(decodeEvent(reversed(value as unknown as JsonValue)));
        expect(encodeEvent(other)).toBe(encodeEvent(value));
        expect(eventHash(other)).toBe(eventHash(value));
      }),
    );
  });

  it("accepts each stored event at the time of its append", () => {
    fc.assert(
      fc.property(storedEvent, (value) => {
        expect(eventDecoder({ appendTime: Date.parse(value.time) })(value).tag).toBe("ok");
      }),
    );
  });
});

describe("the id and the hash of an event", () => {
  it("gives one id and one hash for two builds of one fact", () => {
    fc.assert(
      fc.property(fact, traceparentText, (value, traceparent) => {
        const first = valueOf(buildEvent(ENTRY, value));
        const again: EventFact = { ...value, traceparent, data: reversed(value.data ?? {}) };
        const second = valueOf(buildEvent(ENTRY, again));
        expect(second.id).toBe(first.id);
        expect(eventHash(second)).toBe(eventHash(first));
      }),
    );
  });

  it("gives the same hash when the trace or the position changes", () => {
    checkRelations<EventEnvelope, string>(
      eventHash,
      [
        invariant<EventEnvelope, string, readonly [string, string]>("the trace changes", {
          param: fc.tuple(traceparentText, tracestateText),
          change: (value, [traceparent, tracestate]) => ({ ...value, traceparent, tracestate }),
        }),
        invariant<EventEnvelope, string, readonly [string, string]>("the position changes", {
          param: fc.tuple(sequenceText, timeText),
          change: (value, [sequence, recordedtime]) => ({ ...value, sequence, recordedtime }),
        }),
      ],
      fc.oneof(event, storedEvent),
    );
  });

  it("gives another hash when a field of the fact changes", () => {
    const change: fc.Arbitrary<Partial<EventEnvelope>> = fc.oneof(
      fc.record({ subject: exactText }),
      fc.record({ time: timeText }),
      fc.record({ causationid: idText }),
      fc.record({ correlationid: idText }),
      fc.record({ schemaversion: fc.integer({ min: 1, max: 1000 }) }),
    );
    fc.assert(
      fc.property(event, change, (value, fields) => {
        const other: EventEnvelope = { ...value, ...fields };
        fc.pre(encodeEvent(other) !== encodeEvent(value));
        expect(eventHash(other)).not.toBe(eventHash(value));
      }),
    );
  });
});

describe("a bad event names its bad field", () => {
  it("names the one bad field of an event", () => {
    const fields = ENVELOPE_FIELDS.filter((field) => field !== "data");
    fc.assert(
      fc.property(storedEvent, fc.constantFrom(...fields), badField, (value, field, bad) => {
        expect(errorOf(decodeEvent({ ...value, [field]: bad })).path).toEqual([field]);
      }),
    );
  });

  it("names bad data", () => {
    fc.assert(
      fc.property(event, badData, fc.boolean(), (value, bad, deep) => {
        // The value null is good inside the data, and bad as the data.
        fc.pre(!(deep && bad === null));
        const data = deep ? { list: [1, bad] } : bad;
        expect(errorOf(decodeEvent({ ...value, data })).path).toEqual(deep ? ["data", "list", 1] : ["data"]);
      }),
    );
  });

  it("names an unknown field", () => {
    const known: ReadonlySet<string> = new Set(ENVELOPE_FIELDS);
    fc.assert(
      fc.property(event, fc.string({ unit: "binary" }), fc.jsonValue(), (value, field, extra) => {
        fc.pre(!known.has(field));
        const input = JSON.parse(JSON.stringify({ ...value, [field]: extra })) as unknown;
        expect(errorOf(decodeEvent(input)).path).toEqual([field]);
      }),
    );
  });

  it("names the source of a producer that the type does not have", () => {
    const source = fc.stringMatching(/^(\/[a-z0-9][a-z0-9._-]{0,6}){1,3}$/);
    const sources = ENTRY.producers.flatMap((producer) => producer.sources);
    fc.assert(
      fc.property(fact, source, (value, other) => {
        fc.pre(!sources.includes(other));
        expect(errorOf(buildEvent(ENTRY, { ...value, source: other })).path).toEqual(["source"]);
      }),
    );
  });

  it("names a time that is too long after the append", () => {
    fc.assert(
      fc.property(event, fc.integer({ min: -1_000_000, max: 1_000_000 }), (value, ahead) => {
        const result = eventDecoder({ appendTime: Date.parse(value.time) - ahead })(value);
        if (ahead <= 300_000) expect(result.tag).toBe("ok");
        else expect(errorOf(result).path).toEqual(["time"]);
      }),
    );
  });
});

describe("a catalog entry", () => {
  /** A list of producers with one id each and one or more sources each. */
  const producers = fc.uniqueArray(
    fc.record({ id: exactText, sources: fc.uniqueArray(fc.stringMatching(/^(\/[a-z0-9][a-z0-9._-]{0,6}){1,3}$/), { minLength: 1, maxLength: 3 }) }),
    { minLength: 1, maxLength: 4, selector: (producer) => producer.id },
  );

  it("survives encode and decode", () => {
    fc.assert(
      fc.property(producers, fc.boolean(), (list, starts) => {
        const entry = valueOf(decodeCatalogEntry({ ...entryInput(), producers: list, starts }));
        // A generated record has no prototype. Thus the compare does not read the prototype.
        expect(entry.producers).toEqual(list);
        expect(valueOf(decodeCatalogEntry(JSON.parse(JSON.stringify(entry))))).toStrictEqual(entry);
      }),
    );
  });

  it("fails with no producers, and with a producer that has no sources", () => {
    fc.assert(
      fc.property(producers, fc.nat(), (list, pick) => {
        const index = pick % list.length;
        const emptied = list.map((producer, at) => (at === index ? { ...producer, sources: [] } : producer));
        expect(errorOf(decodeCatalogEntry({ ...entryInput(), producers: emptied })).path).toEqual(["producers", index, "sources"]);
        expect(errorOf(decodeCatalogEntry({ ...entryInput(), producers: [] })).path).toEqual(["producers"]);
      }),
    );
  });
});
