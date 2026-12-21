/**
 * The consumer that obeys the switches of each event type: the delivery, the order, the credit, the retries, the lanes,
 * the groups and the times.
 *
 * The consumer keeps its state in a SQLite connection of its own: its cursor, and one row for each event that waits.
 * Thus each switch is a rule on these rows, and it operates the same on each backend of the log.
 *
 * - An intake reads the events after the cursor. It writes their rows and the new cursor in one transaction.
 * - A row can go when its time came, no worker has it, and no earlier row of its order waits. The lane decides first,
 *   and then the position.
 * - `at-most-once` keeps a record of the work and removes the row before the work. `at-least-once` removes the row after
 *   the work. `effectively-once` does the work, its record and the removal in one transaction, so the work writes in the
 *   same connection.
 * - The workers of a queue share one connection file and one consumer id. A lease gives a row to one worker.
 *
 * A step reads no clock of its own and waits for nothing but the backend and the work. `run` adds the waits. This
 * module has no browser and no Node import.
 */

import { delay, platformClock, type Cancel, type Clock } from "@mark1russell7/algebra/clock";
import { migrate, transaction, type SqlConnection, type SqlStatement } from "@mark1russell7/sqlite/portable";
import { backoffDelay, doublingBackoff, type Backoff } from "@mark1russell7/service/backoff";
import { errorMessage } from "@mark1russell7/text";
import { hasType, sequenceText } from "./admission.js";
import { type EventBackend } from "./backend.js";
import { type EventTypeEntry } from "./catalog.js";
import { producerLinks } from "./consume.js";
import { decodeCursor, encodeCursor } from "./cursor.js";
import { type DeadLetter } from "./dead-letters.js";
import { createDoorbell, type Doorbell } from "./doorbell.js";
import { type EventEnvelope, type JsonValue } from "./envelope.js";
import { FOLLOW_JOIN_MS, FollowError, followEvents, type FollowItem } from "./follow-stream.js";
import { MAX_READ_EVENTS, type ReadRequest, type Topic } from "./log.js";
import { settingsOf, type EventSettings } from "./options.js";
import { openProcessed } from "./processed.js";
import { countDeliveries, observeAsync, type DeliveryOutcome } from "./telemetry.js";

/** This function changes the data of one version into the data of the next version. */
export type Upcaster = (data: JsonValue | undefined) => JsonValue | undefined;

/** The options of `openSubscription`. */
export interface SubscriptionOptions {
  readonly log: EventBackend;
  readonly catalog: readonly EventTypeEntry[];
  /** The id of the consumer. Two consumers each get each event. The workers of a queue have one id. */
  readonly consumer: string;
  readonly topic: Topic;
  readonly readable: ReadRequest["readable"];
  /**
   * The work of one call: one event, or a group of the switch `batch`. It throws to fail. For `effectively-once`, it
   * writes in the connection of the subscription and does not await.
   */
  readonly handle: (events: readonly EventEnvelope[]) => void | Promise<void>;
  /** The clock: the time in milliseconds since 1970-01-01T00:00:00Z. */
  readonly now: () => number;
  /** The id of this worker of a queue. The default is `worker`. Give each worker that operates at the same time its own id. */
  readonly worker?: string | undefined;
  /** Where a consumer with no position starts: `start` (the default) or `head`. */
  readonly from?: "start" | "head" | undefined;
  /** The versions that the consumer reads, for each type. An absent type accepts each version. */
  readonly accepts?: Readonly<Record<string, readonly number[]>> | undefined;
  /** For `upcast`: for each type and version, the function that gives the data of the next version. */
  readonly upcasters?: Readonly<Record<string, Readonly<Record<number, Upcaster>>>> | undefined;
  /** What a cursor that the log does not know does: `throw` (the default), or `start` again from the first event. */
  readonly onReset?: "throw" | "start" | undefined;
  /** The name of the table of the rows. The default is `deliveries`. */
  readonly table?: string | undefined;
}

