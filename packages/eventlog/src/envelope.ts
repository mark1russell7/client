/**
 * The envelope of a durable event: one CloudEvents 1.0 event in the structured JSON form, with extensions.
 *
 * - The extensions give the workspace, the partition key, the position, the trace context and the chain of work.
 * - The decoder refuses each value outside the envelope, and names the path of the first bad field.
 * - The decoder does not change a value. Thus one fact has one form, and its hash is stable.
 * - The decoder reads no clock. The append time is an input.
 *
 * This module has no hash code, no browser import and no Node import.
 */

import { err, ok } from "@mark1russell7/optional";
import { decodeFields, decodeOneOf, decoderOf, isPlainObject, readTime, type DecodeError, type Decoder } from "@mark1russell7/optional/read";
import { TEXT_PATTERN, decodeAbsentOr, decodeCount, decodeExactText, decodePattern, present, problem } from "./read.js";

/** A value of JSON: `null`, a boolean, a finite number, a text, a list or a record of such values. */
export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** The version of CloudEvents of each event. */
export const SPEC_VERSION: "1.0" = "1.0";

/** The content type of the data of each event. */
export const DATA_CONTENT_TYPE: "application/json" = "application/json";

/** The most bytes of the JSON text of the data of an event: 64 KiB. A larger value goes to a blob, and `dataref` names it. */
export const MAX_DATA_BYTES: number = 65_536;

/** The most levels of lists and records in the data of an event. */
export const MAX_DATA_DEPTH: number = 64;

/** The most milliseconds that the time of an event can be after the time of its append: 5 minutes. */
export const MAX_TIME_AHEAD_MS: number = 300_000;

/** The names of the text patterns of the envelope. */
export type EnvelopePattern = "id" | "source" | "type" | "time" | "text" | "traceparent" | "tracestate" | "sequence";

/**
 * The text patterns of the envelope, in the form of JSON Schema. The decoder and the schema file use the same patterns.
 *
 * - `id`: `e1-` and 32 lowercase hex digits.
 * - `source`: a path of lowercase segments, for example `/example/producer`.
 * - `type`: two or more lowercase names with a `.` between them, for example `document.changed`.
 * - `time`: a time of RFC 3339 in UTC with milliseconds.
 * - `text`: a text that is not empty, with no space at its ends, no control character and no noncharacter.
 * - `traceparent`: version 00 of W3C Trace Context. An id of only zeros is not valid.
 * - `tracestate`: 1 to 512 printable ASCII characters.
 * - `sequence`: 16 decimal digits.
 */
export const ENVELOPE_PATTERNS: Readonly<Record<EnvelopePattern, string>> = {
  id: "^e1-[0-9a-f]{32}$",
  source: "^(/[a-z0-9][a-z0-9._-]*)+$",
  type: "^[a-z][a-z0-9-]*(\\.[a-z][a-z0-9-]*)+$",
  time: "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z$",
  text: TEXT_PATTERN,
  traceparent: "^00-(?!0{32})[0-9a-f]{32}-(?!0{16})[0-9a-f]{16}-[0-9a-f]{2}$",
  tracestate: "^[!-~]([ -~]{0,510}[!-~])?$",
  sequence: "^[0-9]{16}$",
};

/**
 * One durable event. The field names are the attribute names of CloudEvents: lowercase letters and digits.
 *
 * The producer gives the fact: `source`, `type`, `schemaversion`, `time`, `subject`, `data`, `workspace` and
 * `causationid`. `buildEvent` sets `specversion`, `id`, `datacontenttype`, `partitionkey` and `correlationid`. The log
 * sets `sequence` and `recordedtime` at the append.
 */
