/**
 * The shape of a duration: its type, the functions that make one and its check. This module converts
 * nothing, so a browser worker that only makes and checks durations does not load the unit
 * conversions of `@mark1russell7/quantity`. The conversions are in `duration.ts`.
 *
 * `@mark1russell7/quantity` has no `Duration` type yet. The alias narrows its `Quantity` to the
 * time units, so the type also refuses `{ value: 5, unit: "kg" }`.
 */

import type { Quantity } from "@mark1russell7/quantity";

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

/** This function throws a `TypeError` for a value that is not a duration. It converts nothing. */
export function requireDuration(value: unknown, option: string): void {
  if (isDuration(value)) return;
  throw new TypeError(
    `${option} must be a duration such as ms(500) or seconds(2), got ${JSON.stringify(value)}. Plain numbers are not durations (roadmap R11).`,
  );
}
