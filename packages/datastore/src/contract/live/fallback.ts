/**
 * The selection of the transport of a live query. A network or a proxy can refuse a WebSocket, or hold the lines of an HTTP
 * stream. `fallbackStrategy` tries its strategies in their order, and it keeps the first one that gives a message. So a
 * reader does not know its transport, and it applies the same messages by the same rule.
 */

import { realClock, type Clock } from "@procedures/client";
import { liveFellBack } from "../../telemetry.js";
import { liveAbort } from "./format.js";
import type { LiveStrategy } from "./reader.js";
import { untilAbort } from "./session.js";

/** The options of a fallback strategy. */
export interface LiveFallbackOptions {
  /**
   * The longest wait for the first message of a strategy that gave no message before, in ms. After it, the next strategy
   * starts. Give a time shorter than `idleMs` of the reader, and longer than `waitMs` of a long poll. The default is 5000.
   */
  readonly firstMs?: number | undefined;
  /**
   * The time after a change of the strategy when the first strategy gets its turn again, in ms. A session of a later
   * strategy ends then, and the reader opens a new one. So a reader does not stay on a poll for ever after a short fault.
   * The default is 300000.
   */
  readonly againMs?: number | undefined;
  /** The clock of the waits. */
  readonly clock?: Clock | undefined;
}

/** The error of a strategy that gave no message in the time of `firstMs`, or that ended with no message. */
class NoMessageError extends Error {
  override readonly name = "LiveNoMessageError";
}

/**
 * This function gives a strategy that selects one of `strategies`, for example a WebSocket, then an HTTP stream, then a
 * poll. The rules:
 *
 * - A strategy that throws, ends or stays silent before its first message gives its place to the next one, from the same position.
 * - The strategy that gave a message stays for the next sessions. An error after the first message goes to the reader, and
 *   the reader opens a new session with the same strategy.
 * - When no strategy gives a message, the last error goes to the reader. The next session starts at the first strategy.
 * - The time `againMs` counts from the last change of the strategy, over all sessions. After it, the first strategy gets its turn again.
 *
 * The name is the name of the strategy of the last session, so the telemetry of the reader names the true transport. Make
 * one fallback strategy for each reader, because it keeps its place.
 */
export function fallbackStrategy(strategies: readonly LiveStrategy[], options: LiveFallbackOptions = {}): LiveStrategy {
  const first = strategies[0];
  if (first === undefined) throw new RangeError("A fallback strategy needs one strategy or more");
  const { firstMs = 5_000, againMs = 300_000, clock = realClock } = options;
  /** The strategies that gave a message. A long poll with no change is silent, so these have no limit of `firstMs`. */
  const proven = new Set<LiveStrategy>();
  let place = 0;
  /** The time when the first strategy gets its turn again. Only a place after the first one uses it. */
  let againAt = 0;
  let { name } = first;

  return {
    get name() {
      return name;
    },
    async *open(...from) {
      const [since, signal, ...rest] = from;
      if (place > 0 && clock.now() >= againAt) place = 0;
      while (true) {
        const strategy = strategies[place]!;
        ({ name } = strategy);
        const session = liveAbort();
        const end = (): void => session.abort();
        signal.addEventListener("abort", end, { once: true });
        if (signal.aborted) end();
        const cancelFirst = proven.has(strategy) ? (): void => undefined : clock.after(firstMs, end);
        let cancelAgain = (): void => undefined;
        let some = false;
        let failure: unknown = new NoMessageError("The strategy gave no message");
        try {
          for await (const message of untilAbort(strategy.open(since, session.signal, ...rest), session.signal)) {
            if (!some) {
              some = true;
              cancelFirst();
              proven.add(strategy);
              // The next session sees that the time passed, and it starts at the first strategy.
              if (place > 0) cancelAgain = clock.after(Math.max(againAt - clock.now(), 0), end);
            }
            yield message;
          }
        } catch (error) {
          if (some) throw error;
          failure = error;
        } finally {
          cancelFirst();
          cancelAgain();
          signal.removeEventListener("abort", end);
          session.abort();
        }
        if (some) return;
        // The reader ended a session with no message: it closed, or its idle time passed. A new session tries the next one.
        const last = place === strategies.length - 1;
        place = last ? 0 : place + 1;
        againAt = clock.now() + againMs;
        if (signal.aborted) return;
        liveFellBack(strategy.name, last ? undefined : strategies[place]!.name, failure);
        if (last) throw failure;
      }
    },
  };
}