/** The counts of the events of a step, by what the step did with them. */
export type DeliveryCounts = Readonly<Record<DeliveryOutcome, number>>;

/** The report of one step. */
export interface StepReport {
  readonly counts: DeliveryCounts;
  /** The count of the new rows. */
  readonly read: number;
  /** True when no event can go at this time. */
  readonly idle: boolean;
  /** True when an event with the failure `stop` stops the consumer. `resume` lets it go on. */
  readonly stopped: boolean;
  /** The earliest time at which an event that waits can go, or `undefined`. */
  readonly nextAt: number | undefined;
  /** The ranges that the log removed before this consumer read them. */
  readonly pruned: number;
}

/** The options of `run`. */
export interface RunOptions {
  /** The signal that ends the run. */
  readonly signal: AbortSignal;
  /** The doorbell of the log. With none, only the backstop read finds a new event. */
  readonly doorbell?: Doorbell | undefined;
  readonly clock?: Clock | undefined;
  /** This function follows the log from a cursor, for a log behind a network. The default follows `log`. */
  readonly follow?: ((cursor: string | undefined, signal: AbortSignal) => AsyncIterable<FollowItem>) | undefined;
  readonly onStep?: ((report: StepReport) => void) | undefined;
}

/** An open subscription. */
export interface Subscription {
  /** This function reads new events, and does the work of one event or one group. */
  step(): Promise<StepReport>;
  /** This function does steps until no event can go, and gives the sum of their reports. */
  drain(): Promise<StepReport>;
  /** This function drains, waits for the next event by the switch `receive`, and starts again, until the signal. */
  run(options: RunOptions): Promise<void>;
  /** This function gives the count of the events that wait in the rows of the consumer. */
  waiting(): number;
  /** This function gives the counts of the events since the open, also of a step that failed. */
  totals(): DeliveryCounts;
  /** This function lets a stopped consumer go on: `retry` tries the event again, and `skip` leaves it out. It gives the count of the events. */
  resume(how: "retry" | "skip"): number;
  /**
   * This function removes the records of the work of before a time, and gives their count. A
   * record that stays longer than its event prevents a second start of the work after a new start from the first event.
   */
  forget(before: number): number;
}

/** One row that waits. */
interface Row {
  readonly seq: number;
  readonly id: string;
  readonly type: string;
  readonly tries: number;
  readonly expires_at: number | null;
}

/** The counts of a step before it did an event. */
const NONE: DeliveryCounts = { done: 0, duplicate: 0, retried: 0, "dead-letter": 0, stopped: 0, skipped: 0, expired: 0, dropped: 0, gone: 0 };

/** The count of the steps of a drain between two reads of the log. */
const READ_STEPS: number = 32;

/** The waits of a run after a failure of the backend. */
const RUN_BACKOFF: Backoff = doublingBackoff(100, 30_000);

/** The end of the lease of a broadcast: it has one worker, and its next open ends the lease. */
const NO_END: number = Number.MAX_SAFE_INTEGER;

/** An error that a second try does not repair: a version that the consumer cannot read. */
class UnknownVersionError extends Error {
  override readonly name = "UnknownVersionError";
}

