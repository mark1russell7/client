/**
 * One step of a follow: the events of a topic after the cursor of a live query, or a reset.
 *
 * - The cursor of a live query is a position of the log. The log is durable, so a cursor stays good after a restart of
 *   the host. A resume then gives only the events after the cursor, not a new snapshot.
 * - A cursor before a prune of an event of the topic gives a reset too, because the rows of the reader are then old.
 * - A cursor that the log does not know gives a reset with the head. A cursor of another log (a new file after a loss)
 *   and a cursor after the head (a file from an old backup) are unknown. The reader then takes a new snapshot.
 * - Each step applies the access rule of the reader (`readable`). Thus a reader gets no event of a workspace that it
 *   cannot read, also when its topic names that workspace.
 * - A step reads one page. When `caughtUp` is false, the reader reads the next step at once. When it is true, the
 *   reader waits for the doorbell (the change counter of the host) or for its timer.
 *
 * Each step is a span `eventlog.follow` and one point of the histogram `procedures.eventlog.follow.duration`.
 * This module has no browser and no Node import.
 */

import { type Result } from "@mark1russell7/optional";
import { type EventBackend } from "./backend.js";
import { CURSOR_UNKNOWN } from "./cursor.js";
import { type EventEnvelope } from "./envelope.js";
import { type Log, type ReadPage, type ReadRequest } from "./log.js";
import { observeFollow, observeFollowAsync } from "./telemetry.js";

/** The request of one step of a follow. It is a read with a cursor that the reader keeps from its snapshot or its last step. */
export interface FollowRequest extends ReadRequest {
  readonly cursor: string;
}

/**
 * The answer of one step of a follow.
 *
 * - `events`: the events after the cursor, in the order of the log, and the cursor of the next step. `caughtUp` is true
 *   when the step read each event up to the head.
 * - `reset`: the log does not know the cursor. The reader drops its rows and takes a new snapshot at `head` or later.
 */
export type FollowStep =
  | { readonly kind: "events"; readonly events: readonly EventEnvelope[]; readonly cursor: string; readonly caughtUp: boolean }
  | { readonly kind: "reset"; readonly reason: typeof CURSOR_UNKNOWN | typeof CURSOR_PRUNED; readonly head: string };

/** The reason of the reset of a cursor before a prune. */
export const CURSOR_PRUNED = "CURSOR_PRUNED" as const;

/** This function gives the step of a page of a read, or the reason of its reset. */
function stepOf(page: Result<ReadPage, typeof CURSOR_UNKNOWN>): Extract<FollowStep, { readonly kind: "events" }> | typeof CURSOR_UNKNOWN | typeof CURSOR_PRUNED {
  if (page.tag === "err") return page.error;
  const { events, next, head, pruned } = page.value;
  return pruned === undefined ? { kind: "events", events, cursor: next, caughtUp: next === head } : CURSOR_PRUNED;
}

/** This function gives one step of a follow: the events after the cursor, or a reset for a cursor that the log does not know. */
export function followStep(log: Pick<Log, "read" | "head">, request: FollowRequest): FollowStep {
  return observeFollow<FollowStep>(() => {
    const step = stepOf(log.read(request));
    return typeof step === "string" ? { kind: "reset", reason: step, head: log.head() } : step;
  });
}

/** This function is `followStep` for each backend, also for a log on a message broker. It rejects when the broker is away. */
export function followBackendStep(log: Pick<EventBackend, "read" | "head">, request: FollowRequest): Promise<FollowStep> {
  return observeFollowAsync<FollowStep>(async () => {
    const step = stepOf(await log.read(request));
    return typeof step === "string" ? { kind: "reset", reason: step, head: await log.head() } : step;
  });
}