export interface EventEnvelope {
  /** The version of CloudEvents: always `1.0`. */
  readonly specversion: "1.0";
  /** The id of one occurrence of a fact. `eventId` makes it from the source, the type and the key fields. */
  readonly id: string;
  /** A path that names the producer, for example `/example/producer`. */
  readonly source: string;
  /** The name of the event type in the catalog, for example `document.changed`. */
  readonly type: string;
  /** The version of the schema of `data`: a whole number from 1. */
  readonly schemaversion: number;
  /** The time of the fact, not the time of the send: RFC 3339 in UTC with milliseconds. */
  readonly time: string;
  /** The thing that the event is about. */
  readonly subject?: string;
  /** The content type of `data`: always `application/json`. */
  readonly datacontenttype: "application/json";
  /** The payload: a JSON value that is not `null`, of `MAX_DATA_BYTES` or less. */
  readonly data?: JsonValue;
  /** The name of the blob that holds a payload larger than `MAX_DATA_BYTES`. An event has `data` or `dataref`, not the two. */
  readonly dataref?: string;
  /** The workspace of the fact. */
  readonly workspace: string;
  /** The partition of the log. In this version it is equal to `workspace`. */
  readonly partitionkey: string;
  /** The W3C trace context of the span of the producer. */
  readonly traceparent?: string;
  /** The W3C trace state. It needs `traceparent`. */
  readonly tracestate?: string;
  /** The id of the event that caused this event. */
  readonly causationid?: string;
  /** The id of the first event of a chain of work. The first event of a chain has its own id here. */
  readonly correlationid: string;
  /** The kind of the actor that appended the event. */
  readonly authtype?: string;
  /** The id of the actor that appended the event. It needs `authtype`. */
  readonly authid?: string;
  /** The position of the event in its partition: 16 decimal digits. A compare of two texts gives the order. */
  readonly sequence?: string;
  /** The time of the append, in the form of `time`. */
  readonly recordedtime?: string;
}

/** The options of `eventDecoder`. */
export interface EventDecoderOptions {
  /**
   * The time of the append, in milliseconds since 1970-01-01T00:00:00Z. The decoder refuses a `time` that is more
   * than `MAX_TIME_AHEAD_MS` after it. A value that is not a number refuses each event.
   */
  readonly appendTime?: number;
}

/** The UTF-8 encoder of the platform. Node.js and each browser have it, but the library `esnext` of TypeScript does not declare it. */
const Utf8Encoder = (globalThis as unknown as { readonly TextEncoder: new () => { encode(text: string): Uint8Array } }).TextEncoder;

/** This function gives the count of the UTF-8 bytes of a text. */
function utf8Bytes(text: string): number {
  return new Utf8Encoder().encode(text).length;
}

/**
 * This function finds the first node of a value that is not a JSON value. `path` is the path of `value`, and `depth` is
 * the count of the lists and the records around it. The function changes `path` only during its own call.
 */
function jsonProblem(value: unknown, path: (string | number)[], depth: number): DecodeError | undefined {
  if (value === null || typeof value === "boolean") return undefined;
  if (typeof value === "string") return value.isWellFormed() ? undefined : problem([...path], "a text with no lone surrogate", value);
  if (typeof value === "number") return Number.isFinite(value) ? undefined : problem([...path], "a finite number", value);
  if (!Array.isArray(value) && !isPlainObject(value)) return problem([...path], "a JSON value", value);
  if (depth >= MAX_DATA_DEPTH) return problem([...path], `${MAX_DATA_DEPTH} levels or less of lists and records`, value);
  // A list gives each index, also the index of a hole. A record gives its own keys. The cast reads the two in the same way.
  const fields = value as Readonly<Record<string | number, unknown>>;
  const keys: readonly (string | number)[] = Array.isArray(value) ? Array.from(value.keys()) : Object.keys(fields);
  for (const key of keys) {
    path.push(key);
    const bad = typeof key === "string" && !key.isWellFormed() ? problem([...path], "a key with no lone surrogate", key) : jsonProblem(fields[key], path, depth + 1);
    path.pop();
    if (bad !== undefined) return bad;
  }
  return undefined;
}

/** This decoder gives the data of an event: a JSON value that is not `null`. */
const decodeData: Decoder<JsonValue> = (value) => {
  if (value === null) return err(problem([], "a JSON value that is not null", value));
  const bad = jsonProblem(value, [], 0);
  return bad === undefined ? ok(value as JsonValue) : err(bad);
};

/** This decoder gives a time of RFC 3339 in UTC with milliseconds. It refuses a day that its month does not have. */
const decodeUtcTime: Decoder<string> = decoderOf((value) => {
  if (typeof value !== "string") return undefined;
  const time = readTime(value);
  return time !== undefined && new Date(time).toISOString() === value ? value : undefined;
}, "a time in UTC with milliseconds, for example 2026-01-02T03:04:05.678Z");

const decodeId: Decoder<string> = decodePattern(ENVELOPE_PATTERNS.id, "an event id: e1- and 32 lowercase hex digits");

/** This decoder gives a source: a path of lowercase segments, for example `/example/producer`. */
export const decodeSource: Decoder<string> = decodePattern(ENVELOPE_PATTERNS.source, "a path of lowercase segments, for example /example/producer");

/** This decoder gives the name of an event type: two or more lowercase names with a `.` between them. */
export const decodeTypeName: Decoder<string> = decodePattern(ENVELOPE_PATTERNS.type, "two or more lowercase names with a . between them, for example document.changed");

