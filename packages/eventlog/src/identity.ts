/**
 * The identity of an event: its key, its id and its hash, and the checks of an event against its catalog entry.
 *
 * - The id names one occurrence of a fact. It comes from the source, the type and the key fields of the type.
 * - The hash is the content hash of the envelope without the fields of the log and of the trace.
 * - Two builds of one fact give one id and one hash. Thus a log tells a duplicate from a conflict.
 *
 * The canonical JSON (RFC 8785) and the SHA-256 hash come from `@mark1russell7/rigor-generators`.
 */

import { err, flatMapResult, ok, tryCatch, type Result } from "@mark1russell7/optional";
import { decodeError, fieldOf, type DecodeError } from "@mark1russell7/optional/read";
import { canonicalHash, canonicalJson } from "@mark1russell7/rigor-generators";
import { keySegments, type EventTypeEntry } from "./catalog.js";
import { DATA_CONTENT_TYPE, SPEC_VERSION, decodeEvent, eventDecoder, type EventDecoderOptions, type EventEnvelope, type JsonValue } from "./envelope.js";
import { present } from "./read.js";

/** The start of each event id. The number is the version of the id rule. */
export const ID_PREFIX: string = "e1-";

/** The fields that the hash of an event does not read: the fields of the log and of the trace. */
export const HASH_SKIPPED_FIELDS: readonly (keyof EventEnvelope)[] = ["sequence", "recordedtime", "traceparent", "tracestate"];

/** An id of the correct form that no event has. `buildEvent` uses it before it knows the id. */
const NO_ID: string = ID_PREFIX + "0".repeat(32);

/**
 * The fact of an event, as its producer gives it. `buildEvent` adds the fields that come from the fact or from the
 * catalog entry: `specversion`, `id`, `type`, `datacontenttype`, `partitionkey` and `correlationid`.
 */
export interface EventFact {
  /** A path that names the producer, for example `/example/producer`. */
  readonly source: string;
  /** The version of the schema of `data`. */
  readonly schemaversion: number;
  /** The time of the fact, from its source record: RFC 3339 in UTC with milliseconds. */
  readonly time: string;
  /** The workspace of the fact. */
  readonly workspace: string;
  /** The thing that the event is about. */
  readonly subject?: string;
  /** The payload. */
  readonly data?: JsonValue;
  /** The name of the blob that holds a large payload. */
  readonly dataref?: string;
  /** The id of the event that caused this event. */
  readonly causationid?: string;
  /** The id of the first event of the chain of work. An absent value gives the id of this event. */
  readonly correlationid?: string;
  /** The W3C trace context of the span of the producer. */
  readonly traceparent?: string;
  /** The W3C trace state. */
  readonly tracestate?: string;
  /** The kind of the actor. */
  readonly authtype?: string;
  /** The id of the actor. */
  readonly authid?: string;
}

/** The options of a check of an event against its catalog entry. */
export interface TypeCheckOptions {
  /** The id of the producer that appends the event. An absent value accepts a source of each producer of the type. */
  readonly producer?: string;
}

/**
 * This function gives the key of an event: the values of the key fields of its type, in the order of `key`. A key
 * field with no value gives an error with the path of the field. Thus a wrong path in a catalog entry does not make
 * a key that is too coarse.
 */
export function eventKey(event: EventEnvelope, key: readonly string[]): Result<readonly JsonValue[], DecodeError> {
  const values: JsonValue[] = [];
  for (const field of key) {
    const segments = keySegments(field);
    let value: unknown = event;
    for (const segment of segments) value = fieldOf(value, segment);
    if (value === undefined) return err(decodeError(segments, "a value of the key field", value));
    // Each value of a decoded envelope is a JSON value.
    values.push(value as JsonValue);
  }
  return ok(values);
}

/**
 * This function gives the id of one occurrence of a fact. The id is `e1-` and the first 32 hex digits of a SHA-256
 * hash. The hash reads the canonical JSON of `[source, type, key]`. A producer does not give an id.
 */
export function eventId(source: string, type: string, key: readonly JsonValue[]): string {
  return ID_PREFIX + canonicalHash([source, type, key]).slice(0, 32);
}

/**
 * This function gives the hash of an event: the content hash of the envelope without `HASH_SKIPPED_FIELDS`. A second
 * send of a fact under a new trace has the same hash. Thus it is a duplicate, not a conflict.
 */
