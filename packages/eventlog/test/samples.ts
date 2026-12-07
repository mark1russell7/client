/**
 * The samples that the tests share: one catalog entry, one fact and its event.
 *
 * `node:crypto` gave the id and the hash of the event, apart from the code of the package. Thus the two texts pin
 * the id rule and the hash rule.
 */

import type { DecodeError } from "@mark1russell7/optional/read";
import type { Result } from "@mark1russell7/optional";
import { decodeCatalogEntry, decodeEvent, type EventEnvelope, type EventFact, type EventTypeEntry } from "../src/index.js";

/** This function gives the value of a good result. It throws on an error, with the path of the bad field. */
export function valueOf<T>(result: Result<T, DecodeError>): T {
  if (result.tag === "err") throw new Error(`a bad sample: ${JSON.stringify(result.error)}`);
  return result.value;
}

/** This function gives the error of a bad result. It throws on a good value. */
export function errorOf<T>(result: Result<T, DecodeError>): DecodeError {
  if (result.tag === "ok") throw new Error(`a good value where the test expects an error: ${JSON.stringify(result.value)}`);
  return result.error;
}

/** This function gives the input of a catalog entry, as a catalog file has it. Each call gives a new record. */
export function entryInput(): Record<string, unknown> {
  return {
    type: "document.changed",
    title: "A document changed",
    description: "A producer saved a new version of a document.",
    owner: "documents",
    key: ["data.id", "data.version"],
    versions: [
      { version: 1, schema: { type: "object" }, started: "2026-01-02", retired: true },
      {
        version: 2,
        schema: { $schema: "https://json-schema.org/draft/2020-12/schema", type: "object", required: ["id", "version"] },
        started: "2026-02-03",
      },
    ],
    scope: { rule: "workspace" },
    producers: [
      { id: "site", sources: ["/example/site"] },
      { id: "reconciler", sources: ["/example/reconciler", "/example/reconciler/backfill"] },
    ],
  };
}

/** The catalog entry of the samples. */
export const ENTRY: EventTypeEntry = valueOf(decodeCatalogEntry(entryInput()));

/** The fact of the sample event. */
export const FACT: EventFact = {
  source: "/example/site",
  schemaversion: 2,
  time: "2026-03-04T05:06:07.089Z",
  workspace: "example",
  subject: "document/42",
  data: { id: "42", version: 7, title: "Notes" },
};

/** The id of the sample event: `e1-` and the first 32 hex digits of SHA-256 of `["/example/site","document.changed",["42",7]]`. */
export const EVENT_ID: string = "e1-c354d8c488f0e48a8abc822b87176c00";

/** The hash of the sample event: SHA-256 of `EVENT_TEXT`. */
export const EVENT_HASH: string = "0fdd2a474357ca0e15bc902ccf7b1ba2b63097c4c56255542c1353eda00f8871";

/** The canonical JSON of the sample event. */
export const EVENT_TEXT: string =
  '{"correlationid":"e1-c354d8c488f0e48a8abc822b87176c00","data":{"id":"42","title":"Notes","version":7},"datacontenttype":"application/json",' +
  '"id":"e1-c354d8c488f0e48a8abc822b87176c00","partitionkey":"example","schemaversion":2,"source":"/example/site","specversion":"1.0",' +
  '"subject":"document/42","time":"2026-03-04T05:06:07.089Z","type":"document.changed","workspace":"example"}';

/** This function gives the sample event. Each call gives a new record. */
export function eventInput(): Record<string, unknown> {
  return {
    specversion: "1.0",
    id: EVENT_ID,
    source: "/example/site",
    type: "document.changed",
    schemaversion: 2,
    time: "2026-03-04T05:06:07.089Z",
    subject: "document/42",
    datacontenttype: "application/json",
    data: { id: "42", version: 7, title: "Notes" },
    workspace: "example",
    partitionkey: "example",
    correlationid: EVENT_ID,
  };
}

/** The sample event, with its type. */
export const EVENT: EventEnvelope = valueOf(decodeEvent(eventInput()));

