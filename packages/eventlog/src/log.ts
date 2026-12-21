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
 * - The switches of a type (refer to `options.ts`) set the durability of its append and its retention. The switches of the
 *   delivery operate in the consumer (refer to `subscription.ts`).
 * - A refused event and a conflict leave a dead letter of the producer, with no body.
 * - The caller gives the clock, the catalog and the access rule. The log reads no clock and evaluates no scope rule.
 *
 * This module uses only the portable entry of `@mark1russell7/sqlite`, so it operates on each SQLite connection.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import { isRecord, type DecodeError } from "@mark1russell7/optional/read";
import { eventLog, migrate, readTransaction, transaction, type EventLog, type Nested, type PruneRecord, type Redaction, type SqlConnection, type SqlStatement } from "@mark1russell7/sqlite/portable";
import { ACTOR_ID, admissionOf, deadLetterOf, hasType, overBudget, prunedRange, sequenceText, startAppend, type StoredEvent } from "./admission.js";
import { type EventTypeEntry } from "./catalog.js";
import { CURSOR_UNKNOWN, cursorPosition, encodeCursor } from "./cursor.js";
import { openDeadLetters, DEAD_LETTER_STEP, type DeadLetters } from "./dead-letters.js";
import { decodeEvent, MAX_TIME_AHEAD_MS, type EventEnvelope } from "./envelope.js";
import { settingsOf, type EventSettings } from "./options.js";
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
  /** The count of events that a newer event replaced, by the retention `count` or `latest`. It is absent when there is none. */
  readonly superseded?: number | undefined;
}

/** The old events of one type that can move to the backup store. No other event of the type has a time at or before `through`. */
export interface ArchiveBatch {
  readonly type: string;
  readonly through: string;
  readonly events: readonly EventEnvelope[];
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
  /**
   * True when a second host gets each event before the answer. Only `openReplicatedLog` sets it. A log with no replica
   * refuses a catalog with the durability `replica`, because it cannot hold that promise.
   */
  readonly replicated?: boolean | undefined;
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
  /**
   * This function gives the old events of each type with the retention `archive`. The sweep does not remove them. Put the
   * events into the backup store, and then give each batch to `dropArchived`. `archiveStep` does both.
   */
  archivable(options?: { readonly limit?: number | undefined }): readonly ArchiveBatch[];
  /** This function removes the events of a batch from the log, and gives the record of the prune. */
  dropArchived(batch: ArchiveBatch): PruneRecord;
  /** This function gives the record of each prune, in order. */
  prunes(): readonly PruneRecord[];
  /**
   * This function replaces the body of one event with a stub. The event keeps its id and its position, and no read gives
   * it. It gives `undefined` when the log does not have the id.
   */
  redact(id: string, reason: string): Redaction | undefined;
}

