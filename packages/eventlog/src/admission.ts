/**
 * The checks of an append that each backend shares: the envelope, the catalog entry, the producer, the schema of the
 * data and the access rule. The result is the event as the log keeps it, or the reason of the refusal.
 *
 * This module has no browser and no Node import.
 */

import { isRecord, type DecodeError } from "@mark1russell7/optional/read";
import { schemaChecker, type SchemaChecker } from "@mark1russell7/optional/schema";
import { type LogRecord } from "@mark1russell7/sqlite/portable";
import { type EventTypeEntry } from "./catalog.js";
import { eventDecoder, type EventEnvelope } from "./envelope.js";
import { checkEventOfType, encodeEvent, eventHash } from "./identity.js";
import { problem } from "./read.js";

/** The fields that only the log sets. An append refuses an event that has one of them. */
export const LOG_FIELDS: readonly (keyof EventEnvelope)[] = ["sequence", "recordedtime", "authtype", "authid"];

/** The highest count of events of one append. */
export const MAX_APPEND_EVENTS: number = 500;

/** The reason of a refused event. */
export type RefusedCode =
  /** The event is not a valid envelope, or its time is too far after the append time. */
  | "INVALID"
  /** The event has a field that only the log sets. */
  | "LOG_FIELD"
  /** The catalog has no entry for the type of the event. */
  | "TYPE_UNKNOWN"
  /** The catalog entry refuses the event: its version, its producer, its source or its id. */
  | "TYPE_MISMATCH"
  /** The data of the event does not agree with the schema of its version. */
  | "DATA_SCHEMA"
  /** The access rule of the caller refuses the workspace of the event. */
  | "WORKSPACE_DENIED"
  /** The producer has no bytes left in its budget of the day. */
  | "BUDGET"
  /** The time of the event is in a range that a prune removed. The log does not add such an event again. */
  | "PRUNED_RANGE";

/**
 * The result of one event of an append.
 *
 * - `added`: the log wrote the event at `sequence`.
 * - `duplicate`: the log has an event with the same id and the same hash at `sequence`. Nothing changed.
 * - `conflict`: the log has a different event with the same id at `sequence`. Nothing changed.
 * - `redacted`: the log has a redacted event with the same id at `sequence`. Nothing changed.
 * - `refused`: the log refused the event for `code`. `problem` gives the path of the bad field. The log changes no event.
 */
export type AppendResult =
  | { readonly kind: "added" | "duplicate" | "conflict" | "redacted"; readonly id: string; readonly partition: string; readonly sequence: string }
  | { readonly kind: "refused"; readonly id?: string; readonly code: RefusedCode; readonly problem: DecodeError };

/** The actor that appends: the producer of the catalog, and the kind and the id of the actor that the host proved. */
export interface Appender {
  /** The id of the producer in the catalog entries. */
  readonly producer: string;
  /** The kind of the actor, for example `service` or `person`. The log puts it in `authtype`. */
  readonly authtype: string;
  /** The id of the actor. The log puts it in `authid`. */
  readonly authid: string;
  /** The access rule of the caller. The log refuses an event of a workspace that it refuses. The default accepts each workspace. */
  readonly canWrite?: ((workspace: string) => boolean) | undefined;
}

/** The pattern of the id of a consumer and of a producer. */
export const ACTOR_ID: RegExp = /^[a-z0-9][a-z0-9._:/-]{0,127}$/u;

/** The UTF-8 encoder of the platform. */
const Utf8Encoder = (globalThis as unknown as { readonly TextEncoder: new () => { encode(text: string): Uint8Array } }).TextEncoder;

/** One stored row: the event, its hash, the producer and the count of its bytes. */
export interface StoredEvent extends LogRecord {
  readonly hash: string;
  readonly producer: string;
  readonly bytes: number;
  readonly event: EventEnvelope;
}

/** This function gives the `sequence` text of a position: 16 decimal digits. */
export function sequenceText(position: number): string {
  return String(position).padStart(16, "0");
}

/** The checkers of the data of each type and version. */
type Checkers = ReadonlyMap<string, ReadonlyMap<number, SchemaChecker>>;

/** This function makes the checkers of the catalog. It throws on a schema that the checker does not support. */
function catalogCheckers(catalog: readonly EventTypeEntry[]): Checkers {
  const checkers = new Map<string, Map<number, SchemaChecker>>();
  for (const entry of catalog) {
    if (checkers.has(entry.type)) throw new Error(`The catalog has the type ${entry.type} two times.`);
    const versions = new Map<number, SchemaChecker>();
    for (const version of entry.versions) {
      const checker = schemaChecker(version.schema);
      if (checker.tag === "err") throw new Error(`The schema of version ${String(version.version)} of ${entry.type} is not valid: ${JSON.stringify(checker.error)}`);
      versions.set(version.version, checker.value);
    }
    checkers.set(entry.type, versions);
  }
  return checkers;
}

