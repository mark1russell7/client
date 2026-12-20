/**
 * The log of durable events: append, read, the positions of consumers and their acknowledgements.
 *
 * - The log is one table of a SQLite connection of the caller. The typed event log of `@mark1russell7/sqlite` holds the
 *   events. Thus an event id is unique in the file, the head does not go down, and no position comes two times.
 * - The append examines the envelope of each event, the catalog entry of its type, its producer and the schema of its data.
 *   Then it examines the access rule of the caller and the daily byte budget of the producer.
 * - The log sets `recordedtime`, `authtype` and `authid`. A read sets `sequence` from the position.
 * - A sweep removes old events by the retention rule of their types, and a redaction removes the body of one event. Both use
 *   the functions of `@mark1russell7/sqlite`, so the head does not go down and no position comes two times.
 * - A refused event and a conflict leave a dead letter of the producer, with no body.
 * - The caller gives the clock, the catalog and the access rule. The log reads no clock and evaluates no scope rule.
 *
 * This module uses only the portable entry of `@mark1russell7/sqlite`, so it operates on each SQLite connection.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import { isRecord, type DecodeError } from "@mark1russell7/optional/read";
import { schemaChecker, type SchemaChecker } from "@mark1russell7/optional/schema";
import { eventLog, migrate, readTransaction, transaction, type EventLog, type LogRecord, type Nested, type PruneRecord, type Redaction, type SqlConnection, type SqlStatement } from "@mark1russell7/sqlite/portable";
import { type EventTypeEntry } from "./catalog.js";
import { CURSOR_UNKNOWN, cursorPosition, encodeCursor } from "./cursor.js";
import { openDeadLetters, DEAD_LETTER_STEP, type DeadLetters } from "./dead-letters.js";
import { decodeEvent, eventDecoder, MAX_TIME_AHEAD_MS, type EventEnvelope } from "./envelope.js";
import { checkEventOfType, encodeEvent, eventHash } from "./identity.js";
import { problem } from "./read.js";
import { observeOperation } from "./telemetry.js";

/** The highest count of events of one append. */
export const MAX_APPEND_EVENTS: number = 500;

/** The highest count of events of one read. */
export const MAX_READ_EVENTS: number = 1000;

/** The count of events of a read with no limit. */
export const DEFAULT_READ_EVENTS: number = 100;

/** The bytes that one producer can append in one UTC day when the options give no budget: 64 MiB. */
export const DEFAULT_DAILY_BYTES: number = 64 * 1024 * 1024;

/** The fields that only the log sets. An append refuses an event that has one of them. */
export const LOG_FIELDS: readonly (keyof EventEnvelope)[] = ["sequence", "recordedtime", "authtype", "authid"];

/** The pattern of the name of a table of the log. */
const TABLE_NAME: RegExp = /^[a-z][a-z0-9_]{0,39}$/u;

/** The pattern of the id of a consumer and of a producer. */
const ACTOR_ID: RegExp = /^[a-z0-9][a-z0-9._:/-]{0,127}$/u;

/** The UTF-8 encoder of the platform. */
const Utf8Encoder = (globalThis as unknown as { readonly TextEncoder: new () => { encode(text: string): Uint8Array } }).TextEncoder;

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

/** The topic of a read. */
export interface Topic {
  /** The types: a name, a prefix, for example `document.*`, or `*` for each type. A list with no item gives no event. */
  readonly types: readonly string[];
  /** The workspaces. An absent value gives each workspace that the reader can read. */
  readonly workspaces?: readonly string[] | undefined;
  /** The start of the subject. An absent value gives each subject. */
  readonly subjectPrefix?: string | undefined;
}

/** The request of a read. */
export interface ReadRequest {
  readonly topic: Topic;
  /** The cursor of the last read. An absent value starts at the first event. */
  readonly cursor?: string | undefined;
  /** The highest count of events: 1 to `MAX_READ_EVENTS`. The default is `DEFAULT_READ_EVENTS`. */
  readonly limit?: number | undefined;
  /** The workspaces that the reader can read, from the access rule of the caller: a list, or `all`. */
  readonly readable: readonly string[] | "all";
}