/** This function reads a stored row. It throws on a row that is not a stored event, so the log reports the bad position. */
export function parseStored(value: unknown): StoredEvent {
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

/** The reason of the stub of an event that a newer event replaced. */
export const SUPERSEDED: string = "superseded";

/** The time that a stub of a replaced event stays, in ms. After it, a prune removes the stub. */
const STUB_MS: number = 86_400_000;

/** The count of the events of one batch of `archivable`. */
const ARCHIVE_EVENTS: number = 500;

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
  const admit = admissionOf(options.catalog);
  const settings = new Map<string, EventSettings>(options.catalog.map((entry) => [entry.type, settingsOf(entry)] as const));
  const replicatedType = [...settings].find(([, one]) => one.durability === "replica")?.[0];
  if (replicatedType !== undefined && options.replicated !== true) throw new Error(`The type ${replicatedType} has the durability replica, and the log has no replica. Open it with openReplicatedLog.`);
  const dailyBytes = options.dailyBytes ?? (() => DEFAULT_DAILY_BYTES);
  const nested = options.nested ?? "refuse";
  const equal = (stored: StoredEvent, event: StoredEvent): boolean => stored.hash === event.hash;
  const store: EventLog<StoredEvent> = eventLog<StoredEvent>(db, { parse: parseStored, table, equal, nested });
  migrate(db, logSteps(table, options.newLogId ?? (() => crypto.randomUUID())), { part: `eventlog:${table}`, name: `event log ${table}` });
  const id = (db.prepare(`SELECT value FROM ${table}_meta WHERE key = 'log'`).get() as { value: string }).value;
  const syncLevel = (db.prepare("PRAGMA synchronous").get() as { synchronous: number }).synchronous;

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

  // The rows of one type that a newer event replaced: the rows after the newest `keep` rows of each group.
  const superseded = preparedAtUse(
    db,
    `SELECT id FROM (SELECT id, seq, row_number() OVER (PARTITION BY CASE WHEN ? = 1 THEN json_array(json_extract(body, '$.event.workspace'), coalesce(json_extract(body, '$.event.subject'), id)) ELSE '' END ORDER BY seq DESC) AS n ` +
      `FROM ${table} WHERE type = ? AND redacted IS NULL) WHERE n > ? ORDER BY seq LIMIT ?`,
  );
  const oldestLive = preparedAtUse(db, `SELECT min(at) AS at FROM ${table} WHERE type = ? AND redacted IS NULL`);
  const oldRows = preparedAtUse(db, `SELECT at FROM ${table} WHERE type = ? AND at <= ? AND seq < ? ORDER BY at LIMIT ?`);
  const bodiesThrough = preparedAtUse(db, `SELECT seq, body FROM ${table} WHERE type = ? AND at <= ? AND seq < ? AND redacted IS NULL ORDER BY seq`);

  /**
   * This function does an append at the durability of its events. In WAL mode, `synchronous` FULL puts each commit on the
   * disk, and NORMAL leaves the last commits to the system. A group with one synced event is synced. In a transaction of
   * the caller, the commit of the caller sets the durability, and SQLite refuses a change of the level.
   */
  const atDurability = <T>(rows: readonly StoredEvent[], work: () => T): T => {
    const synced = rows.some((row) => !["file", "memory"].includes(settings.get(row.type)!.durability));
    const level = synced ? Math.max(syncLevel, 2) : Math.min(syncLevel, 1);
    if (rows.length === 0 || level === syncLevel || db.isTransaction) return work();
    db.exec(`PRAGMA synchronous = ${String(level)}`);
    try {
      return work();
    } finally {
      db.exec(`PRAGMA synchronous = ${String(syncLevel)}`);
    }
  };

  const append = (events: readonly unknown[], appender: Appender): readonly AppendResult[] => {
    const admission = startAppend(events.length, appender, now());
    const day = admission.recordedtime.slice(0, 10);
    const budget = dailyBytes(appender.producer);
    const prepared = events.map((input) => admit(input, admission));
    const rows = prepared.filter((one): one is StoredEvent => "event" in one);
    const accept = (row: StoredEvent): AppendResult | undefined => {
      // The sqlite home compares the time of the record. A late copy of a removed event has a new time of the record, so
      // the log compares the time of the fact too. A removed event had a time at most `MAX_TIME_AHEAD_MS` after its record.
      const lowWater = store.lowWater(row.type);
      if (lowWater !== undefined && Date.parse(row.event.time) <= Date.parse(lowWater) + MAX_TIME_AHEAD_MS) return prunedRange(row.event, lowWater);
      const used = (usageOf().get(row.producer, day) as { bytes: number } | undefined)?.bytes ?? 0;
      if (used + row.bytes > budget) return overBudget(row, budget, day, used + row.bytes);
      addUsage().run(row.producer, day, row.bytes);
      return undefined;
    };
    const written = atDurability(rows, () => store.appendAll<AppendResult>(rows, accept));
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
      const letter = deadLetterOf(result);
      if (letter !== undefined) deadLetters.add("producer", producer, letter);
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

  /** This function removes the events of a type up to a time. It gives `undefined` when there is none. */
  const pruneType = (type: string, through: string, time: number, limit: number | undefined): PruneRecord | undefined =>
    // A prune keeps a record also when it removes nothing, so the function asks first.
    removable().get(type, through, store.head()) === undefined ? undefined : store.prune({ through, types: [type], limit, at: new Date(time).toISOString() });

  /**
   * This function replaces the older events of a type with stubs, in one transaction, and gives their count. A stub keeps
   * the id and the position. A prune in place of a stub raises the low-water time of the type. The log then refuses the
   * new events of the next 5 minutes.
   */
  const supersede = (type: string, rule: { readonly mode: "latest" } | { readonly mode: "count"; readonly events: number }, time: number, limit: number): number => {
    const rows = superseded().all(rule.mode === "latest" ? 1 : 0, type, rule.mode === "latest" ? 1 : rule.events, limit) as { id: string }[];
    if (rows.length > 0) {
      const stubs = eventLog<StoredEvent>(db, { parse: parseStored, table, equal, nested: "savepoint" });
      transaction(db, () => rows.forEach((row) => stubs.redact(row.id, { reason: SUPERSEDED, at: new Date(time).toISOString() })), { nested });
    }
    return rows.length;
  };

  const sweep = (request: { readonly limit?: number | undefined } = {}): SweepReport =>
    observeOperation("sweep", () => {
      const time = now();
      const records: PruneRecord[] = [];
      let more = false;
      let replaced = 0;
      for (const [type, { retention }] of settings) {
        let through: number | undefined;
        if (retention.mode === "age") through = time - retention.days * 86_400_000;
        else if (retention.mode === "count" || retention.mode === "latest") {
          const count = supersede(type, retention, time, request.limit ?? -1);
          replaced += count;
          more ||= count === request.limit;
          // Each row before the oldest event with a body is a stub.
          const oldest = (oldestLive().get(type) as { at: string | null }).at;
          if (oldest !== null) through = Math.min(Date.parse(oldest) - 1, time - STUB_MS);
        }
        const record = through === undefined ? undefined : pruneType(type, new Date(through).toISOString(), time, request.limit);
        if (record === undefined) continue;
        more ||= record.count === request.limit;
        records.push(record);
      }
      return { records, more, ...(replaced === 0 ? {} : { superseded: replaced }) };
    });

  const archivable = (request: { readonly limit?: number | undefined } = {}): readonly ArchiveBatch[] =>
    readTransaction(db, () => {
      const head = store.head();
      return [...settings].flatMap(([type, { retention }]): ArchiveBatch[] => {
        if (retention.mode !== "archive") return [];
        const cutoff = new Date(now() - retention.days * 86_400_000).toISOString();
        // The batch ends at a time, not at a count, so a drop up to that time removes only the events of the batch.
        const through = (oldRows().all(type, cutoff, head, request.limit ?? ARCHIVE_EVENTS) as { at: string }[]).at(-1)?.at;
        if (through === undefined) return [];
        const rows = bodiesThrough().all(type, through, head) as { seq: number; body: string }[];
        return [{ type, through, events: rows.map((row) => ({ ...parseStored(JSON.parse(row.body)).event, sequence: sequenceText(row.seq) })) }];
      });
    }, { nested });

  const dropArchived = (batch: ArchiveBatch): PruneRecord =>
    observeOperation("dropArchived", () => store.prune({ through: batch.through, types: [batch.type], at: new Date(now()).toISOString() }));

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
    archivable,
    dropArchived,
    prunes: () => store.prunes(),
    redact,
  };
}
