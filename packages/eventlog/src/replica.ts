/**
 * The log on two hosts: a primary with its file, and a replica with a copy of it, for the durability `replica`.
 *
 * - An append writes the file of the primary and then sends the new rows to the replica. An event of a type with the
 *   durability `replica` has its answer only when the replica has the event. Each row keeps its position.
 * - A reader sees only the events that the replica has. Thus no consumer is ahead of the replica, and a failover needs
 *   no new start of a consumer.
 * - `promote` raises the epoch of the replica. The replica then refuses the rows of the old primary, and the old primary
 *   refuses each later append. Thus only one of the two hosts accepts an event.
 * - The dead letters, the redactions and the positions of the consumers go to the replica too. The budgets do not. A
 *   primary sends all its dead letters and positions at its start, because the replica can be a new one.
 *
 * The transport is a parameter: `ReplicaPort` is one function, for example a call of `eventlog.replica.apply`. This
 * module has no browser and no Node import.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { type Result } from "@mark1russell7/optional";
import { eventLog, transaction, type PruneRecord, type SqlConnection } from "@mark1russell7/sqlite/portable";
import { type StoredEvent } from "./admission.js";
import { type Awaitable, type EventBackend } from "./backend.js";
import { type CURSOR_UNKNOWN, decodeCursor, encodeCursor } from "./cursor.js";
import { type DeadLetter } from "./dead-letters.js";
import { type EventEnvelope } from "./envelope.js";
import { openLog, parseStored, type AppendResult, type ArchiveBatch, type ConsumerPosition, type Log, type LogOptions, type ReadPage } from "./log.js";
import { settingsOf } from "./options.js";
import { observeAsync, observeOperation } from "./telemetry.js";

/** The count of the rows of one batch. */
export const REPLICA_BATCH: number = 500;

/** The bytes of the events of one batch. A batch has one row or more, so one large event also goes. */
export const REPLICA_BYTES: number = 1024 * 1024;

/** One row of the log: the stored event, or the id, the type and the time of a redacted event with the reason. */
export interface ReplicaRow {
  readonly seq: number;
  readonly stored?: StoredEvent | undefined;
  readonly stub?: { readonly id: string; readonly type: string; readonly at: string } | undefined;
}

/** The key of one dead letter. */
export type LetterKey = Pick<DeadLetter, "kind" | "actor" | "id">;

/** One change of the state next to the rows. Each change gives the full new state, so a second copy of it changes nothing. */
export type ReplicaChange =
  | { readonly kind: "letter"; readonly letter: DeadLetter }
  | { readonly kind: "no-letter"; readonly letter: LetterKey }
  /** The keys of all the dead letters of the primary. The replica removes each other dead letter. */
  | { readonly kind: "letters"; readonly keys: readonly LetterKey[] }
  | { readonly kind: "redact"; readonly id: string; readonly reason: string }
  | { readonly kind: "drop"; readonly type: string; readonly through: string }
  | { readonly kind: "ack"; readonly consumer: string; readonly position: number };

/** One batch of the primary. */
export interface ReplicaBatch {
  /** The id of the log. */
  readonly log: string;
  readonly epoch: number;
  /** The position before the first row, and the id of the event at it. The replica has the same event there, or it diverged. */
  readonly after: number;
  readonly afterId?: string | undefined;
  readonly rows: readonly ReplicaRow[];
  readonly changes: readonly ReplicaChange[];
}

/** The answer of a replica. Only `applied` changed it. */
export type ReplicaAnswer =
  | { readonly kind: "applied"; readonly position: number }
  /** The replica has its last row at `position`. The primary sends again from there. */
  | { readonly kind: "behind"; readonly position: number }
  /** The replica has another event at a position, so it needs a new copy of the file. */
  | { readonly kind: "diverged"; readonly position: number }
  /** A later primary has the log. */
  | { readonly kind: "fenced"; readonly epoch: number };

/** The way to a replica. */
export interface ReplicaPort {
  apply(batch: ReplicaBatch): Awaitable<ReplicaAnswer>;
}

/** The codes of a `ReplicaError`. */
export type ReplicaErrorCode = "REPLICA_UNAVAILABLE" | "REPLICA_DIVERGED" | "FENCED";

/** The error of a call that needs the replica. A caller sends the same events again after a retryable error. */
export class ReplicaError extends Error {
  override readonly name = "ReplicaError";
  readonly code: ReplicaErrorCode;
  readonly retryable: boolean;

  constructor(code: ReplicaErrorCode, message: string, options?: { readonly cause?: unknown }) {
    super(message, options);
    this.code = code;
    this.retryable = code === "REPLICA_UNAVAILABLE";
  }
}

/** The part of the options that the two hosts share. Give both the same catalog. */
export type ReplicaOptions = Omit<LogOptions, "replicated" | "newLogId" | "nested" | "onAppend">;