/** The answer of a read: the events in the order of the log, the cursor of the next read, and the cursor of the head. */
export interface ReadPage {
  readonly events: readonly EventEnvelope[];
  /** The cursor of the next read. When the page has fewer events than the limit, it is the head at the time of the read. */
  readonly next: string;
  /** The cursor of the last event of the log at the time of the read. */
  readonly head: string;
  /** The prunes that removed events of the topic after the cursor of the read. It is absent when there is none. */
  readonly pruned?: readonly PrunedRange[] | undefined;
}

/** A range that a prune removed: the events of a type with a time of the record at or before `through`. */
export interface PrunedRange {
  /** The type, or `*` for each type. */
  readonly type: string;
  readonly through: string;
}

/** The answer of one sweep: the record of each prune, and `more` when a limit stopped a prune. */
export interface SweepReport {
  readonly records: readonly PruneRecord[];
  readonly more: boolean;
}

/** The position of one consumer: its cursor, its position, the count of events after it and the time of its last ack. */
export interface ConsumerPosition {
  readonly consumer: string;
  readonly cursor: string;
  readonly position: number;
  readonly lag: number;
  readonly at: string;
}

/** The options of `openLog`. */
export interface LogOptions {
  /** The connection. The log does not close it. */
  readonly db: SqlConnection;
  /** The catalog entries. The log reads the type of an event here. */
  readonly catalog: readonly EventTypeEntry[];
  /** The clock: the time in milliseconds since 1970-01-01T00:00:00Z. */
  readonly now: () => number;
  /** The name of the table of the events. The default is `events`. The log adds the tables `<table>_meta`, `<table>_consumers` and `<table>_usage`. */
  readonly table?: string | undefined;
  /** The bytes that a producer can append in one UTC day. The default is `DEFAULT_DAILY_BYTES` for each producer. */
  readonly dailyBytes?: ((producer: string) => number) | undefined;
  /** This function makes the id of a new log. The default is `crypto.randomUUID`. */
  readonly newLogId?: (() => string) | undefined;
  /** What a call in a transaction of the caller does: `refuse` (the default) or `savepoint`. Refer to `transaction` of `@mark1russell7/sqlite`. */
  readonly nested?: Nested | undefined;
  /** This function is the ring of a doorbell. The log starts it after an append that added an event. */
  readonly onAppend?: (() => void) | undefined;
}

/** An open log. */
export interface Log {
  /** The id of the log. Each cursor of the log has it. */
  readonly id: string;
  /** This function appends events in one transaction, and gives the result of each event in order. It throws a `RangeError` for more than `MAX_APPEND_EVENTS` events. */
  append(events: readonly unknown[], appender: Appender): readonly AppendResult[];
  /** This function reads the events of a topic after a cursor. A cursor of another log gives `CURSOR_UNKNOWN`. */
  read(request: ReadRequest): Result<ReadPage, typeof CURSOR_UNKNOWN>;
  /** This function gives the cursor of the last event of the log. */
  head(): string;
  /** This function keeps the cursor of a consumer. A cursor before the kept cursor changes nothing. */
  ack(consumer: string, cursor: string): Result<ConsumerPosition, typeof CURSOR_UNKNOWN>;
  /** This function gives the positions of the consumers, by id. */
  positions(): readonly ConsumerPosition[];
  /** This function gives the position of one consumer, or `undefined` for a consumer with no ack. */
  position(consumer: string): ConsumerPosition | undefined;
  /** This function gives the event with an id. It gives `undefined` for an unknown, pruned or redacted event. */
  get(id: string): EventEnvelope | undefined;
  /** The dead letters of the producers and the consumers. */
  readonly deadLetters: DeadLetters;
  /**
   * This function removes the events that are older than the retention rule of their type. A type with `keep` stays.
   * `limit` is the highest count of events of one type in one call, so a call holds the write lock for a short time.
   */
  sweep(options?: { readonly limit?: number | undefined }): SweepReport;
  /** This function gives the record of each prune, in order. */
  prunes(): readonly PruneRecord[];
  /**
   * This function replaces the body of one event with a stub. The event keeps its id and its position, and no read gives
   * it. It gives `undefined` when the log does not have the id.
   */
  redact(id: string, reason: string): Redaction | undefined;
}