export function eventHash(event: EventEnvelope): string {
  const skipped: ReadonlySet<string> = new Set(HASH_SKIPPED_FIELDS);
  return canonicalHash(Object.fromEntries(Object.entries(event).filter(([field]) => !skipped.has(field))));
}

/** This function gives the JSON text of an event, in the canonical form. One event has one text. */
export function encodeEvent(event: EventEnvelope): string {
  return canonicalJson(event);
}

/**
 * This function reads an event from a JSON text. It gives the event, or the path of its first bad field. A text that
 * is not JSON gives an error with an empty path.
 */
export function parseEvent(text: string, options: EventDecoderOptions = {}): Result<EventEnvelope, DecodeError> {
  const value = tryCatch(
    (): unknown => JSON.parse(text),
    () => decodeError([], "a JSON text", text),
  );
  return flatMapResult(value, eventDecoder(options));
}

/** This function finds the first field of an event that its catalog entry refuses, without the id. */
function typeProblem(event: EventEnvelope, entry: EventTypeEntry, producer: string | undefined): DecodeError | undefined {
  if (event.type !== entry.type) return decodeError(["type"], `the type ${entry.type}`, event.type);
  const version = entry.versions.find((candidate) => candidate.version === event.schemaversion);
  if (version === undefined || version.retired === true) return decodeError(["schemaversion"], "a version of the type that is not retired", event.schemaversion);
  // With no producer in the options, each producer of the type is a candidate.
  const producers = entry.producers.filter((candidate) => producer === undefined || candidate.id === producer);
  if (producers.length === 0) return decodeError([], `a producer of the type ${entry.type}`, producer);
  if (!producers.some((candidate) => candidate.sources.includes(event.source))) return decodeError(["source"], "a source of the producer", event.source);
  return undefined;
}

/**
 * This function examines an event against the catalog entry of its type. It gives the event, or the path of the first
 * bad field.
 *
 * - `type` is the type of the entry.
 * - `schemaversion` is a version of the entry that is not retired.
 * - `source` is a source of the producer of the options, or of a producer of the entry.
 * - `id` is the id of the key fields of the event.
 *
 * A producer that the entry does not name gives an error with an empty path. This function does not examine `data`
 * against the schema of its version.
 */
export function checkEventOfType(event: EventEnvelope, entry: EventTypeEntry, options: TypeCheckOptions = {}): Result<EventEnvelope, DecodeError> {
  const bad = typeProblem(event, entry, options.producer);
  if (bad !== undefined) return err(bad);
  const key = eventKey(event, entry.key);
  if (key.tag === "err") return key;
  return event.id === eventId(event.source, event.type, key.value) ? ok(event) : err(decodeError(["id"], "the id of the key fields of the event", event.id));
}

/**
 * This function builds the event of a fact, with the id of its key fields. It gives the event, or the path of the
 * first bad field of the fact.
 *
 * - The type comes from the catalog entry, and `partitionkey` is equal to `workspace`.
 * - An absent `correlationid` gives the id of the event: the event is the first of its chain.
 * - Two builds of one fact give one id and one hash.
 */
export function buildEvent(entry: EventTypeEntry, fact: EventFact, options: TypeCheckOptions = {}): Result<EventEnvelope, DecodeError> {
  const draft = decodeEvent(
    present({
      specversion: SPEC_VERSION,
      id: NO_ID,
      source: fact.source,
      type: entry.type,
      schemaversion: fact.schemaversion,
      time: fact.time,
      subject: fact.subject,
      datacontenttype: DATA_CONTENT_TYPE,
      data: fact.data,
      dataref: fact.dataref,
      workspace: fact.workspace,
      partitionkey: fact.workspace,
      traceparent: fact.traceparent,
      tracestate: fact.tracestate,
      causationid: fact.causationid,
      correlationid: fact.correlationid ?? NO_ID,
      authtype: fact.authtype,
      authid: fact.authid,
    }),
  );
  if (draft.tag === "err") return draft;
  const bad = typeProblem(draft.value, entry, options.producer);
  if (bad !== undefined) return err(bad);
  const key = eventKey(draft.value, entry.key);
  if (key.tag === "err") return key;
  const id = eventId(draft.value.source, entry.type, key.value);
  return ok({ ...draft.value, id, correlationid: fact.correlationid ?? id });
}
