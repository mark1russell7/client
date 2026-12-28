/**
 * The entry `@procedures/datastore/eventlog`: a source of a live query over the durable log of `@procedures/eventlog`.
 *
 * The position of the live query is the position of the log, so it stays good after a restart of the host. A reader that
 * comes back gets only the changes after its position, not a snapshot.
 *
 * - The log holds the event `db.document.changed` for each write: the table, the id and the names of the changed fields,
 *   and no value. The source reads the current rows from the host.
 * - A position before a prune gives the reset `too-old`. A position of another log or after the head gives the reset `ahead`.
 * - Each read of the log applies the access rule of the reader (`readable`).
 * - The doorbell only wakes the source. A lost ring delays a change by the backstop time, and loses nothing.
 */

import { CURSOR_PRUNED, DOCUMENT_CHANGED, FOLLOW_BACKSTOP_MS, MAX_READ_EVENTS, changedRows, decodeCursor, encodeCursor, followStep, type Doorbell, type EventEnvelope, type Log, type WaitOptions } from "@procedures/eventlog";
import { realClock, type Clock } from "@procedures/client";
import type { LiveChangesSince, LiveOut, LiveRow, LiveSource } from "../contract/live/index.js";

/** The cells of one row. */
export type LiveValues = Readonly<Record<string, unknown>>;

/** The count of the events that a reader can be behind before it gets a snapshot, when the options give no count. */
export const DEFAULT_LIVE_MAX_EVENTS = 5000;

/** The options of a source over the log. */
export interface EventLogLiveSourceOptions {
  /** The log with the events `db.document.changed`. Write the row before the append of its event. */
  readonly log: Pick<Log, "id" | "head" | "read">;
  /** The doorbell of the log: its `ring` is the `onAppend` of the log. */
  readonly doorbell: Pick<Doorbell, "count" | "wait">;
  /** The table of the query, as the events name it. */
  readonly table: string;
  /** The workspaces that the reader can read, from the access rule of the caller: a list, or `all`. */
  readonly readable: readonly string[] | "all";
  /** This function gives the current rows of the query that the reader can read, by id. */
  readonly rows: () => Iterable<readonly [id: string, values: LiveValues]>;
  /** This function gives the current cells of one row. It gives `undefined` when the query does not have the row, or the reader cannot read it. */
  readonly row: (id: string) => LiveValues | undefined;
  /** The highest count of events of one answer. A reader that is more events behind gets a snapshot. The default is 5000. */
  readonly maxEvents?: number | undefined;
  /** The longest time with no read of the head, in ms. It finds an append that did not ring. The default is 5000. */
  readonly backstopMs?: number | undefined;
  /** The clock of the waits. */
  readonly clock?: Clock | undefined;
}

/** This function gives the position of a cursor of the log. */
function positionOf(cursor: string): number {
  const value = decodeCursor(cursor);
  if (value === undefined) throw new TypeError("The log gave a text that is not a cursor");
  return value.position;
}

/**
 * This function gives a source of a live query over the log. Make one source for each reader, because `readable`, `rows`
 * and `row` have the access rule of that reader.
 *
 * A row that moves to a workspace that the reader cannot read gives the reader no event. Append an event in the old
 * workspace too, so that the row leaves the query of its readers.
 */
export function eventLogLiveSource(options: EventLogLiveSourceOptions): LiveSource {
  const { log, doorbell, table, readable, maxEvents = DEFAULT_LIVE_MAX_EVENTS, backstopMs = FOLLOW_BACKSTOP_MS, clock = realClock } = options;
  const topic = { types: [DOCUMENT_CHANGED], subjectPrefix: `${table}/` };
  const head = (): number => positionOf(log.head());

  return {
    log: log.id,
    head,
    snapshot() {
      // The head comes before the rows. A write between the two comes one time more, as a change after the snapshot.
      const position = head();
      const rows = [...options.rows()].map(([id, values]): LiveRow => ({ id, version: position, values }));
      return { type: "snapshot", position, log: log.id, rows };
    },
    changesSince(since): LiveChangesSince {
      const events: EventEnvelope[] = [];
      let cursor = encodeCursor({ log: log.id, position: since });
      let caughtUp = false;
      while (!caughtUp) {
        const step = followStep(log as Log, { topic, cursor, readable, limit: MAX_READ_EVENTS });
        if (step.kind === "reset") return { ok: false, reason: step.reason === CURSOR_PRUNED ? "too-old" : "ahead" };
        for (const event of step.events) events.push(event);
        if (events.length > maxEvents) return { ok: false, reason: "too-old" };
        ({ cursor, caughtUp } = step);
      }
      const rows: LiveRow[] = [];
      const out: LiveOut[] = [];
      for (const { id, sequence } of changedRows(events, table)) {
        const version = Number(sequence);
        const values = options.row(id);
        if (values === undefined) out.push({ id, version });
        else rows.push({ id, version, values });
      }
      return { ok: true, changes: { type: "changes", from: since, position: positionOf(cursor), rows, out } };
    },
    async wait(position, ms, signal) {
      const end = clock.now() + ms;
      // no-raw-loop: a wait of one caller with a time limit (ends when the event log has this wait)
      while (true) {
        // The count comes before the head, so a ring between the two is not lost.
        const seen = doorbell.count();
        if (head() > position) return true;
        const left = end - clock.now();
        if (left <= 0 || signal?.aborted === true) return false;
        await doorbell.wait(seen, { ms: Math.min(left, backstopMs), clock, signal: signal as WaitOptions["signal"] });
      }
    },
  };
}