/** The decoder of each field of the envelope. The order of the keys is the order of the checks. */
const ENVELOPE_SHAPE = {
  specversion: decodeOneOf([SPEC_VERSION], "the text 1.0"),
  id: decodeId,
  source: decodeSource,
  type: decodeTypeName,
  schemaversion: decodeCount,
  time: decodeUtcTime,
  subject: decodeAbsentOr(decodeExactText),
  datacontenttype: decodeOneOf([DATA_CONTENT_TYPE], "the text application/json"),
  data: decodeAbsentOr(decodeData),
  dataref: decodeAbsentOr(decodeExactText),
  workspace: decodeExactText,
  partitionkey: decodeExactText,
  traceparent: decodeAbsentOr(decodePattern(ENVELOPE_PATTERNS.traceparent, "a traceparent of version 00 of W3C Trace Context")),
  tracestate: decodeAbsentOr(decodePattern(ENVELOPE_PATTERNS.tracestate, "1 to 512 printable ASCII characters with no space at the ends")),
  causationid: decodeAbsentOr(decodeId),
  correlationid: decodeId,
  authtype: decodeAbsentOr(decodeExactText),
  authid: decodeAbsentOr(decodeExactText),
  sequence: decodeAbsentOr(decodePattern(ENVELOPE_PATTERNS.sequence, "16 decimal digits")),
  recordedtime: decodeAbsentOr(decodeUtcTime),
};

/** The names of the fields of the envelope, in the order of the checks. The decoder refuses each other field. */
export const ENVELOPE_FIELDS: readonly (keyof EventEnvelope)[] = Object.keys(ENVELOPE_SHAPE) as (keyof EventEnvelope)[];

const decodeEnvelopeFields = decodeFields(ENVELOPE_SHAPE, { unknown: "refuse" });

/** This function finds the first broken rule between the fields of an event. Each field alone is good. */
function ruleProblem(event: EventEnvelope, appendTime: number | undefined): DecodeError | undefined {
  if (event.partitionkey !== event.workspace) return problem(["partitionkey"], "the text of workspace", event.partitionkey);
  if (event.data !== undefined && event.dataref !== undefined) return problem(["dataref"], "no dataref in an event with data", event.dataref);
  if (event.tracestate !== undefined && event.traceparent === undefined) return problem(["tracestate"], "no tracestate in an event with no traceparent", event.tracestate);
  if (event.authid !== undefined && event.authtype === undefined) return problem(["authid"], "no authid in an event with no authtype", event.authid);
  if (event.data !== undefined && utf8Bytes(JSON.stringify(event.data)) > MAX_DATA_BYTES) return problem(["data"], `data of ${MAX_DATA_BYTES} bytes or less`, event.data);
  const time = Date.parse(event.time);
  // The log sets `recordedtime` to the time of the append. Thus a stored event keeps the rule of the append.
  if (event.recordedtime !== undefined && time - Date.parse(event.recordedtime) > MAX_TIME_AHEAD_MS) return problem(["time"], "a time of 5 minutes or less after recordedtime", event.time);
  // The compare is false for a value that is not a number. Thus a bad append time refuses the event.
  if (appendTime !== undefined && !(time - appendTime <= MAX_TIME_AHEAD_MS)) return problem(["time"], "a time of 5 minutes or less after the append time", event.time);
  return undefined;
}

/**
 * This function makes a decoder of an event. The decoder gives the event, or the path of its first bad field.
 *
 * The decoder examines each field, then the rules between the fields:
 * - `partitionkey` is equal to `workspace`.
 * - An event has `data` or `dataref`, not the two.
 * - `tracestate` needs `traceparent`, and `authid` needs `authtype`.
 * - The JSON text of `data` has `MAX_DATA_BYTES` or less.
 * - `time` is `MAX_TIME_AHEAD_MS` or less after `recordedtime`, and after the append time of the options.
 */
export function eventDecoder(options: EventDecoderOptions = {}): Decoder<EventEnvelope> {
  return (value) => {
    const fields = decodeEnvelopeFields(value);
    if (fields.tag === "err") return fields;
    const event: EventEnvelope = present(fields.value);
    const bad = ruleProblem(event, options.appendTime);
    return bad === undefined ? ok(event) : err(bad);
  };
}

/** This decoder gives an event, or the path of its first bad field. It has no append time. */
export const decodeEvent: Decoder<EventEnvelope> = eventDecoder();
