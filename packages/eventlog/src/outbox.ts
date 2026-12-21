/**
 * The outbox of a producer with no source record: a typed event log of `@mark1russell7/sqlite` in a file of the producer,
 * with a send step. `put` writes in the transaction of the producer. `flush` sends the events that the log does not have.
 *
 * - The ids make each second send a duplicate. Thus a stop between the send and the keep of the position loses nothing.
 * - A refused event and a conflict become a dead letter with the body, and `retry` sends it again.
 * - A refusal of the daily budget stops the flush before the event. The next day, the flush sends it.
 *
 * This module has no browser and no Node import.
 */

import { eventLog, migrate, transaction, type LogRecord, type SqlConnection } from "@mark1russell7/sqlite/portable";
import { decodeEvent, type EventEnvelope } from "./envelope.js";
import { eventHash } from "./identity.js";
import { type AppendResult } from "./log.js";
import { observeAsync } from "./telemetry.js";

/** The count of events of one send. */
export const DEFAULT_SEND_EVENTS: number = 100;

/** The count of sent events that the outbox keeps before it prunes them. */
export const DEFAULT_OUTBOX_KEEP: number = 1000;

/** This function sends events to the log, for example a call of `eventlog.append`. It gives one result for each event. */
export type SendEvents = (events: readonly EventEnvelope[]) => readonly AppendResult[] | Promise<readonly AppendResult[]>;

/** The result of a flush. `more` is true when the next flush has events to send. */
export interface FlushReport {
  readonly sent: number;
  readonly refused: number;
  readonly more: boolean;
}

/** A dead letter of the outbox. */
export interface OutboxDeadLetter {
  readonly id: string;
  readonly error: string;
  readonly event: EventEnvelope;
}

/** The outbox. */
export interface Outbox {
  /** This function keeps events to send, and gives the count of the new ones. */
  put(events: readonly EventEnvelope[]): number;
  /** This function gives the count of the events to send. */
  pending(): number;
  /** This function sends the next events. It throws when the send throws, and then it keeps each event. */
  flush(send: SendEvents, options?: { readonly limit?: number | undefined }): Promise<FlushReport>;
  deadLetters(): readonly OutboxDeadLetter[];
  /** This function sends one dead letter again. It gives true when the log took it, and then the dead letter goes. */
  retry(id: string, send: SendEvents): Promise<boolean>;
}

/** The options of `openOutbox`. */
export interface OutboxOptions {
  /** The name of the table. The default is `outbox`. */
  readonly table?: string | undefined;
  /** The count of sent events that stay before a prune. */
  readonly keep?: number | undefined;
}

/** One record of the outbox. `at` is the position as a text, so a prune of the sent events does not refuse a later one. */
interface OutboxRecord extends LogRecord {
  readonly event: EventEnvelope;
}

/** This function reads a stored record. */
function parseRecord(value: unknown): OutboxRecord {
  const record = value as OutboxRecord;
  const event = decodeEvent(record.event);
  if (event.tag === "err") throw new TypeError(`a stored event of the outbox has a bad field: ${JSON.stringify(event.error)}`);
  return { id: record.id, at: record.at, type: record.type, event: event.value };
}

/** This function tells if the log took an event. */
function taken(result: AppendResult): boolean {
  return result.kind === "added" || result.kind === "duplicate" || result.kind === "redacted";
}

/** This function gives the error text of a result that the log did not take. */
function refusal(result: AppendResult): string {
  return result.kind === "refused" ? `${result.code}: ${result.problem.path.join(".")}: ${result.problem.expected}` : "CONFLICT: a different event has this id";
}

/** This function opens the outbox in a table of a connection. */
export function openOutbox(db: SqlConnection, options: OutboxOptions = {}): Outbox {
  const { table = "outbox", keep = DEFAULT_OUTBOX_KEEP } = options;
  const store = eventLog<OutboxRecord>(db, { parse: parseRecord, table, nested: "savepoint", equal: (stored, record) => eventHash(stored.event) === eventHash(record.event) });
  migrate(
    db,
    [
      (one) => {
        one.exec(`CREATE TABLE ${table}_state (key TEXT PRIMARY KEY, value INTEGER NOT NULL) STRICT`);
        one.exec(`CREATE TABLE ${table}_dead (id TEXT PRIMARY KEY, error TEXT NOT NULL, body TEXT NOT NULL) STRICT`);
      },
    ],
    { part: `eventlog-outbox:${table}`, name: `outbox ${table}` },
  );
  const stateOf = (key: "sent" | "pruned"): number => (db.prepare(`SELECT value FROM ${table}_state WHERE key = ?`).get(key) as { value: number } | undefined)?.value ?? 0;
  const setState = (key: "sent" | "pruned", value: number): void => {
    db.prepare(`INSERT INTO ${table}_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`).run(key, value);
  };
  const addDead = (event: EventEnvelope, error: string): void => {
    db.prepare(`INSERT OR REPLACE INTO ${table}_dead (id, error, body) VALUES (?, ?, ?)`).run(event.id, error, JSON.stringify(event));
  };
  const timeText = (position: number): string => String(position).padStart(16, "0");

  return {
    put: (events) =>
      transaction(
        db,
        () => {
          let head = store.head();
          let added = 0;
          for (const event of events) {
            const result = store.append({ id: event.id, at: timeText(head + 1), type: event.type, event });
            if (result.kind === "added") {
              head = result.seq;
              added += 1;
            } else if (result.kind === "conflict") addDead(event, "CONFLICT: the outbox has a different event with this id");
          }
          return added;
        },
        { nested: "savepoint" },
      ),
    pending: () => [...store.entries({ after: stateOf("sent") })].length,
    flush: (send, request = {}) =>
      observeAsync("outbox.flush", async () => {
        const entries = [...store.entries({ after: stateOf("sent"), limit: request.limit ?? DEFAULT_SEND_EVENTS })];
        if (entries.length === 0) return { sent: 0, refused: 0, more: false };
        const results = await send(entries.map((entry) => entry.event.event));
        if (results.length !== entries.length) throw new Error(`The send gave ${String(results.length)} results for ${String(entries.length)} events.`);
        let sent = 0;
        let refused = 0;
        let blocked = false;
        transaction(db, () => {
          let position = stateOf("sent");
          for (const [index, entry] of entries.entries()) {
            const result = results[index]!;
            if (result.kind === "refused" && result.code === "BUDGET") {
              blocked = true;
              break;
            }
            if (taken(result)) sent += 1;
            else {
              addDead(entry.event.event, refusal(result));
              refused += 1;
            }
            position = entry.seq;
          }
          setState("sent", position);
        });
        const position = stateOf("sent");
        if (position - stateOf("pruned") >= keep) {
          store.prune({ through: timeText(position) });
          setState("pruned", position);
        }
        return { sent, refused, more: !blocked && store.head() > position };
      }),
    deadLetters: () =>
      (db.prepare(`SELECT id, error, body FROM ${table}_dead ORDER BY rowid`).all() as { id: string; error: string; body: string }[]).map((row) => ({
        id: row.id,
        error: row.error,
        event: parseRecord({ id: row.id, at: "", type: "", event: JSON.parse(row.body) }).event,
      })),
    async retry(id, send) {
      const row = db.prepare(`SELECT body FROM ${table}_dead WHERE id = ?`).get(id) as { body: string } | undefined;
      if (row === undefined) return false;
      const event = JSON.parse(row.body) as EventEnvelope;
      const [result] = await send([event]);
      if (result === undefined || !taken(result)) return false;
      db.prepare(`DELETE FROM ${table}_dead WHERE id = ?`).run(id);
      return true;
    },
  };
}