/** The fields that the log and the trace add to a stored event. */
export const STORED: Record<string, unknown> = {
  traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
  tracestate: "vendor=value",
  causationid: "e1-00000000000000000000000000000001",
  authtype: "service",
  authid: "site",
  sequence: "0000000000000042",
  recordedtime: "2026-03-04T05:06:08.000Z",
};

/** This function gives the sample event with one field changed, or removed when the value is `undefined`. */
export function eventWith(changes: Record<string, unknown>): Record<string, unknown> {
  const entries = Object.entries({ ...eventInput(), ...changes }).filter(([, value]) => value !== undefined);
  return Object.fromEntries(entries);
}

/** A lone surrogate: half of a pair of UTF-16 code units. */
export const LONE: string = String.fromCharCode(0xd800);

/**
 * The bad values of single fields: the field, a name, the value, and true when the JSON Schema of the envelope can
 * state the rule. Each value goes into the sample event with the fields of `STORED`.
 */
export const BAD_VALUES: readonly (readonly [field: keyof EventEnvelope, name: string, value: unknown, inSchema: boolean])[] = [
  ["specversion", "another version", "1.1", true],
  ["specversion", "a number", 1, true],
  ["id", "a short id", "e1-abc", true],
  ["id", "capital hex digits", "e1-C354D8C488F0E48A8ABC822B87176C00", true],
  ["id", "another prefix", "e2-c354d8c488f0e48a8abc822b87176c00", true],
  ["source", "no first slash", "example/site", true],
  ["source", "a last slash", "/example/site/", true],
  ["source", "a capital letter", "/Example/site", true],
  ["source", "an empty text", "", true],
  ["type", "one name", "changed", true],
  ["type", "a capital letter", "document.Changed", true],
  ["type", "an empty name", "document..changed", true],
  ["schemaversion", "zero", 0, true],
  ["schemaversion", "a fraction", 1.5, true],
  ["schemaversion", "a text", "1", true],
  ["schemaversion", "an unsafe number", 2 ** 53, true],
  ["time", "no milliseconds", "2026-03-04T05:06:07Z", true],
  ["time", "an offset", "2026-03-04T05:06:07.089+00:00", true],
  ["time", "a day that the month does not have", "2026-02-30T05:06:07.089Z", false],
  ["time", "hour 24", "2026-03-04T24:00:00.000Z", false],
  ["time", "a number", 1_772_600_767_089, true],
  ["subject", "an empty text", "", true],
  ["subject", "a space at the end", "document/42 ", true],
  ["subject", "a lone surrogate", `document/${LONE}`, true],
  ["subject", "a line break", "document\n42", true],
  ["subject", "a control character", "document\u0000", true],
  ["subject", "a noncharacter", "document\uffff", true],
  ["authid", "a noncharacter of plane 16", "site\u{10ffff}", true],
  ["datacontenttype", "another type", "text/plain", true],
  ["dataref", "a space at the start", " blob/1f", true],
  ["workspace", "an empty text", "", true],
  ["workspace", "a number", 7, true],
  ["partitionkey", "a space at the end", "example ", true],
  ["traceparent", "a trace id of zeros", "00-00000000000000000000000000000000-b7ad6b7169203331-01", true],
  ["traceparent", "a parent id of zeros", "00-0af7651916cd43dd8448eb211c80319c-0000000000000000-01", true],
  ["traceparent", "version 01", "01-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01", true],
  ["traceparent", "capital hex digits", "00-0AF7651916CD43DD8448EB211C80319C-b7ad6b7169203331-01", true],
  ["tracestate", "an empty text", "", true],
  ["tracestate", "513 characters", "a".repeat(513), true],
  ["tracestate", "a character that is not ASCII", "vendor=\u00e9", true],
  ["tracestate", "a space at the end", "vendor=value ", true],
  ["causationid", "a text that is not an id", "42", true],
  ["correlationid", "a text that is not an id", "42", true],
  ["authtype", "an empty text", "", true],
  ["authid", "a number", 7, true],
  ["sequence", "15 digits", "000000000000042", true],
  ["sequence", "a number", 42, true],
  ["recordedtime", "no milliseconds", "2026-03-04T05:06:08Z", true],
];
