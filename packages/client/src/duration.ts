/**
 * Typed durations (roadmap R11).
 *
 * Each public option of this package that is a time takes a `Duration`: a quantity of
 * `@mark1russell7/quantity` with a time unit. A plain number is a type error, so `timeout: 5`
 * cannot mean five milliseconds in one place and five seconds in another. The wire keeps
 * milliseconds (`procedure-timeout`), and the internals convert each duration one time, when an
 * option is read.
 *
 * `@mark1russell7/quantity` has no `Duration` type yet. This alias narrows its `Quantity` to the
 * time units, so the type also refuses `{ value: 5, unit: "kg" }`.
 */

import type { Quantity } from "@mark1russell7/quantity";
// The entry for times has a small table of units. The table of the root entry has each unit of the library, and a
// browser that loads this package for its durations would load all of them.
import { convertExact, rationals } from "@mark1russell7/quantity/time";

/** The canonical time units of `@mark1russell7/quantity` that a duration of this package uses. */
export type TimeUnit = "ns" | "us" | "ms" | "s" | "min" | "h" | "d";

/** A time: a quantity with a time unit. */
export type Duration = Quantity & { readonly unit: TimeUnit };

const TIME_UNITS: ReadonlySet<string> = new Set<TimeUnit>(["ns", "us", "ms", "s", "min", "h", "d"]);

/** This function makes a duration, and checks that its value is a finite number. */
function durationOf(value: number, unit: TimeUnit): Duration {
  if (!Number.isFinite(value)) throw new RangeError(`not a finite amount: ${String(value)} ${unit}`);
  return { value, unit } as Duration;
}

/** This function gives an amount of time in milliseconds, as one number. An amount that is not a time is an error. */
export function millisecondsIn(amount: Quantity): number {
  return rationals.toNumber(convertExact(rationals.fromNumber(amount.value), amount.unit, "ms"));
}

/** This function makes a duration of milliseconds. */
export const ms = (value: number): Duration => durationOf(value, "ms");
/** This function makes a duration of seconds. */
export const seconds = (value: number): Duration => durationOf(value, "s");
/** This function makes a duration of minutes. */
export const minutes = (value: number): Duration => durationOf(value, "min");
/** This function makes a duration of hours. */
export const hours = (value: number): Duration => durationOf(value, "h");

/** True when a value is a duration: a finite number with a time unit. */
export function isDuration(value: unknown): value is Duration {
  if (value === null || typeof value !== "object") return false;
  const { value: amount, unit } = value as { value?: unknown; unit?: unknown };
  return typeof amount === "number" && Number.isFinite(amount) && typeof unit === "string" && TIME_UNITS.has(unit);
}

/**
 * The number of milliseconds of a duration. A value that is not a duration (a plain number, or
 * a quantity of another kind) throws a `TypeError` that names the option.
 */
export function toMs(duration: Duration, option = "duration"): number {
  requireDuration(duration, option);
  return millisecondsIn(duration);
}

/** This function throws a `TypeError` for a value that is not a duration. It converts nothing. */
export function requireDuration(value: unknown, option: string): void {
  if (isDuration(value)) return;
  throw new TypeError(
    `${option} must be a duration such as ms(500) or seconds(2), got ${JSON.stringify(value)}. Plain numbers are not durations (roadmap R11).`,
  );
}

/** The milliseconds of an optional duration, or undefined. */
export function optionalMs(duration: Duration | undefined, option?: string): number | undefined {
  return duration === undefined ? undefined : toMs(duration, option);
}