/** One stored row: the event, its hash, the producer and the count of its bytes. */
interface StoredEvent extends LogRecord {
  readonly hash: string;
  readonly producer: string;
  readonly bytes: number;
  readonly event: EventEnvelope;
}

/** This function reads a stored row. It throws on a row that is not a stored event, so the log reports the bad position. */
function parseStored(value: unknown): StoredEvent {
  if (!isRecord(value)) throw new TypeError("a stored event is a record");
  const { id, at, type, hash, producer, bytes } = value;
  const event = decodeEvent(value["event"]);
  if (event.tag === "err") throw new TypeError(`a stored event has a bad field: ${JSON.stringify(event.error)}`);
  if (typeof id !== "string" || typeof at !== "string" || typeof type !== "string" || typeof hash !== "string" || typeof producer !== "string" || typeof bytes !== "number") {
    throw new TypeError("a stored event has a bad field of the log");
  }
  if (id !== event.value.id || type !== event.value.type || at !== event.value.recordedtime) throw new TypeError("a stored event does not agree with its envelope");
  return { id, at, type, hash, producer, bytes, event: event.value };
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

/** The steps of the tables of the log, after the table of the events. The part of the schema versions is `eventlog:<table>`. */
function logSteps(table: string, newLogId: () => string): readonly ((db: SqlConnection) => void)[] {
  return [
    (db) => {
      db.exec(`CREATE TABLE ${table}_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT`);
      db.prepare(`INSERT INTO ${table}_meta (key, value) VALUES ('log', ?)`).run(newLogId());
      db.exec(`CREATE TABLE ${table}_consumers (consumer TEXT PRIMARY KEY, position INTEGER NOT NULL, at TEXT NOT NULL) STRICT`);
      db.exec(`CREATE TABLE ${table}_usage (producer TEXT NOT NULL, day TEXT NOT NULL, bytes INTEGER NOT NULL, PRIMARY KEY (producer, day)) STRICT`);
      db.exec(`CREATE INDEX ${table}_workspace ON ${table} (json_extract(body, '$.event.workspace'), seq)`);
    },
    (db) => db.exec(DEAD_LETTER_STEP(table)),
  ];
}

/** This function tells if a topic has a type: its name, a prefix, for example `document.*`, or `*`. */
function hasType(types: readonly string[], type: string): boolean {
  return types.some((one) => one === "*" || one === type || (one.endsWith(".*") && type.startsWith(one.slice(0, -1))));
}

/** This function gives the refused result of an event in a range that a prune removed. */
function prunedRange(event: EventEnvelope, lowWater: string): AppendResult {
  return refused("PRUNED_RANGE", problem(["time"], `a time after the pruned range, which ends at ${lowWater}`, event.time), event.id);
}

/** This function gives a refused result. */
function refused(code: RefusedCode, bad: DecodeError, id?: string): AppendResult {
  return id === undefined ? { kind: "refused", code, problem: bad } : { kind: "refused", id, code, problem: bad };
}

/**
 * This function gives a statement that the connection prepares at its first use, not at the open. A connection with
 * the trace of `@mark1russell7/sqlite/otel` gives no span at any time to a statement that it prepares before the SDK
 * starts.
 */
function preparedAtUse(db: SqlConnection, sql: string): () => SqlStatement {
  let statement: SqlStatement | undefined;
  return () => (statement ??= db.prepare(sql));
}

/**
 * This function opens the log in a table of a connection. The first open makes the tables and the id of the log. It
 * throws when the catalog has a type two times or a schema that the checker does not support.
 *
 * The log prepares each of its statements at its first use. The event log of `@mark1russell7/sqlite` prepares its
 * append statements at the open. Thus open the log after the SDK starts, so that an append gets the spans of its
 * statements.
 */
export function openLog(options: LogOptions): Log {
  const { db, now } = options;
  const table = options.table ?? "events";
  if (!TABLE_NAME.test(table)) throw new Error(`The table name ${table} is not small letters, digits and "_", with a letter first.`);
  const entries = new Map(options.catalog.map((entry) => [entry.type, entry] as const));
  const checkers = catalogCheckers(options.catalog);
  const dailyBytes = options.dailyBytes ?? (() => DEFAULT_DAILY_BYTES);
  const nested = options.nested ?? "refuse";
  const store: EventLog<StoredEvent> = eventLog<StoredEvent>(db, { parse: parseStored, table, equal: (stored, event) => stored.hash === event.hash, nested });
  migrate(db, logSteps(table, options.newLogId ?? (() => crypto.randomUUID())), { part: `eventlog:${table}`, name: `event log ${table}` });
  const id = (db.prepare(`SELECT value FROM ${table}_meta WHERE key = 'log'`).get() as { value: string }).value;

  const deadLetters = openDeadLetters(db, { table, now, nested });
  const usageOf = preparedAtUse(db, `SELECT bytes FROM ${table}_usage WHERE producer = ? AND day = ?`);
  const addUsage = preparedAtUse(db, `INSERT INTO ${table}_usage (producer, day, bytes) VALUES (?, ?, ?) ON CONFLICT (producer, day) DO UPDATE SET bytes = bytes + excluded.bytes`);
  const readRows = preparedAtUse(
    db,
    `SELECT seq, body FROM ${table} WHERE seq > ? AND redacted IS NULL ` +
      `AND (? IS NULL OR json_extract(body, '$.event.workspace') IN (SELECT value FROM json_each(?))) ` +
      `AND (? = 1 OR EXISTS (SELECT 1 FROM json_each(?) AS t WHERE ${table}.type = t.value ` +
      `OR (substr(t.value, -2) = '.*' AND substr(${table}.type, 1, length(t.value) - 1) = substr(t.value, 1, length(t.value) - 1)))) ` +
      `AND (? IS NULL OR substr(json_extract(body, '$.event.subject'), 1, length(?)) = ?) ` +
      `ORDER BY seq LIMIT ?`,
  );
  const ackRow = preparedAtUse(
    db,
    `INSERT INTO ${table}_consumers (consumer, position, at) VALUES (?, ?, ?) ` +
      `ON CONFLICT (consumer) DO UPDATE SET position = max(position, excluded.position), at = excluded.at`,
  );
  const consumerRow = preparedAtUse(db, `SELECT consumer, position, at FROM ${table}_consumers WHERE consumer = ?`);
  const consumerRows = preparedAtUse(db, `SELECT consumer, position, at FROM ${table}_consumers ORDER BY consumer`);
  const lagOf = preparedAtUse(db, `SELECT count(*) AS n FROM ${table} WHERE seq > ? AND redacted IS NULL`);
  const prunesAfter = preparedAtUse(db, `SELECT types, through FROM ${table}_prunes WHERE count > 0 AND last > ? ORDER BY n`);
  const removable = preparedAtUse(db, `SELECT 1 AS one FROM ${table} WHERE type = ? AND at <= ? AND seq < ? LIMIT 1`);

  /** This function examines one event before the write. It gives the stored row, or a refused result. */
  const prepare = (input: unknown, appender: Appender, appendTime: number, recordedtime: string): StoredEvent | AppendResult => {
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

  const append = (events: readonly unknown[], appender: Appender): readonly AppendResult[] => {
    if (events.length > MAX_APPEND_EVENTS) throw new RangeError(`An append has at most ${String(MAX_APPEND_EVENTS)} events, not ${String(events.length)}.`);
    if (!ACTOR_ID.test(appender.producer)) throw new RangeError(`The producer id ${appender.producer} is not valid.`);
    const appendTime = now();
    const recordedtime = new Date(appendTime).toISOString();
    const day = recordedtime.slice(0, 10);
    const budget = dailyBytes(appender.producer);
    const prepared = events.map((input) => prepare(input, appender, appendTime, recordedtime));
    const rows = prepared.filter((one): one is StoredEvent => "event" in one);
    const written = store.appendAll<AppendResult>(rows, (row) => {
      // The sqlite home compares the time of the record. A late copy of a removed event has a new time of the record, so
      // the log compares the time of the fact too. A removed event had a time at most `MAX_TIME_AHEAD_MS` after its record.
      const lowWater = store.lowWater(row.type);
      if (lowWater !== undefined && Date.parse(row.event.time) <= Date.parse(lowWater) + MAX_TIME_AHEAD_MS) return prunedRange(row.event, lowWater);
      const used = (usageOf().get(row.producer, day) as { bytes: number } | undefined)?.bytes ?? 0;
      if (used + row.bytes > budget) return refused("BUDGET", problem([], `at most ${String(budget)} bytes of the producer in the day ${day}`, used + row.bytes), row.id);
      addUsage().run(row.producer, day, row.bytes);
      return undefined;
    });
    let next = 0;
    const results = prepared.map((one): AppendResult => {
      if (!("event" in one)) return one;
      // `appendAll` gives one result for each row, in order.
      const result = written[next++]!;
      if (result.kind === "refused") return result.problem;
      if (result.kind === "pruned") return prunedRange(one.event, result.lowWater);
      return { kind: result.kind, id: one.id, partition: one.event.partitionkey, sequence: sequenceText(result.seq) };
    });
    keepDeadLetters(appender.producer, results);
    if (results.some((result) => result.kind === "added")) options.onAppend?.();
    return results;
  };

  /**
   * This function keeps a dead letter for each conflict and each refused event. A refusal of the budget leaves none,
   * because the budget stops a producer that floods the file. The dead letter has no body.
   */
  const keepDeadLetters = (producer: string, results: readonly AppendResult[]): void => {
    for (const result of results) {
      if (result.kind === "conflict") deadLetters.add("producer", producer, { id: result.id, sequence: result.sequence, error: "CONFLICT: a different event has this id" });
      else if (result.kind === "refused" && result.code !== "BUDGET") {
        deadLetters.add("producer", producer, { id: result.id ?? "", error: `${result.code}: ${result.problem.path.join(".")}: ${result.problem.expected}` });
      }
    }
  };

  const read = (request: ReadRequest): Result<ReadPage, typeof CURSOR_UNKNOWN> =>
    readTransaction(db, () => {
      const head = store.head();
      const from = cursorPosition(request.cursor, id, head);
      if (from.tag === "err") return from;
      const limit = Math.min(Math.max(Math.trunc(request.limit ?? DEFAULT_READ_EVENTS), 1), MAX_READ_EVENTS);
      const { topic, readable } = request;
      const asked = topic.workspaces;
      const workspaces = readable === "all" ? asked : asked === undefined ? readable : asked.filter((one) => readable.includes(one));
      const spaces = workspaces === undefined ? null : JSON.stringify(workspaces);
      const anyType = topic.types.includes("*") ? 1 : 0;
      const subject = topic.subjectPrefix ?? null;
      const rows = readRows().all(from.value, spaces, spaces, anyType, JSON.stringify(topic.types), subject, subject, subject, limit) as { seq: number; body: string }[];
      const events = rows.map((row) => ({ ...parseStored(JSON.parse(row.body)).event, sequence: sequenceText(row.seq) }));
      const pruned = prunedAfter(from.value, topic.types);
      const last = rows.at(-1)?.seq;
      // A short page read each row up to the head, so the next read starts at the head.
      const next = rows.length < limit || last === undefined ? head : last;
      return ok({ events, next: encodeCursor({ log: id, position: next }), head: encodeCursor({ log: id, position: head }), ...(pruned.length === 0 ? {} : { pruned }) });
    }, { nested });

  /** This function gives the latest end of the prunes of each type of a topic that removed events after a position. */
  const prunedAfter = (position: number, topicTypes: readonly string[]): PrunedRange[] => {
    const latest = new Map<string, string>();
    for (const row of prunesAfter().all(position) as { types: string | null; through: string }[]) {
      for (const type of row.types === null ? ["*"] : (JSON.parse(row.types) as string[])) {
        if (type !== "*" && !hasType(topicTypes, type)) continue;
        const before = latest.get(type);
        if (before === undefined || before < row.through) latest.set(type, row.through);
      }
    }
    return [...latest].map(([type, through]) => ({ type, through }));
  };

  const sweep = (request: { readonly limit?: number | undefined } = {}): SweepReport =>
    observeOperation("sweep", () => {
      const time = now();
      const records: PruneRecord[] = [];
      let more = false;
      for (const entry of entries.values()) {
        if (entry.retention === "keep") continue;
        const through = new Date(time - entry.retention.maxAgeDays * 86_400_000).toISOString();
        // A prune keeps a record also when it removes nothing, so the sweep asks first.
        if (removable().get(entry.type, through, store.head()) === undefined) continue;
        const record = store.prune({ through, types: [entry.type], limit: request.limit, at: new Date(time).toISOString() });
        more ||= request.limit !== undefined && record.count === request.limit;
        records.push(record);
      }
      return { records, more };
    });

  const redact = (eventId: string, reason: string): Redaction | undefined =>
    observeOperation("redact", () => {
      const redaction = store.redact(eventId, { reason, at: new Date(now()).toISOString() });
      if (redaction === undefined) return undefined;
      // The error text of a dead letter can quote the body.
      deadLetters.clearError(eventId);
      try {
        // The WAL file can keep a copy of the old body until a checkpoint.
        db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get();
      } catch {
        // A checkpoint in a transaction of the caller fails. The next checkpoint of the file removes the copy.
      }
      return redaction;
    });

  const positionOf = (row: { consumer: string; position: number; at: string }): ConsumerPosition => ({
    consumer: row.consumer,
    cursor: encodeCursor({ log: id, position: row.position }),
    position: row.position,
    lag: (lagOf().get(row.position) as { n: number }).n,
    at: row.at,
  });

  const ack = (consumer: string, cursor: string): Result<ConsumerPosition, typeof CURSOR_UNKNOWN> => {
    if (!ACTOR_ID.test(consumer)) throw new RangeError(`The consumer id ${consumer} is not valid.`);
    return transaction(
      db,
      () => {
        const position = cursorPosition(cursor, id, store.head());
        if (position.tag === "err") return err(position.error);
        ackRow().run(consumer, position.value, new Date(now()).toISOString());
        return ok(positionOf(consumerRow().get(consumer) as { consumer: string; position: number; at: string }));
      },
      { nested },
    );
  };

  return {
    id,
    append: (events, appender) => observeOperation("append", () => append(events, appender)),
    read,
    head: () => encodeCursor({ log: id, position: store.head() }),
    ack,
    positions: () => (consumerRows().all() as { consumer: string; position: number; at: string }[]).map(positionOf),
    position: (consumer) => {
      const row = consumerRow().get(consumer) as { consumer: string; position: number; at: string } | undefined;
      return row === undefined ? undefined : positionOf(row);
    },
    get: (eventId) => {
      const found = store.get(eventId);
      return found === undefined ? undefined : { ...found.event.event, sequence: sequenceText(found.seq) };
    },
    deadLetters,
    sweep,
    prunes: () => store.prunes(),
    redact,
  };
}