/** An open replica. */
export interface Replica extends ReplicaPort {
  /** The position of its last row. */
  position(): number;
  epoch(): number;
  /** This function makes the replica the primary, and gives its new epoch. Then open its connection with `openReplicatedLog`. */
  promote(): number;
  /** This function removes old events by the retention of their types. The replica has its own file, so it needs its own sweep. */
  sweep: Log["sweep"];
}

/** The access to the rows of a log file, for the two sides. */
interface Rows {
  readonly log: Log;
  readonly epoch: () => number;
  readonly setEpoch: (epoch: number) => void;
  readonly head: () => number;
  readonly idAt: (seq: number) => string | undefined;
  /** This function gives the rows after a position. It throws when a prune removed one of them. */
  readonly after: (seq: number) => readonly ReplicaRow[];
  readonly add: (row: ReplicaRow) => void;
}

/** This function opens the rows of one side. */
function openRows(db: SqlConnection, options: ReplicaOptions, logId?: string): Rows {
  const table = options.table ?? "events";
  const log = openLog({ ...options, replicated: true, newLogId: logId === undefined ? undefined : () => logId });
  const store = eventLog<StoredEvent>(db, { parse: parseStored, table, equal: (stored, event) => stored.hash === event.hash, nested: "savepoint" });
  return {
    log,
    epoch: () => Number((db.prepare(`SELECT value FROM ${table}_meta WHERE key = 'epoch'`).get() as { value: string } | undefined)?.value ?? "1"),
    setEpoch: (epoch) => {
      db.prepare(`INSERT INTO ${table}_meta (key, value) VALUES ('epoch', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`).run(String(epoch));
    },
    head: () => store.head(),
    idAt: (seq) => (db.prepare(`SELECT id FROM ${table} WHERE seq = ?`).get(seq) as { id: string } | undefined)?.id,
    after: (seq) => {
      const rows = db.prepare(`SELECT seq, id, type, at, body, redacted IS NOT NULL AS stub FROM ${table} WHERE seq > ? ORDER BY seq LIMIT ?`).all(seq, REPLICA_BATCH) as { seq: number; id: string; type: string; at: string; body: string; stub: number }[];
      const batch: ReplicaRow[] = [];
      let bytes = 0;
      for (const [index, row] of rows.entries()) {
        if (row.seq !== seq + index + 1) throw new ReplicaError("REPLICA_DIVERGED", `A prune removed the position ${String(seq + index + 1)} before the replica got it. Start the replica from a copy of the file.`);
        const stored = row.stub === 1 ? undefined : parseStored(JSON.parse(row.body));
        bytes += stored?.bytes ?? 0;
        if (batch.length > 0 && bytes > REPLICA_BYTES) break;
        batch.push(stored === undefined ? { seq: row.seq, stub: { id: row.id, type: row.type, at: row.at } } : { seq: row.seq, stored });
      }
      return batch;
    },
    add: ({ seq, stored, stub }) => {
      // The body of a stub goes at once, so no read finds the empty event.
      const result = store.append(stub === undefined ? parseStored(stored) : ({ ...stub, hash: "", producer: "", bytes: 0, event: {} } as unknown as StoredEvent));
      if (result.kind !== "added" || result.seq !== seq) throw new Error(`The replica cannot keep the position ${String(seq)}: ${result.kind}.`);
      if (stub !== undefined) store.redact(stub.id, { reason: "redacted before the copy" });
    },
  };
}

/** The text of the key of a dead letter. */
const keyText = ({ kind, actor, id }: LetterKey): string => JSON.stringify([kind, actor, id]);

/** This function gives each dead letter of a log. */
const allLetters = (log: Log): readonly DeadLetter[] => log.deadLetters.list({ limit: Number.MAX_SAFE_INTEGER });

