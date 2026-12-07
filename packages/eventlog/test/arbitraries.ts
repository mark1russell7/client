/**
 * The generators of the property tests: facts and events of the sample catalog entry.
 *
 * Each generated fact is good. Thus a property changes one thing, and knows the cause of an error.
 */

import fc from "fast-check";
import { ENVELOPE_PATTERNS, buildEvent, type EventEnvelope, type EventFact, type JsonValue } from "../src/index.js";
import { ENTRY, valueOf } from "./samples.js";

/** This function gives a record without the fields that have the value `undefined`. */
function defined<T>(fields: Record<string, unknown>): T {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as T;
}

const TEXT: RegExp = new RegExp(ENVELOPE_PATTERNS.text, "u");

/** A text that the envelope accepts: not empty, with no space at its ends and no control character. */
export const exactText: fc.Arbitrary<string> = fc.string({ unit: "binary", minLength: 1, maxLength: 12 }).filter((text) => TEXT.test(text));

/** A time of the envelope: each millisecond of the years 0000 to 9999. */
export const timeText: fc.Arbitrary<string> = fc
  .date({ min: new Date("0000-01-01T00:00:00.000Z"), max: new Date("9999-12-31T23:59:59.999Z"), noInvalidDate: true })
  .map((date) => date.toISOString());

/** An event id. */
export const idText: fc.Arbitrary<string> = fc.stringMatching(/^e1-[0-9a-f]{32}$/);

/** A traceparent of version 00. An id of only zeros is not valid. */
export const traceparentText: fc.Arbitrary<string> = fc
  .tuple(fc.stringMatching(/^[0-9a-f]{31}[1-9a-f]$/), fc.stringMatching(/^[0-9a-f]{15}[1-9a-f]$/), fc.stringMatching(/^[0-9a-f]{2}$/))
  .map(([trace, parent, flags]) => `00-${trace}-${parent}-${flags}`);

/** A tracestate: printable ASCII characters with no space at the ends. */
export const tracestateText: fc.Arbitrary<string> = fc.stringMatching(/^[!-~]([ -~]{0,20}[!-~])?$/);

/** A position: 16 decimal digits. */
export const sequenceText: fc.Arbitrary<string> = fc.stringMatching(/^[0-9]{16}$/);

/**
 * A JSON value. The JSON text has no `-0`, thus a value with `-0` does not come back from its text. The round trip
 * here gives the generator the form that a JSON text gives.
 */
export const jsonValue: fc.Arbitrary<JsonValue> = fc.jsonValue({ maxDepth: 3, stringUnit: "binary" }).map((value) => JSON.parse(JSON.stringify(value)) as JsonValue);

/** The trace context of a fact: none, a traceparent, or the two fields. */
const traceFields: fc.Arbitrary<{ readonly traceparent?: string; readonly tracestate?: string }> = fc.oneof(
  fc.constant({}),
  fc.record({ traceparent: traceparentText }),
  fc.record({ traceparent: traceparentText, tracestate: tracestateText }),
);

/** The actor of a fact: none, a kind, or a kind and an id. */
const actorFields: fc.Arbitrary<{ readonly authtype?: string; readonly authid?: string }> = fc.oneof(
  fc.constant({}),
  fc.record({ authtype: exactText }),
  fc.record({ authtype: exactText, authid: exactText }),
);

/** A good fact of the sample catalog entry. Its data has the two key fields of the entry. */
export const fact: fc.Arbitrary<EventFact> = fc
  .record({
    source: fc.constantFrom("/example/site", "/example/reconciler", "/example/reconciler/backfill"),
    time: timeText,
    workspace: exactText,
    subject: fc.option(exactText, { nil: undefined }),
    id: jsonValue,
    version: jsonValue,
    body: fc.option(jsonValue, { nil: undefined }),
    causationid: fc.option(idText, { nil: undefined }),
    correlationid: fc.option(idText, { nil: undefined }),
    trace: traceFields,
    actor: actorFields,
  })
  .map(({ id, version, body, trace, actor, ...fields }) =>
    defined<EventFact>({ ...fields, ...trace, ...actor, schemaversion: 2, data: defined<JsonValue>({ id, version, body }) }),
  );

/** A good event of the sample catalog entry, as its producer builds it. */
export const event: fc.Arbitrary<EventEnvelope> = fact.map((value) => valueOf(buildEvent(ENTRY, value)));

/** A good event as a log stores it: with a position and the time of the append. */
export const storedEvent: fc.Arbitrary<EventEnvelope> = fc
  .tuple(event, sequenceText)
  .map(([value, sequence]): EventEnvelope => ({ ...value, sequence, recordedtime: value.time }));
