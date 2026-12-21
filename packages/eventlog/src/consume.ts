/**
 * One step of a consumer: the events after its position, one delivery of each at least, and dead letters as data.
 *
 * - The step acks after the handler. Thus a stop before the ack gives the events again, and the handler is idempotent.
 * - After `tries` failures of one event, the step writes a dead letter and goes on. One bad event does not stop it.
 * - A version that the consumer does not accept is a dead letter, or a stop before the event.
 * - A dead letter with `retry` gets one more delivery first.
 * - Each event gets a span with a link to the span of its producer, not as its child.
 *
 * This module has no browser and no Node import.
 */

import { type Link } from "@opentelemetry/api";
import { delay, platformClock, type Clock } from "@mark1russell7/algebra/clock";
import { backoffDelay, doublingBackoff, type Backoff } from "@mark1russell7/service/backoff";
import { errorMessage } from "@mark1russell7/text";
import { encodeCursor } from "./cursor.js";
import { type EventEnvelope } from "./envelope.js";
import { type Log, type PrunedRange, type ReadRequest, type Topic } from "./log.js";
import { observeAsync } from "./telemetry.js";

/** The count of the tries of one event before it goes to the dead letters. */
export const DEFAULT_TRIES: number = 5;

/** The options of a step of a consumer. */
export interface ConsumeOptions {
  readonly log: Log;
  readonly consumer: string;
  readonly topic: Topic;
  readonly readable: ReadRequest["readable"];
  /** This function does one event. It throws to fail. It can get one event more than one time. */
  readonly handle: (event: EventEnvelope) => void | Promise<void>;
  /** Where a consumer with no position starts: `start` (the default) or `head`. A consumer with an outside effect uses `head`. */
  readonly from?: "start" | "head" | undefined;
  readonly tries?: number | undefined;
  readonly backoff?: Backoff | undefined;
  readonly clock?: Clock | undefined;
  /** The versions that the consumer accepts, for each type. An absent value accepts each version. */
  readonly accepts?: Readonly<Record<string, readonly number[]>> | undefined;
  /** What an unknown version does: `dead-letter` (the default) or `stop`. */
  readonly onUnknown?: "dead-letter" | "stop" | undefined;
  /** The highest count of events of the step. */
  readonly limit?: number | undefined;
}

/** The result of a step. */
export interface ConsumeReport {
  readonly handled: number;
  readonly deadLettered: number;
  /** It is true when an unknown version stopped the consumer. */
  readonly stopped: boolean;
  /** It is true when the step read each event up to the head. */
  readonly caughtUp: boolean;
  /** The pruned ranges after the old position: the consumer lost these events. It is absent when there is none. */
  readonly pruned?: readonly PrunedRange[] | undefined;
}

/** This function gives the link to the span of the producer of an event. */
export function producerLinks(event: EventEnvelope): Link[] {
  if (event.traceparent === undefined) return [];
  // The envelope check holds the form of version 00: the version, the trace id, the span id and the flags.
  const [, traceId, spanId, flags] = event.traceparent.split("-") as [string, string, string, string];
  return [{ context: { traceId, spanId, traceFlags: Number.parseInt(flags, 16), isRemote: true } }];
}

/** This function does one step of a consumer. */
export function consumeStep(options: ConsumeOptions): Promise<ConsumeReport> {
  return observeAsync("consume", async () => {
    const { log, consumer, topic, readable, handle, accepts } = options;
    const clock = options.clock ?? platformClock({ unref: true });
    const tries = options.tries ?? DEFAULT_TRIES;
    const backoff = options.backoff ?? doublingBackoff(100, 5000);
    let handled = 0;
    let deadLettered = 0;

    const deliver = (event: EventEnvelope): Promise<void> => observeAsync("consume.event", async () => handle(event), producerLinks(event));

    /** This function keeps the position of the consumer after one event. */
    const ackEvent = (event: EventEnvelope): void => {
      log.ack(consumer, encodeCursor({ log: log.id, position: Number(event.sequence) }));
    };

    for (const letter of log.deadLetters.list({ kind: "consumer", actor: consumer })) {
      if (!letter.retry) continue;
      const event = log.get(letter.id);
      try {
        // A pruned or redacted event has no body to deliver, so its dead letter goes.
        if (event !== undefined) {
          await deliver(event);
          handled += 1;
        }
        log.deadLetters.remove("consumer", consumer, letter.id);
      } catch (error) {
        log.deadLetters.add("consumer", consumer, { id: letter.id, sequence: letter.sequence, error: errorMessage(error) });
      }
    }

    if (log.position(consumer) === undefined && options.from === "head") log.ack(consumer, log.head());
    const page = log.read({ topic, readable, cursor: log.position(consumer)?.cursor, limit: options.limit });
    if (page.tag === "err") throw new Error(`The consumer ${consumer} has a cursor that the log does not know.`);

    for (const event of page.value.events) {
      const dead = (error: string, count: number): void => {
        log.deadLetters.add("consumer", consumer, { id: event.id, sequence: event.sequence, error, tries: count });
        deadLettered += 1;
      };
      if (accepts !== undefined && !(accepts[event.type]?.includes(event.schemaversion) ?? false)) {
        if (options.onUnknown === "stop") return { handled, deadLettered, stopped: true, caughtUp: false };
        dead(`unknown-version: ${event.type} ${String(event.schemaversion)}`, 1);
        ackEvent(event);
        continue;
      }
      for (let attempt = 1; ; attempt += 1) {
        try {
          await deliver(event);
          handled += 1;
          break;
        } catch (error) {
          if (attempt >= tries) {
            dead(errorMessage(error), attempt);
            break;
          }
          await delay(clock, backoffDelay(backoff, attempt));
        }
      }
      ackEvent(event);
    }
    // The read passed the events of other topics up to `next`.
    log.ack(consumer, page.value.next);
    const { next, head, pruned } = page.value;
    return { handled, deadLettered, stopped: false, caughtUp: next === head, ...(pruned === undefined ? {} : { pruned }) };
  });
}
