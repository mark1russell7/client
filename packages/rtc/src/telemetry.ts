/**
 * The telemetry of a call in the browser, with the API of OpenTelemetry. The page registers the providers, for example with
 * `@mark1russell7/otel-ts`. With no provider, the API does nothing.
 *
 * - Each second offer of a connection that stays `new` is one point of a counter and one log record of severity WARN.
 * - Each failure of a call is one log record of severity ERROR with the type of the error. It has no error text and no name of a person.
 */

import { logs, metrics, SeverityNumber } from "@opentelemetry/api";
import { errorTypeOf } from "@procedures/client/observed";

/** The name of the meter and the logger. */
export const RTC_SCOPE = "@procedures/rtc";

/** The name of the counter of the second offers. */
export const SECOND_OFFERS = "procedures.rtc.second_offers";

/** The attribute for the side that makes the offer: `polite` or `impolite`. */
export const RTC_SIDE = "rtc.side";

/** The event name of a second offer. */
export const SECOND_OFFER_EVENT = "rtc.connection.second_offer";

/** The event names of the failures of a call. */
export type FailureEvent = "rtc.signal.failed" | "rtc.connection.failed" | "rtc.relay.lost";

const FAILURE_WORDS: Readonly<Record<FailureEvent, string>> = {
  "rtc.signal.failed": "A signal of a call did not reach the relay.",
  "rtc.connection.failed": "A step of a connection of a call failed.",
  "rtc.relay.lost": "A call lost its relay and joins again.",
};

/** This function records one more offer of a connection that stays `new`. */
export function recordSecondOffer(polite: boolean): void {
  const attributes = { [RTC_SIDE]: polite ? "polite" : "impolite" };
  metrics.getMeter(RTC_SCOPE).createCounter(SECOND_OFFERS, { unit: "{offer}", description: "The second offers of connections that stayed new." }).add(1, attributes);
  logs.getLogger(RTC_SCOPE).emit({
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    eventName: SECOND_OFFER_EVENT,
    body: "A connection of a call stayed new, so this side made one more offer.",
    attributes,
  });
}

/** This function records a failure of a call. */
export function recordFailure(eventName: FailureEvent, cause: unknown): void {
  logs.getLogger(RTC_SCOPE).emit({
    severityNumber: SeverityNumber.ERROR,
    severityText: "ERROR",
    eventName,
    body: FAILURE_WORDS[eventName],
    attributes: { "error.type": errorTypeOf(cause) },
  });
}