/** This function tells if a topic has a type: its name, a prefix, for example `document.*`, or `*`. */
export function hasType(types: readonly string[], type: string): boolean {
  return types.some((one) => one === "*" || one === type || (one.endsWith(".*") && type.startsWith(one.slice(0, -1))));
}

/** This function gives the refused result of an event in a range that a prune removed. */
export function prunedRange(event: EventEnvelope, lowWater: string): AppendResult {
  return refused("PRUNED_RANGE", problem(["time"], `a time after the pruned range, which ends at ${lowWater}`, event.time), event.id);
}

/** This function gives a refused result. */
function refused(code: RefusedCode, bad: DecodeError, id?: string): AppendResult {
  return id === undefined ? { kind: "refused", code, problem: bad } : { kind: "refused", id, code, problem: bad };
}

/** The input of one admission: the appender and the time of the append. */
export interface Admission {
  readonly appender: Appender;
  readonly appendTime: number;
  readonly recordedtime: string;
}

/** This function starts an append. It throws a `RangeError` for too many events or a bad id of the producer. */
export function startAppend(count: number, appender: Appender, appendTime: number): Admission {
  if (count > MAX_APPEND_EVENTS) throw new RangeError(`An append has at most ${String(MAX_APPEND_EVENTS)} events, not ${String(count)}.`);
  if (!ACTOR_ID.test(appender.producer)) throw new RangeError(`The producer id ${appender.producer} is not valid.`);
  return { appender, appendTime, recordedtime: new Date(appendTime).toISOString() };
}

/** This function makes the checks of a catalog. It throws on a type that comes two times, and on a schema that the checker does not support. */
export function admissionOf(catalog: readonly EventTypeEntry[]): (input: unknown, admission: Admission) => StoredEvent | AppendResult {
  const entries = new Map(catalog.map((entry) => [entry.type, entry] as const));
  const checkers = catalogCheckers(catalog);
  /** This function examines one event before the write. */
  return (input, { appender, appendTime, recordedtime }) => {
    if (isRecord(input)) {
      const field = LOG_FIELDS.find((name) => input[name] !== undefined);
      if (field !== undefined) return refused("LOG_FIELD", problem([field], "no value: the log sets this field", input[field]), typeof input["id"] === "string" ? input["id"] : undefined);
    }
    const decoded = eventDecoder({ appendTime })(input);
    if (decoded.tag === "err") return refused("INVALID", decoded.error, isRecord(input) && typeof input["id"] === "string" ? input["id"] : undefined);
    const event = decoded.value;
    const entry = entries.get(event.type);
    if (entry === undefined) return refused("TYPE_UNKNOWN", problem(["type"], "a type of the catalog", event.type), event.id);
    const typed = checkEventOfType(event, entry, { producer: appender.producer });
    if (typed.tag === "err") return refused("TYPE_MISMATCH", typed.error, event.id);
    const checker = checkers.get(event.type)?.get(event.schemaversion);
    if (checker !== undefined && event.data !== undefined) {
      const data = checker(event.data);
      if (data.tag === "err") {
        // The checker gives one error or more. The last entry of the list is a general problem for a list with no error.
        const first = [...data.error.map((one) => ({ ...one, path: ["data", ...one.path] })), problem(["data"], "data of the schema", event.data)][0]!;
        return refused("DATA_SCHEMA", first, event.id);
      }
    }
    if (appender.canWrite !== undefined && !appender.canWrite(event.workspace)) return refused("WORKSPACE_DENIED", problem(["workspace"], "a workspace that the appender can write", event.workspace), event.id);
    const stored: EventEnvelope = { ...event, authtype: appender.authtype, authid: appender.authid, recordedtime };
    const bytes = new Utf8Encoder().encode(encodeEvent(stored)).length;
    return { id: event.id, at: recordedtime, type: event.type, hash: eventHash(stored), producer: appender.producer, bytes, event: stored };
  };
}

/** This function gives the text of the dead letter of a refused event or a conflict, or `undefined` for a result with none. */
export function deadLetterOf(result: AppendResult): { readonly id: string; readonly sequence?: string; readonly error: string } | undefined {
  if (result.kind === "conflict") return { id: result.id, sequence: result.sequence, error: "CONFLICT: a different event has this id" };
  // The budget stops a producer that floods the file, so a refusal of the budget leaves no dead letter.
  if (result.kind !== "refused" || result.code === "BUDGET") return undefined;
  return { id: result.id ?? "", error: `${result.code}: ${result.problem.path.join(".")}: ${result.problem.expected}` };
}

/** This function gives the refusal of an event whose bytes are above the budget of the day of its producer. */
export function overBudget(row: StoredEvent, budget: number, day: string, bytes: number): AppendResult {
  return refused("BUDGET", problem([], `at most ${String(budget)} bytes of the producer in the day ${day}`, bytes), row.id);
}