/** This function opens the replica of a log. An empty connection becomes a copy of the log with the id `logId`. */
export function openReplica(options: ReplicaOptions, logId: string): Replica {
  const { db } = options;
  const rows = openRows(db, options, logId);
  if (rows.log.id !== logId) throw new ReplicaError("REPLICA_DIVERGED", "The file has another log.");

  const change = (one: ReplicaChange): void => {
    const { deadLetters } = rows.log;
    if (one.kind === "letters") {
      const kept = new Set(one.keys.map(keyText));
      for (const letter of allLetters(rows.log)) if (!kept.has(keyText(letter))) deadLetters.remove(letter.kind, letter.actor, letter.id);
    } else if (one.kind === "redact") rows.log.redact(one.id, one.reason);
    else if (one.kind === "drop") rows.log.dropArchived({ type: one.type, through: one.through, events: [] });
    else if (one.kind === "ack") rows.log.ack(one.consumer, encodeCursor({ log: logId, position: Math.min(one.position, rows.head()) }));
    else {
      const { kind, actor, id } = one.letter;
      deadLetters.remove(kind, actor, id);
      if (one.kind !== "letter") return;
      deadLetters.add(kind, actor, one.letter);
      if (one.letter.retry) deadLetters.requestRetry(actor, id);
    }
  };

  return {
    position: rows.head,
    sweep: rows.log.sweep,
    epoch: rows.epoch,
    promote: () =>
      transaction(db, () => {
        rows.setEpoch(rows.epoch() + 1);
        return rows.epoch();
      }),
    apply: (batch) =>
      observeOperation("replica.apply", (): ReplicaAnswer => {
        const answer = transaction(db, (): ReplicaAnswer => {
          const epoch = rows.epoch();
          if (batch.epoch < epoch) return { kind: "fenced", epoch };
          const position = rows.head();
          if (batch.log !== logId) return { kind: "diverged", position };
          if (batch.after !== position) return { kind: "behind", position };
          if (rows.idAt(position) !== batch.afterId) return { kind: "diverged", position };
          if (batch.epoch > epoch) rows.setEpoch(batch.epoch);
          batch.rows.forEach(rows.add);
          return { kind: "applied", position: rows.head() };
        });
        // Each change is a transaction of its own. A stop between two of them is good, because the primary sends them again.
        if (answer.kind === "applied") batch.changes.forEach(change);
        return answer;
      }),
  };
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/**
 * This function checks an answer. A transport can give the text of a reply that a cut made too short, and such an answer
 * tells nothing about the replica.
 */
function checkedAnswer(value: unknown): ReplicaAnswer {
  if (isRecord(value)) {
    const { kind, position, epoch } = value;
    if (kind === "fenced" && isCount(epoch)) return { kind, epoch };
    if ((kind === "applied" || kind === "behind" || kind === "diverged") && isCount(position)) return { kind, position };
  }
  throw new TypeError("The answer of the replica is not complete.");
}

/** The options of `openReplicatedLog`. */
export interface ReplicatedLogOptions extends Omit<LogOptions, "replicated" | "nested"> {
  readonly replica: ReplicaPort;
}

/** The log on two hosts. */
export interface ReplicatedLog extends EventBackend {
  /** The epoch of this primary. */
  readonly epoch: number;
  /** The position of the last event that the replica has. */
  shipped(): number;
  /** This function sends the rows that the replica does not have. A loop calls it, so the replica gets each row after a cut. */
  ship(): Promise<void>;
  readonly archivable: Log["archivable"];
  /** This function removes the events of a batch from the two files. */
  dropArchived(batch: ArchiveBatch): Promise<PruneRecord>;
}

/** This function opens the primary of a log on two hosts. */
export function openReplicatedLog(options: ReplicatedLogOptions): ReplicatedLog {
  const { replica, onAppend, newLogId, ...shared } = options;
  const { db } = options;
  const rows = openRows(db, shared, newLogId?.());
  const { log } = rows;
  const epoch = rows.epoch();
  const waits = new Set(options.catalog.filter((entry) => settingsOf(entry).durability === "replica").map((entry) => entry.type));
  let shipped: number | undefined;
  let fencedBy: number | undefined;
  // The replica can be new, so the first changes are the full state. The keys come after the letters. Thus a stop between
  // two batches leaves too many dead letters on the replica, not too few.
  const letters = allLetters(log);
  let changes: readonly ReplicaChange[] = [
    ...letters.map((letter): ReplicaChange => ({ kind: "letter", letter })),
    { kind: "letters", keys: letters.map(({ kind, actor, id }) => ({ kind, actor, id })) },
    ...log.positions().map(({ consumer, position }): ReplicaChange => ({ kind: "ack", consumer, position })),
  ];
  let round: Promise<void> | undefined;

  const refuseFenced = (): void => {
    if (fencedBy !== undefined) throw new ReplicaError("FENCED", `Another host has the log since the epoch ${String(fencedBy)}.`);
  };

  /** This function sends batches until the replica has each row and each change. */
  const sendAll = async (): Promise<void> => {
    // The first batch is empty: its answer tells the position of the replica.
    let after = shipped ?? rows.head();
    for (;;) {
      refuseFenced();
      const next = rows.after(after);
      // A change can name an event, so the changes go only when the replica has each row.
      const sending = shipped !== undefined && after + next.length === rows.head() ? changes.slice(0, REPLICA_BATCH) : [];
      const batch: ReplicaBatch = { log: log.id, epoch, after, afterId: rows.idAt(after), rows: next, changes: sending };
      // The replica can be ahead of the last answer, because a cut lost it. Then one more empty batch confirms its position.
      if (shipped === after && next.length === 0 && sending.length === 0) return;
      let answer: ReplicaAnswer;
      try {
        answer = checkedAnswer(await replica.apply(batch));
      } catch (error) {
        throw new ReplicaError("REPLICA_UNAVAILABLE", "The replica gave no answer. Send the same events again.", { cause: error });
      }
      if (answer.kind === "fenced") {
        fencedBy = answer.epoch;
        refuseFenced();
      }
      const { position } = answer as Exclude<ReplicaAnswer, { kind: "fenced" }>;
      if (answer.kind === "diverged" || position > rows.head()) {
        throw new ReplicaError("REPLICA_DIVERGED", `The replica has other events up to the position ${String(position)}. Start it from a copy of the file.`);
      }
      after = position;
      if (answer.kind === "behind") continue;
      const grew = position > (shipped ?? 0);
      shipped = position;
      changes = changes.slice(sending.length);
      if (grew) onAppend?.();
    }
  };
  const ship = (): Promise<void> => (round ??= observeAsync("replica.ship", sendAll).finally(() => (round = undefined)));

  /** This function waits until the replica has a position and each change. A round that ended one moment before misses the newest row. */
  const shipTo = async (position: number): Promise<void> => {
    while (shipped === undefined || shipped < position || changes.length > 0) await ship();
  };

  /** This function sends in the background. The next append, read or round of the loop sends again after a failure. */
  const shipSoon = (): void => void ship().catch(() => undefined);

  const append: EventBackend["append"] = async (events, appender) => {
    refuseFenced();
    const results: readonly AppendResult[] = log.append(events, appender);
    // A duplicate can be the second send of an event that the replica does not have, so it waits too.
    const positions = results.flatMap((result, index) => (result.kind === "refused" || !waits.has((events[index] as EventEnvelope).type) ? [] : [Number(result.sequence)]));
    if (positions.length > 0) await shipTo(Math.max(...positions));
    else shipSoon();
    return results;
  };

  const read: EventBackend["read"] = async (request): Promise<Result<ReadPage, typeof CURSOR_UNKNOWN>> => {
    if (shipped === undefined) await ship();
    else if (shipped < rows.head()) shipSoon();
    const page = log.read(request);
    if (page.tag === "err") return page;
    const end = shipped!;
    const { events, next } = page.value;
    const last = Math.min(decodeCursor(next)!.position, Math.max(end, decodeCursor(request.cursor ?? "")?.position ?? 0));
    return { ...page, value: { ...page.value, events: events.filter((event) => Number(event.sequence) <= end), next: encodeCursor({ log: log.id, position: last }), head: encodeCursor({ log: log.id, position: end }) } };
  };

  const later = (one: ReplicaChange): Promise<void> => {
    changes = [...changes, one];
    return shipTo(0);
  };
  const letterOf = (kind: DeadLetter["kind"], actor: string, id: string): DeadLetter | undefined => log.deadLetters.list({ kind, actor }).find((letter) => letter.id === id);

  return {
    id: log.id,
    epoch,
    shipped: () => shipped ?? 0,
    ship,
    append,
    read,
    async head() {
      if (shipped === undefined) await ship();
      return encodeCursor({ log: log.id, position: shipped! });
    },
    ack(consumer, cursor): Result<ConsumerPosition, typeof CURSOR_UNKNOWN> {
      const kept = log.ack(consumer, cursor);
      if (kept.tag === "ok") changes = [...changes.filter((one) => one.kind !== "ack" || one.consumer !== consumer), { kind: "ack", consumer, position: kept.value.position }];
      return kept;
    },
    positions: () => log.positions(),
    position: (consumer) => log.position(consumer),
    get: (id) => log.get(id),
    deadLetters: {
      async add(kind, actor, letter) {
        log.deadLetters.add(kind, actor, letter);
        await later({ kind: "letter", letter: letterOf(kind, actor, letter.id)! });
      },
      list: (filter) => log.deadLetters.list(filter),
      async remove(kind, actor, id) {
        const had = log.deadLetters.remove(kind, actor, id);
        await later({ kind: "no-letter", letter: { kind, actor, id } });
        return had;
      },
      async requestRetry(consumer, id) {
        const had = log.deadLetters.requestRetry(consumer, id);
        const letter = letterOf("consumer", consumer, id);
        if (letter !== undefined) await later({ kind: "letter", letter });
        return had;
      },
    },
    sweep: (request) => log.sweep(request),
    archivable: (request) => log.archivable(request),
    async dropArchived(batch) {
      const record = log.dropArchived(batch);
      await later({ kind: "drop", type: batch.type, through: batch.through });
      return record;
    },
    async redact(id, reason) {
      const redaction = log.redact(id, reason);
      if (redaction !== undefined) await later({ kind: "redact", id, reason });
      return redaction;
    },
  };
}