/** This function opens a subscription. It throws when the topic has no type, or when its types receive events in two ways. */
export function openSubscription(db: SqlConnection, options: SubscriptionOptions): Subscription {
  const { log, consumer, topic, now, worker = "worker", table = "deliveries" } = options;
  if (!/^[a-z][a-z0-9_]{0,39}$/u.test(table)) throw new RangeError(`The table name ${table} is not valid.`);
  const entries = new Map(options.catalog.filter((entry) => hasType(topic.types, entry.type)).map((entry) => [entry.type, entry] as const));
  const settings = new Map([...entries].map(([type, entry]) => [type, settingsOf(entry)] as const));
  const [first] = settings.values();
  if (first === undefined) throw new RangeError("The topic has no type of the catalog.");
  for (const [type, one] of settings) {
    for (const name of ["receive", "backpressure"] as const) {
      if (JSON.stringify(one[name]) !== JSON.stringify(first[name])) throw new RangeError(`The type ${type} has another ${name} than the other types of the topic. Open one subscription for each ${name}.`);
    }
  }
  const { receive, backpressure } = first;

  migrate(
    db,
    [
      (one) => {
        one.exec(
          `CREATE TABLE ${table} (consumer TEXT NOT NULL, seq INTEGER NOT NULL, id TEXT NOT NULL, type TEXT NOT NULL, scope TEXT, lane INTEGER NOT NULL, admitted_at INTEGER NOT NULL, ` +
            `visible_at INTEGER NOT NULL, expires_at INTEGER, lease_until INTEGER NOT NULL DEFAULT 0, worker TEXT, tries INTEGER NOT NULL DEFAULT 0, stopped INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (consumer, seq)) STRICT, WITHOUT ROWID`,
        );
        one.exec(`CREATE INDEX ${table}_scope ON ${table} (consumer, scope, seq)`);
        one.exec(`CREATE INDEX ${table}_type ON ${table} (consumer, type, seq)`);
        // Each step looks for these rows, and most of the time there is none. Without the indexes, a step reads each row that waits.
        one.exec(`CREATE INDEX ${table}_expires ON ${table} (consumer, expires_at) WHERE expires_at IS NOT NULL`);
        one.exec(`CREATE INDEX ${table}_stopped ON ${table} (consumer, seq) WHERE stopped = 1`);
        one.exec(`CREATE TABLE ${table}_cursors (consumer TEXT PRIMARY KEY, log TEXT NOT NULL, position INTEGER NOT NULL) STRICT`);
      },
    ],
    { part: `eventlog-deliveries:${table}`, name: `deliveries ${table}` },
  );
  const processed = openProcessed(db, { now, table: `${table}_done`, nested: "savepoint" });
  const statements = new Map<string, SqlStatement>();
  const sql = (text: string): SqlStatement => {
    let found = statements.get(text);
    if (found === undefined) statements.set(text, (found = db.prepare(text)));
    return found;
  };
  const write = <T>(work: () => T): T => transaction(db, work);

  // A worker that starts again has no work in progress, so its old leases end.
  write(() => sql(`UPDATE ${table} SET lease_until = 0, worker = NULL WHERE consumer = ? AND worker = ?`).run(consumer, worker));

  const cursorRow = (): { log: string; position: number } | undefined => sql(`SELECT log, position FROM ${table}_cursors WHERE consumer = ?`).get(consumer) as { log: string; position: number } | undefined;
  const setCursor = (position: number): void => {
    sql(`INSERT INTO ${table}_cursors (consumer, log, position) VALUES (?, ?, ?) ON CONFLICT (consumer) DO UPDATE SET log = excluded.log, position = excluded.position`).run(consumer, log.id, position);
  };
  const waiting = (): number => (sql(`SELECT count(*) AS n FROM ${table} WHERE consumer = ?`).get(consumer) as { n: number }).n;
  /** The events that use the credit. An event that waits for its delay uses none, so it stops no other event. */
  const inCredit = (time: number): number => (sql(`SELECT count(*) AS n FROM ${table} WHERE consumer = ? AND (visible_at <= ? OR tries > 0)`).get(consumer, time) as { n: number }).n;
  const removeRow = (seq: number): void => {
    sql(`DELETE FROM ${table} WHERE consumer = ? AND seq = ?`).run(consumer, seq);
  };

  /** This function gives the cursor of the next read. A new consumer takes its position in the log. */
  const cursorOf = async (): Promise<string | undefined> => {
    const kept = cursorRow();
    if (kept !== undefined) return encodeCursor({ log: kept.log, position: kept.position });
    const known = (await log.position(consumer))?.cursor ?? (options.from === "head" ? await log.head() : undefined);
    if (known !== undefined) write(() => setCursor(decodeCursor(known)!.position));
    return known;
  };

  /** The order of an event: the events with one text come in the order of the log. `null` is no order. */
  const scopeOf = (event: EventEnvelope, one: EventSettings): string | null => {
    if (one.order === "none") return null;
    if (one.order === "total") return "total";
    return JSON.stringify(one.order === "workspace" ? [event.type, event.workspace] : [event.type, event.workspace, event.subject ?? event.id]);
  };

  /** This function writes the rows of a page and its cursor in one transaction. It gives the counts of the new and the dropped rows. */
  const admit = (events: readonly EventEnvelope[], next: string): { readonly read: number; readonly dropped: number } =>
    write(() => {
      const time = now();
      const before = cursorRow()?.position ?? 0;
      const after = decodeCursor(next)!.position;
      let read = 0;
      let dropped = 0;
      let used = backpressure.mode === "drop-newest" ? inCredit(time) : 0;
      for (const event of events) {
        const seq = Number(event.sequence);
        const one = settings.get(event.type);
        // Two workers can read one page. The first one writes its rows.
        if (one === undefined || seq <= before) continue;
        if (backpressure.mode === "drop-newest" && used >= backpressure.items) {
          dropped += 1;
          continue;
        }
        const at = Date.parse(event.recordedtime!);
        sql(`INSERT INTO ${table} (consumer, seq, id, type, scope, lane, admitted_at, visible_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
          consumer,
          seq,
          event.id,
          event.type,
          scopeOf(event, one),
          one.lane,
          time,
          at + one.delayMs,
          one.expiryMs === undefined ? null : at + one.expiryMs,
        );
        read += 1;
        used += 1;
      }
      if (after > before) setCursor(after);
      if (backpressure.mode === "drop-oldest") {
        const over = inCredit(time) - backpressure.items;
        if (over > 0) {
          const old = sql(`SELECT seq FROM ${table} WHERE consumer = ? AND lease_until <= ? AND (visible_at <= ? OR tries > 0) ORDER BY seq LIMIT ?`).all(consumer, time, time, over) as { seq: number }[];
          for (const row of old) removeRow(row.seq);
          dropped += old.length;
        }
      }
      return { read, dropped };
    });

  /** The count of the events that the next read can take: the credit that is left, or a full page. */
  const room = (): number => (backpressure.mode === "credit" ? Math.max(0, Math.min(MAX_READ_EVENTS, backpressure.items - inCredit(now()))) : MAX_READ_EVENTS);

  /** This function reads one page after the cursor. */
  const intake = async (): Promise<{ readonly read: number; readonly dropped: number; readonly pruned: number; readonly more: boolean }> => {
    const limit = room();
    if (limit === 0) return { read: 0, dropped: 0, pruned: 0, more: false };
    const cursor = await cursorOf();
    const page = await log.read({ topic: { ...topic, types: [...settings.keys()] }, readable: options.readable, cursor, limit });
    if (page.tag === "err") {
      if (options.onReset !== "start") throw new FollowError(page.error, false);
      // The rows have positions of the lost log. Each of their events that the log has comes again.
      write(() => {
        sql(`DELETE FROM ${table} WHERE consumer = ?`).run(consumer);
        setCursor(0);
      });
      return { read: 0, dropped: 0, pruned: 0, more: true };
    }
    const { events, next, head, pruned } = page.value;
    return { ...admit(events, next), pruned: pruned?.length ?? 0, more: next !== head };
  };

  /** This function puts the dead letters with a request for one more delivery back into the rows. */
  const reviveLetters = async (): Promise<void> => {
    const letters = (await log.deadLetters.list({ kind: "consumer", actor: consumer })).filter((letter: DeadLetter) => letter.retry);
    for (const letter of letters) {
      const event = await log.get(letter.id);
      const one = event === undefined ? undefined : settings.get(event.type);
      if (event !== undefined && one !== undefined) {
        const time = now();
        // The other events of its order went on without it, so it has no order. It gets one try.
        write(() =>
          sql(`INSERT OR IGNORE INTO ${table} (consumer, seq, id, type, scope, lane, admitted_at, visible_at, tries) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?)`).run(consumer, Number(event.sequence), event.id, event.type, one.lane, time, time, one.retry.tries - 1),
        );
      }
      // An event with no body cannot come again, so its dead letter goes too.
      await log.deadLetters.remove("consumer", consumer, letter.id);
    }
  };

  /** This function gives the rows of the next call, and gives them to this worker. */
  const take = (): { readonly rows: readonly Row[]; readonly one: EventSettings | undefined; readonly expired: number } =>
    write(() => {
      const time = now();
      const expired = Number((sql(`DELETE FROM ${table} WHERE consumer = ? AND lease_until <= ? AND expires_at <= ?`).run(consumer, time, time) as { changes: number | bigint }).changes);
      // An earlier row of the same order stops a row, except when the two can go in one group.
      const free =
        `FROM ${table} AS r WHERE consumer = ? AND type = ? AND visible_at <= ? AND lease_until <= ? AND stopped = 0 ` +
        `AND (scope IS NULL OR NOT EXISTS (SELECT 1 FROM ${table} AS e WHERE e.consumer = r.consumer AND e.scope = r.scope AND e.seq < r.seq AND (? = 1 OR e.type <> r.type OR e.visible_at > ? OR e.lease_until > ? OR e.tries > 0 OR e.stopped = 1)))`;
      const heads = [...settings]
        .map(([type, one]) => ({ type, one, row: sql(`SELECT seq, id, type, tries, expires_at, admitted_at ${free} ORDER BY seq LIMIT 1`).get(consumer, type, time, time, 1, time, time) as (Row & { admitted_at: number }) | undefined }))
        .filter((head) => head.row !== undefined)
        .sort((a, b) => a.one.lane - b.one.lane || a.row!.seq - b.row!.seq);
      for (const { type, one, row } of heads) {
        const head = row!;
        // After a failure, each event of a group goes alone. Thus one bad event does not make its group fail again.
        const group =
          one.batch.events === 1 || head.tries > 0
            ? [head]
            : (sql(`SELECT seq, id, type, tries, expires_at ${free} AND tries = 0 ORDER BY seq LIMIT ?`).all(consumer, type, time, time, 0, time, time, one.batch.events) as unknown as Row[]);
        if (head.tries === 0 && group.length < one.batch.events && time < head.admitted_at + one.batch.waitMs) continue;
        for (const each of group) {
          sql(`UPDATE ${table} SET lease_until = ?, worker = ? WHERE consumer = ? AND seq = ?`).run(one.leaseMs === undefined ? NO_END : time + one.leaseMs, worker, consumer, each.seq);
        }
        return { rows: group, one, expired };
      }
      return { rows: [], one: undefined, expired };
    });

  /** This function gives an event in the version that the consumer reads. It throws an `UnknownVersionError`. */
  const readable = (event: EventEnvelope, one: EventSettings): EventEnvelope => {
    const accepted = options.accepts?.[event.type];
    if (one.versions === "accepts") {
      if (accepted === undefined || accepted.includes(event.schemaversion)) return event;
      throw new UnknownVersionError(`unknown-version: ${event.type} ${String(event.schemaversion)}`);
    }
    const newest = Math.max(...entries.get(event.type)!.versions.map((version) => version.version));
    let { data } = event;
    for (let version = event.schemaversion; version < newest; version += 1) {
      const upcast = options.upcasters?.[event.type]?.[version];
      if (upcast === undefined) throw new UnknownVersionError(`unknown-version: ${event.type} ${String(version)} has no function to the next version`);
      data = upcast(data);
    }
    return { ...event, schemaversion: newest, ...(data === undefined ? {} : { data }) };
  };

  /** This function does what the switches tell after a failure of one event. */
  const fail = async (row: Row, one: EventSettings, error: unknown): Promise<DeliveryOutcome> => {
    const tries = row.tries + 1;
    if (one.delivery === "at-most-once") return "skipped";
    if (tries < one.retry.tries && !(error instanceof UnknownVersionError)) {
      const at = now() + backoffDelay({ base: one.retry.baseMs, factor: 2, cap: one.retry.capMs }, tries);
      write(() => sql(`UPDATE ${table} SET tries = ?, visible_at = ?, lease_until = 0, worker = NULL WHERE consumer = ? AND seq = ?`).run(tries, at, consumer, row.seq));
      return "retried";
    }
    if (one.failure === "stop") {
      write(() => sql(`UPDATE ${table} SET tries = ?, stopped = 1, lease_until = 0, worker = NULL WHERE consumer = ? AND seq = ?`).run(tries, consumer, row.seq));
      return "stopped";
    }
    // The dead letter comes first. A stop between the two gives the event again, and does not lose it.
    await log.deadLetters.add("consumer", consumer, { id: row.id, sequence: sequenceText(row.seq), error: errorMessage(error), tries });
    write(() => removeRow(row.seq));
    return "dead-letter";
  };

  /** This function does the work of the rows of one call. */
  const deliver = async (rows: readonly Row[], one: EventSettings, counts: Record<DeliveryOutcome, number>): Promise<void> => {
    let ready: { readonly row: Row; readonly event: EventEnvelope }[] = [];
    for (const row of rows) {
      const event = await log.get(row.id);
      if (event === undefined) {
        // The log removed the event or its body after the read.
        write(() => removeRow(row.seq));
        counts.gone += 1;
        continue;
      }
      try {
        ready.push({ row, event: readable(event, one) });
      } catch (error) {
        counts[await fail(row, one, error)] += 1;
      }
    }
    // The reads of the events took time, so an event can be too old now.
    const time = now();
    const old = ready.filter(({ row }) => row.expires_at !== null && row.expires_at <= time);
    ready = ready.filter((each) => !old.includes(each));
    counts.expired += old.length;
    if (old.length > 0) write(() => old.forEach(({ row }) => removeRow(row.seq)));
    if (one.delivery === "at-most-once") {
      // The record of the work comes before the work. Thus a new read from the first event starts no work again.
      const fresh = write(() =>
        ready.filter(({ row }) => {
          removeRow(row.seq);
          if (processed.has(consumer, row.id)) return false;
          processed.mark(consumer, row.id);
          return true;
        }),
      );
      counts.duplicate += ready.length - fresh.length;
      ready = fresh;
    }
    const events = ready.map(({ event }) => event);
    if (events.length === 0) return;
    const links = events.flatMap(producerLinks);
    try {
      if (one.delivery === "effectively-once") {
        const did = await observeAsync(
          "consume.event",
          async () =>
            write(() => {
              const fresh = ready.filter(({ row }) => !processed.has(consumer, row.id));
              const result = fresh.length === 0 ? undefined : options.handle(fresh.map(({ event }) => event));
              if (typeof (result as { then?: unknown } | undefined)?.then === "function") throw new TypeError("The work of an effectively-once event must not await: the transaction ends first.");
              for (const { row } of ready) {
                processed.mark(consumer, row.id);
                removeRow(row.seq);
              }
              return fresh.length;
            }),
          links,
        );
        counts.done += did;
        counts.duplicate += ready.length - did;
        return;
      }
      await observeAsync("consume.event", async () => options.handle(events), links);
      if (one.delivery === "at-least-once") write(() => ready.forEach(({ row }) => removeRow(row.seq)));
      counts.done += ready.length;
    } catch (error) {
      if (ready.length === 1) counts[await fail(ready[0]!.row, one, error)] += 1;
      else if (one.delivery === "at-most-once") counts.skipped += ready.length;
      else {
        // The failure of a group is not a try of each event: the events go again, one by one.
        write(() => ready.forEach(({ row }) => sql(`UPDATE ${table} SET tries = max(tries, 1), lease_until = 0, worker = NULL WHERE consumer = ? AND seq = ?`).run(consumer, row.seq)));
        counts.retried += ready.length;
      }
    }
  };

  /** This function takes the rows of the next call and does their work. A failure of the backend gives the rows back. */
  const work = async (counts: Record<DeliveryOutcome, number>): Promise<number> => {
    const { rows, one, expired } = take();
    counts.expired += expired;
    if (one === undefined) return 0;
    try {
      await deliver(rows, one, counts);
    } catch (error) {
      write(() => rows.forEach((row) => sql(`UPDATE ${table} SET lease_until = 0, worker = NULL WHERE consumer = ? AND seq = ? AND worker = ?`).run(consumer, row.seq, worker)));
      throw error;
    }
    return rows.length;
  };

  /** This function gives the log the position before the first event that waits, so the log shows the lag. */
  let acked = -1;
  const ack = async (): Promise<void> => {
    const oldest = (sql(`SELECT min(seq) AS seq FROM ${table} WHERE consumer = ?`).get(consumer) as { seq: number | null }).seq;
    const kept = cursorRow();
    const position = oldest === null ? kept?.position : oldest - 1;
    if (position === undefined || position <= acked) return;
    await log.ack(consumer, encodeCursor({ log: log.id, position }));
    acked = position;
  };

  /** This function gives the earliest time at which a row can go, or `undefined`. */
  const nextAt = (): number | undefined => {
    const time = now();
    const next = sql(`SELECT min(CASE WHEN lease_until > ? THEN lease_until ELSE visible_at END) AS at FROM ${table} WHERE consumer = ? AND stopped = 0 AND max(lease_until, visible_at) > ? AND lease_until < ?`).get(time, consumer, time, NO_END) as { at: number | null };
    const groups = [...settings].flatMap(([type, one]) => {
      if (one.batch.events === 1) return [];
      const head = sql(`SELECT min(admitted_at) AS at FROM ${table} WHERE consumer = ? AND type = ? AND visible_at <= ? AND stopped = 0`).get(consumer, type, time) as { at: number | null };
      // A group whose wait ended and that did not go waits for another row, and that row has its own time.
      return head.at === null || head.at + one.batch.waitMs <= time ? [] : [head.at + one.batch.waitMs];
    });
    const times = [...(next.at === null ? [] : [next.at]), ...groups];
    return times.length === 0 ? undefined : Math.min(...times);
  };

  const totals = { ...NONE };
  /** This function does one step. `fetch` false leaves out the read of the log. */
  const stepOf = (fetch: boolean): Promise<StepReport> =>
    observeAsync("consume", async () => {
      const held = sql(`SELECT 1 AS one FROM ${table} WHERE consumer = ? AND stopped = 1 LIMIT 1`).get(consumer) !== undefined;
      if (held) return { counts: NONE, read: 0, pruned: 0, idle: true, stopped: true, nextAt: undefined };
      const counts = { ...NONE };
      try {
        if (fetch) await reviveLetters();
        const page = fetch ? await intake() : { read: 0, dropped: 0, pruned: 0, more: false };
        counts.dropped += page.dropped;
        const took = await work(counts);
        const idle = took === 0 && !page.more;
        if (idle && fetch) await ack();
        return { counts, read: page.read, pruned: page.pruned, idle, stopped: counts.stopped > 0, nextAt: idle ? nextAt() : undefined };
      } finally {
        // A failure of the backend ends the step, and the events before it still count.
        countDeliveries(counts);
        for (const name of Object.keys(counts) as DeliveryOutcome[]) totals[name] += counts[name];
      }
    });

  /** This function adds the counts of two reports. The state is that of the later one. */
  const plus = (a: StepReport, b: StepReport): StepReport => ({
    ...b,
    counts: Object.fromEntries(Object.keys(NONE).map((name) => [name, a.counts[name as DeliveryOutcome] + b.counts[name as DeliveryOutcome]])) as unknown as DeliveryCounts,
    read: a.read + b.read,
    pruned: a.pruned + b.pruned,
  });

  /** This function does steps until a step with a read finds nothing to do. It reads the log at the first step, and then at each `READ_STEPS` steps. */
  const drainOf = async (onStep?: (report: StepReport) => void): Promise<StepReport> => {
    let sum: StepReport | undefined;
    for (let count = 0; ; count += 1) {
      const fetch = count % READ_STEPS === 0;
      const report = await stepOf(fetch);
      onStep?.(report);
      sum = sum === undefined ? report : plus(sum, report);
      if (report.stopped || (report.idle && fetch)) return sum;
      // The rows ended before the next read, so the next step reads.
      if (report.idle) count = -1;
    }
  };

  /** This function gives the stream of the log by the switch `receive`. */
  const followOf = (run: RunOptions, clock: Clock): ((cursor: string | undefined) => AsyncIterable<FollowItem>) => {
    const { signal, follow } = run;
    if (follow !== undefined) return (cursor) => follow(cursor, signal);
    // A poll hears no ring, so only its interval starts a read. A long poll and a stream join no rings.
    const doorbell = receive.mode === "poll" || run.doorbell === undefined ? createDoorbell() : run.doorbell;
    const joinMs = receive.mode === "doorbell" ? FOLLOW_JOIN_MS : 0;
    const one: Topic = { ...topic, types: [...settings.keys()] };
    return (cursor) => followEvents({ log, doorbell, topic: one, cursor, signal, clock, joinMs, backstopMs: receive.ms, limit: Number.isFinite(backpressure.items) ? Math.min(MAX_READ_EVENTS, backpressure.items) : MAX_READ_EVENTS, readable: () => options.readable });
  };

  const run = async (request: RunOptions): Promise<void> => {
    const { signal, onStep } = request;
    const clock = request.clock ?? platformClock({ unref: true });
    const open = followOf(request, clock);
    const ended = new Promise<"ended">((resolve) => {
      if (signal.aborted) resolve("ended");
      else signal.addEventListener("abort", () => resolve("ended"), { once: true });
    });
    let items: AsyncIterator<FollowItem> | undefined;
    let pending: Promise<IteratorResult<FollowItem>> | undefined;
    let failures = 0;
    while (!signal.aborted) {
      let wait: number | undefined;
      let cancel: Cancel | undefined;
      try {
        // The drain reads with the credit, so an item of the stream is only the sign of new events.
        const report = await drainOf(onStep);
        failures = 0;
        wait = report.stopped ? receive.ms : report.nextAt === undefined ? undefined : Math.max(1, report.nextAt - now());
        if (items === undefined) items = open(await cursorOf())[Symbol.asyncIterator]();
        if (pending === undefined) {
          pending = items.next();
          // A failure during a drain comes to the next race. This handler keeps it from ending the process first.
          pending.catch(() => undefined);
        }
        const due = new Promise<"due">((resolve) => {
          if (wait !== undefined) cancel = clock.after(wait, () => resolve("due"));
        });
        const woke = await Promise.race([ended, due, pending]);
        if (woke === "ended" || woke === "due") continue;
        pending = undefined;
        if (woke.done === true) items = undefined;
      } catch (error) {
        // A consumer that lost its place needs a person. Each other failure is a failure of the backend, and it can end.
        if (error instanceof FollowError && !error.retryable) throw error;
        pending = undefined;
        items = undefined;
        failures += 1;
        await Promise.race([ended, delay(clock, backoffDelay(RUN_BACKOFF, failures))]);
      } finally {
        cancel?.();
      }
    }
  };

  return {
    step: () => stepOf(true),
    drain: () => drainOf(),
    run,
    waiting,
    totals: () => ({ ...totals }),
    forget: (before) => processed.prune(before),
    resume: (how) =>
      write(() => {
        const text = how === "skip" ? `DELETE FROM ${table} WHERE consumer = ? AND stopped = 1` : `UPDATE ${table} SET stopped = 0, tries = 0, visible_at = 0 WHERE consumer = ? AND stopped = 1`;
        return Number((sql(text).run(consumer) as { changes: number | bigint }).changes);
      }),
  };
}
