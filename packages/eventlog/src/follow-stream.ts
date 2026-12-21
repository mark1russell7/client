/**
 * The follow of a topic as a stream: the stored events after a cursor, one item `caught-up`, then each new event.
 *
 * - The follow reads the log only when the reader takes the next item. It keeps no queue and no cache, so a slow reader
 *   costs no memory, and a redaction applies to each later item.
 * - A ring of the doorbell starts the next read. The rings of 100 ms join. A read each 5 seconds is the backstop.
 * - A reader that takes no item for 10 minutes gets `SLOW_CONSUMER` with its next item. It starts again from its cursor.
 * - Each read applies the access rule of the reader again, so a change of a right applies to an open follow.
 *
 * This module has no browser and no Node import.
 */

import { delay, platformClock, type Clock } from "@mark1russell7/algebra/clock";
import { CURSOR_UNKNOWN } from "./cursor.js";
import { type Doorbell } from "./doorbell.js";
import { type EventEnvelope } from "./envelope.js";
import { type EventBackend } from "./backend.js";
import { type PrunedRange, type ReadRequest, type Topic } from "./log.js";

/** The time of the backstop read of a follow with no ring. */
export const FOLLOW_BACKSTOP_MS: number = 5000;

/** The time that joins the rings of a burst. */
export const FOLLOW_JOIN_MS: number = 100;

/** The longest time that a reader can leave an item. */
export const FOLLOW_SLOW_MS: number = 600_000;

/** One item of a follow. */
export type FollowItem =
  | { readonly kind: "events"; readonly events: readonly EventEnvelope[]; readonly cursor: string; readonly pruned?: readonly PrunedRange[] | undefined }
  | { readonly kind: "caught-up"; readonly cursor: string };

/** The error that ends a follow. A retryable follow starts again from the last cursor. */
export class FollowError extends Error {
  override readonly name = "FollowError";

  readonly code: typeof CURSOR_UNKNOWN | "SLOW_CONSUMER";
  readonly retryable: boolean;

  constructor(code: typeof CURSOR_UNKNOWN | "SLOW_CONSUMER", retryable: boolean) {
    super(code === "SLOW_CONSUMER" ? "The reader took no item for too long. Start again from the last cursor." : "The log does not know the cursor.");
    this.code = code;
    this.retryable = retryable;
  }
}

/** The options of a follow. */
export interface FollowOptions {
  readonly log: Pick<EventBackend, "read">;
  readonly doorbell: Doorbell;
  readonly topic: Topic;
  /** The cursor of the last item. An absent value starts at the first event. */
  readonly cursor?: string | undefined;
  /** This function gives the workspaces that the reader can read at this time. */
  readonly readable: () => ReadRequest["readable"] | Promise<ReadRequest["readable"]>;
  /** The highest count of events of one item. */
  readonly limit?: number | undefined;
  /** The signal that ends the follow. */
  readonly signal?: AbortSignal | undefined;
  /** The clock of the timers. The default does not keep the process alive. */
  readonly clock?: Clock | undefined;
  readonly backstopMs?: number | undefined;
  readonly joinMs?: number | undefined;
  readonly slowMs?: number | undefined;
}

/** This function follows a topic until the signal ends it. It throws a `FollowError`. */
export async function* followEvents(options: FollowOptions): AsyncGenerator<FollowItem, void> {
  const { log, doorbell, topic, signal, limit } = options;
  const clock = options.clock ?? platformClock({ unref: true });
  const slowMs = options.slowMs ?? FOLLOW_SLOW_MS;
  let cursor = options.cursor;
  let caughtUp = false;
  const ended = (): boolean => signal?.aborted === true;

  /** This function gives one item, and ends the follow when the reader took the next one too late. */
  async function* give(item: FollowItem): AsyncGenerator<FollowItem, void> {
    const given = clock.now();
    yield item;
    if (clock.now() - given >= slowMs) throw new FollowError("SLOW_CONSUMER", true);
  }

  while (!ended()) {
    const seen = doorbell.count();
    const page = await log.read({ topic, cursor, limit, readable: await options.readable() });
    if (page.tag === "err") throw new FollowError(CURSOR_UNKNOWN, false);
    const { events, next, head, pruned } = page.value;
    cursor = next;
    if (events.length > 0 || pruned !== undefined) yield* give({ kind: "events", events, cursor: next, ...(pruned === undefined ? {} : { pruned }) });
    if (next !== head) continue;
    if (!caughtUp) {
      caughtUp = true;
      yield* give({ kind: "caught-up", cursor: next });
    }
    const rang = await doorbell.wait(seen, { ms: options.backstopMs ?? FOLLOW_BACKSTOP_MS, clock, signal });
    if (rang && !ended()) await delay(clock, options.joinMs ?? FOLLOW_JOIN_MS);
  }
}
