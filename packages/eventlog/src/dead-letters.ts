/**
 * The dead letters of the log as data: an event that a consumer did not do, and an event that the log refused.
 *
 * - A dead letter of a consumer names the event by its id and its position. The event stays in the log, so a retry reads it.
 * - A dead letter of a producer names the reason of the refusal. It has no body, because a refused body can hold a secret.
 * - One producer or consumer and one event give one dead letter. A second failure adds to its tries.
 * - Each producer and each consumer keeps at most `MAX_DEAD_LETTERS`. The oldest go first.
 *
 * This module has no browser and no Node import.
 */

import { transaction, type Nested, type SqlConnection, type SqlStatement } from "@mark1russell7/sqlite/portable";

/** The highest count of dead letters of one producer or one consumer. */
export const MAX_DEAD_LETTERS: number = 1000;

/** The highest count of characters of the error of a dead letter. */
const MAX_ERROR_CHARACTERS: number = 500;

/** The side of a dead letter. */
export type DeadLetterKind = "producer" | "consumer";

/** One dead letter. */
export interface DeadLetter {
  readonly kind: DeadLetterKind;
  /** The id of the producer or of the consumer. */
  readonly actor: string;
  /** The id of the event. It is empty for a refused event with no id. */
  readonly id: string;
  /** The position of the event, when the log has it. */
  readonly sequence?: string;
  readonly error: string;
  /** The count of the failures. */
  readonly tries: number;
  readonly firstAt: string;
  readonly lastAt: string;
  /** It is true when a person asked for one more delivery. */
  readonly retry: boolean;
}

/** The input of one failure. */
export interface DeadLetterInput {
  readonly id: string;
  readonly sequence?: string | undefined;
  readonly error: string;
  /** The count of the failures of this call. The default is 1. */
  readonly tries?: number | undefined;
}

/** The dead letters of one log. */
export interface DeadLetters {
  add(kind: DeadLetterKind, actor: string, letter: DeadLetterInput): void;
  /** This function gives the dead letters, the oldest first. */
  list(filter?: { readonly kind?: DeadLetterKind | undefined; readonly actor?: string | undefined; readonly limit?: number | undefined }): readonly DeadLetter[];
  /** This function removes one dead letter. It gives false when there is none. */
  remove(kind: DeadLetterKind, actor: string, id: string): boolean;
  /** This function asks for one more delivery of an event to a consumer. It gives false when there is no such dead letter. */
  requestRetry(consumer: string, id: string): boolean;
  /** This function removes the error text of each dead letter of an event, for example after a redaction. */
  clearError(id: string): void;
}

/** The statement of the table of the dead letters of a log. It is a step of the schema of the log. */
export function DEAD_LETTER_STEP(table: string): string {
  return (
    `CREATE TABLE ${table}_dead_letters (kind TEXT NOT NULL, actor TEXT NOT NULL, id TEXT NOT NULL, sequence TEXT, error TEXT NOT NULL, ` +
    `tries INTEGER NOT NULL, first_at TEXT NOT NULL, last_at TEXT NOT NULL, retry INTEGER NOT NULL, PRIMARY KEY (kind, actor, id)) STRICT`
  );
}

/** One row of the table. */
interface Row {
  readonly kind: DeadLetterKind;
  readonly actor: string;
  readonly id: string;
  readonly sequence: string | null;
  readonly error: string;
  readonly tries: number;
  readonly first_at: string;
  readonly last_at: string;
  readonly retry: number;
}

/** This function opens the dead letters of a log. The log makes the table at its open. */
export function openDeadLetters(db: SqlConnection, options: { readonly table: string; readonly now: () => number; readonly nested: Nested }): DeadLetters {
  const { table, now, nested } = options;
  const name = `${table}_dead_letters`;
  const statements = new Map<string, SqlStatement>();
  // Each statement is prepared at its first use, so a trace of the connection gives it a span.
  const statement = (sql: string): SqlStatement => {
    let found = statements.get(sql);
    if (found === undefined) statements.set(sql, (found = db.prepare(sql)));
    return found;
  };
  const changed = (result: unknown): boolean => Number((result as { changes: number | bigint }).changes) > 0;

  return {
    add(kind, actor, letter) {
      const at = new Date(now()).toISOString();
      transaction(
        db,
        () => {
          statement(
            `INSERT INTO ${name} (kind, actor, id, sequence, error, tries, first_at, last_at, retry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0) ` +
              `ON CONFLICT (kind, actor, id) DO UPDATE SET error = excluded.error, sequence = excluded.sequence, tries = tries + excluded.tries, last_at = excluded.last_at, retry = 0`,
          ).run(kind, actor, letter.id, letter.sequence ?? null, letter.error.slice(0, MAX_ERROR_CHARACTERS), letter.tries ?? 1, at, at);
          statement(`DELETE FROM ${name} WHERE rowid IN (SELECT rowid FROM ${name} WHERE kind = ? AND actor = ? ORDER BY last_at DESC, rowid DESC LIMIT -1 OFFSET ?)`).run(kind, actor, MAX_DEAD_LETTERS);
        },
        { nested },
      );
    },
    list(filter = {}) {
      const rows = statement(
        `SELECT * FROM ${name} WHERE (? IS NULL OR kind = ?) AND (? IS NULL OR actor = ?) ORDER BY first_at, rowid LIMIT ?`,
      ).all(filter.kind ?? null, filter.kind ?? null, filter.actor ?? null, filter.actor ?? null, filter.limit ?? MAX_DEAD_LETTERS) as Row[];
      return rows.map((row) => ({
        kind: row.kind,
        actor: row.actor,
        id: row.id,
        ...(row.sequence === null ? {} : { sequence: row.sequence }),
        error: row.error,
        tries: row.tries,
        firstAt: row.first_at,
        lastAt: row.last_at,
        retry: row.retry === 1,
      }));
    },
    remove: (kind, actor, id) => changed(statement(`DELETE FROM ${name} WHERE kind = ? AND actor = ? AND id = ?`).run(kind, actor, id)),
    requestRetry: (consumer, id) => changed(statement(`UPDATE ${name} SET retry = 1 WHERE kind = 'consumer' AND actor = ? AND id = ?`).run(consumer, id)),
    clearError(id) {
      statement(`UPDATE ${name} SET error = '' WHERE id = ?`).run(id);
    },
  };
}
