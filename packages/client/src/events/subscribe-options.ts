/**
 * The part of a remote subscription that runs at the call of `subscribe()`: the topics, the checks of
 * the options, the id and the error class (`documentation/EVENTS.md`).
 *
 * The subscriber (`remote.ts`) uses these functions, and so does the load of the subscriber on its
 * first use (`remote-on-demand.ts`). Thus a page that never subscribes loads only this file. The file
 * converts no duration, because the conversion loads the table of the time units.
 */

import type { Method } from "../client/types.js";
import { requireDuration } from "../duration-shape.js";
import type { RemoteEventsOptions } from "./remote.js";

/** The path of the procedure of a subscription. */
export const EVENTS_SUBSCRIBE_PATH: readonly ["events", "subscribe"] = Object.freeze(["events", "subscribe"] as const);

/** The method of the procedure of a subscription. */
export const SUBSCRIBE_METHOD: Method = Object.freeze({ service: "events", operation: "subscribe" });

/** The error that ends a subscription. */
export class SubscriptionError extends Error {
  /** The code: a code of the protocol, for example `TOPIC_NOT_FOUND`. */
  readonly code: string;
  /** True when a resubscribe can repair the failure. */
  readonly retryable: boolean;
  /** The reason of a `FORBIDDEN` error, for example `topic-not-allowed`. */
  readonly reason?: string | undefined;

  override readonly name = "SubscriptionError";

  constructor(
    code: string,
    message: string,
    retryable: boolean,
    reason?: string | undefined,
  ) {
    super(message);
    this.code = code;
    this.retryable = retryable;
    this.reason = reason;
  }
}

let subscriptions = 0;

/** This function gives the id of a new subscription. */
export function nextSubscriptionId(): string {
  return `events-${++subscriptions}`;
}

/** This function gives the topics of a subscription as a list. */
export function topicList(topics: string | readonly string[]): readonly string[] {
  return typeof topics === "string" ? [topics] : [...topics];
}

/** This function throws a `TypeError` for a bad resubscribe rule, at the call of `subscribe()`. */
export function checkSubscribeOptions({ maxAttempts, backoff }: Pick<RemoteEventsOptions, "maxAttempts" | "backoff">): void {
  if (maxAttempts !== undefined && maxAttempts !== null && !(typeof maxAttempts === "number" && maxAttempts >= 0)) {
    throw new TypeError(`maxAttempts must be a number from 0 (Infinity for no limit), got ${JSON.stringify(maxAttempts)}`);
  }
  if (backoff === undefined) return;
  if (backoff === null || typeof backoff !== "object") {
    const given = typeof backoff === "function" ? "a function" : JSON.stringify(backoff);
    throw new TypeError(
      `backoff must be an object of durations such as { initialDelay: ms(250), maxDelay: seconds(30) }, got ${given}. The backoff is no longer a function of milliseconds (EVENTS.md).`,
    );
  }
  if (backoff.initialDelay !== undefined) requireDuration(backoff.initialDelay, "backoff.initialDelay");
  if (backoff.maxDelay !== undefined) requireDuration(backoff.maxDelay, "backoff.maxDelay");
}
