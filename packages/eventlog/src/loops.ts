/**
 * The loops of the log, on the loop core of `@mark1russell7/service`. They are the retention sweep, the send of an outbox,
 * the move to the backup store and the send to the replica.
 * The caller starts and stops each loop. This module has no browser and no Node import.
 */

import { quantity, type Quantity } from "@mark1russell7/quantity";
import { loop, pollSchedule, type Loop, type LoopOptions } from "@mark1russell7/service/loop";
import { type EventBackend } from "./backend.js";
import { type ArchiveSource, type ArchiveStore, archiveStep } from "./archive.js";
import { type Outbox, type SendEvents } from "./outbox.js";
import { type ReplicatedLog } from "./replica.js";

/** The count of events of one type that one round of the sweep removes at most. */
export const DEFAULT_SWEEP_LIMIT: number = 500;

/** The options of a loop of the log. */
export interface LogLoopOptions extends Omit<LoopOptions, "name"> {
  readonly name?: string | undefined;
  readonly interval?: Quantity | undefined;
  readonly timeout?: Quantity | undefined;
}

/** This function makes the loop of the retention sweep. It starts each day, in small steps while events stay. */
export function sweepLoop(log: Pick<EventBackend, "sweep">, options: LogLoopOptions & { readonly limit?: number | undefined } = {}): Loop {
  const { name = "eventlog.sweep", interval = quantity(24, "h"), timeout = quantity(5, "min"), limit = DEFAULT_SWEEP_LIMIT, ...rest } = options;
  return loop(pollSchedule({ interval, jitter: 0.1, timeout }), async () => ((await log.sweep({ limit })).more ? "more" : undefined), { ...rest, name });
}

/** This function makes the send loop of an outbox. A failed send keeps each event for the next round. */
export function outboxLoop(outbox: Outbox, send: SendEvents, options: LogLoopOptions = {}): Loop {
  const { name = "eventlog.outbox", interval = quantity(5, "s"), timeout = quantity(30, "s"), ...rest } = options;
  return loop(pollSchedule({ interval, jitter: 0.1, timeout }), async () => ((await outbox.flush(send)).more ? "more" : undefined), { ...rest, name });
}

/** This function makes the loop that moves old events to a backup store. It starts each day, in batches while events are old. */
export function archiveLoop(log: ArchiveSource, store: ArchiveStore, options: LogLoopOptions = {}): Loop {
  const { name = "eventlog.archive", interval = quantity(24, "h"), timeout = quantity(5, "min"), ...rest } = options;
  return loop(pollSchedule({ interval, jitter: 0.1, timeout }), async () => ((await archiveStep(log, store)).length > 0 ? "more" : undefined), { ...rest, name });
}

/** This function makes the loop that sends the last rows to the replica. It sends the rows that a cut of the replica left. */
export function replicaLoop(log: Pick<ReplicatedLog, "ship">, options: LogLoopOptions = {}): Loop {
  const { name = "eventlog.replica", interval = quantity(1, "s"), timeout = quantity(30, "s"), ...rest } = options;
  return loop(pollSchedule({ interval, jitter: 0.1, timeout }), () => log.ship(), { ...rest, name });
}
