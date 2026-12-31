/**
 * Typed durations (roadmap R11).
 *
 * Each public option of this package that is a time takes a `Duration`: a quantity of
 * `@mark1russell7/quantity` with a time unit. A plain number is a type error, so `timeout: 5`
 * cannot mean five milliseconds in one place and five seconds in another. The wire keeps
 * milliseconds (`procedure-timeout`), and the internals convert each duration one time, when an
 * option is read. The type and its makers are in `duration-shape.ts`, which has no unit conversion.
 */

import type { Quantity } from "@mark1russell7/quantity";
// The entry for times has a small table of units. The table of the root entry has each unit of the library, and a
// browser that loads this package for its durations would load all of them.
import { convertExact, rationals } from "@mark1russell7/quantity/time";
import { requireDuration, type Duration } from "./duration-shape.js";

export { hours, isDuration, minutes, ms, requireDuration, seconds } from "./duration-shape.js";
export type { Duration, TimeUnit } from "./duration-shape.js";

/** This function gives an amount of time in milliseconds, as one number. An amount that is not a time is an error. */
export function millisecondsIn(amount: Quantity): number {
  return rationals.toNumber(convertExact(rationals.fromNumber(amount.value), amount.unit, "ms"));
}

/**
 * The number of milliseconds of a duration. A value that is not a duration (a plain number, or
 * a quantity of another kind) throws a `TypeError` that names the option.
 */
export function toMs(duration: Duration, option = "duration"): number {
  requireDuration(duration, option);
  return millisecondsIn(duration);
}

/** The milliseconds of an optional duration, or undefined. */
export function optionalMs(duration: Duration | undefined, option?: string): number | undefined {
  return duration === undefined ? undefined : toMs(duration, option);
}
