/**
 * Cron expressions (roadmap R46): the parse and the next times.
 *
 * The parser and the times come from `@mark1russell7/algebra/cron`, the one home of cron. This file adds
 * the names `utc` and `local` of a time zone and the step `a/n`. It also has the errors and the text of a time.
 *
 * - 5 fields: minute (0-59), hour (0-23), day of the month (1-31), month (1-12), day of the week
 *   (0-7, with 0 and 7 for Sunday).
 * - Each field: `*`, a number, a range `a-b`, a step `*` + `/n`, `a-b/n` or `a/n` (from `a` to the
 *   end), and lists of these with commas.
 * - The names of the months (`jan` to `dec`) and of the days (`sun` to `sat`), in each case.
 * - The names `@yearly` (`@annually`), `@monthly`, `@weekly`, `@daily` (`@midnight`) and `@hourly`.
 * - The days, as in Vixie cron: when no day field starts with `*`, a day matches when one of the two matches. Else a day
 *   matches when the two match.
 *
 * The time zone is `utc`, `local` (the time zone of the host) or an IANA name, for example
 * `Europe/Berlin`. The changes of daylight saving time follow Vixie cron, by the rules of `nextFire`.
 */

import { localTime } from "@mark1russell7/algebra/clock";
import { nextFire, parseCron as readCron, type Cron } from "@mark1russell7/algebra/cron";
import { ScheduleError } from "./errors.js";
import type { ScheduleTimeZone } from "./types.js";

/** A parsed cron expression: the schedule of `@mark1russell7/algebra/cron` with its text. */
export interface CronExpression extends Cron {
  readonly source: string;
}

/** The names of the expressions that are one name. */
export const CRON_NAMES: Readonly<Record<string, string>> = Object.freeze({
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
});

/** The last value of each field, in the order of the fields. */
const LAST = [59, 23, 31, 12, 7];

/** This function writes the step `a/n` as `a-last/n`, the form that the parser takes. */
const withRanges = (source: string): string => {
  if (source.startsWith("@")) return source;
  return source
    .split(/\s+/)
    .map((field, index) =>
      field
        .split(",")
        .map((item) => (index < LAST.length ? item.replace(/^(\w+)\/(\d+)$/, (_step, first: string, size: string) => `${first}-${LAST[index]}/${size}`) : item))
        .join(","),
    )
    .join(" ");
};

/** This function parses a cron expression. It throws a `BAD_CRON` error that tells the problem. */
export function parseCron(text: string): CronExpression {
  const source = text.trim();
  const read = readCron(withRanges(source));
  if (!read.ok) throw new ScheduleError("BAD_CRON", `The cron expression ${JSON.stringify(source)} is not correct: ${read.why}`);
  return { source, ...read.cron };
}

/** The form of an IANA name: `Europe/Berlin`, `UTC`, `Etc/GMT+5`. An offset, for example `+05:30`, is not one. */
const IANA_NAME = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/;

/** The names that `checkTimeZone` accepted, with its result: a file store examines each schedule at each read. */
const checked = new Map<string, string>();

/**
 * This function checks a time zone and gives its name: `utc`, `local`, or an IANA name that `Intl`
 * knows. A name that differs from the name of `Intl` only by the case gets the case of `Intl`. The
 * function throws a `BAD_TIME_ZONE` error for another name.
 */
export function checkTimeZone(timeZone: string): ScheduleTimeZone {
  if (timeZone === "utc" || timeZone === "local") return timeZone;
  const known = checked.get(timeZone);
  if (known !== undefined) return known;
  let resolved: string | undefined;
  if (timeZone.length <= 100 && IANA_NAME.test(timeZone)) {
    try {
      resolved = new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone;
    } catch {
      resolved = undefined;
    }
  }
  if (resolved === undefined) {
    throw new ScheduleError("BAD_TIME_ZONE", `The time zone ${JSON.stringify(timeZone)} is not utc, local or an IANA name that Intl knows, for example Europe/Berlin`);
  }
  const name = resolved.toLowerCase() === timeZone.toLowerCase() ? resolved : timeZone;
  // The cache stays small: a process uses few zones
  if (checked.size >= 1000) checked.clear();
  checked.set(timeZone, name);
  return name;
}

/** This function gives the IANA name of the time zone of the process, from `Intl`. */
export function hostTimeZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** The IANA name of a time zone, or undefined for UTC. An unknown name gives a `BAD_TIME_ZONE` error. */
const ianaName = (timeZone: ScheduleTimeZone): string | undefined => {
  if (timeZone === "utc") return undefined;
  return timeZone === "local" ? hostTimeZone() : checkTimeZone(timeZone);
};

const MINUTE = 60_000;

/**
 * This function gives the first time of the expression after `after` (milliseconds since 1970),
 * or undefined when the expression has no time. The time zone is `utc`, `local` or an IANA name.
 * An unknown name gives a `BAD_TIME_ZONE` error.
 */
export function nextTime(cron: CronExpression, after: number, timeZone: ScheduleTimeZone = "local"): number | undefined {
  return nextFire(cron, after, { zone: ianaName(timeZone) });
}

/** This function gives the next `count` times of the expression after `after`. */
export function nextTimes(cron: CronExpression, after: number, count: number, timeZone: ScheduleTimeZone = "local"): number[] {
  const times: number[] = [];
  let from = after;
  while (times.length < count) {
    const time = nextTime(cron, from, timeZone);
    if (time === undefined) break;
    times.push(time);
    from = time;
  }
  return times;
}

const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * The ISO text of a time in a time zone: `2026-10-17T09:00:00Z` in UTC, or with the offset of the
 * zone at that time: `2026-10-17T09:00:00+02:00`. An offset of 0 gives `Z`.
 */
export function formatTime(time: number, timeZone: ScheduleTimeZone = "local"): string {
  const zone = ianaName(timeZone);
  const minutes = zone === undefined ? 0 : Math.round(localTime(time, zone)?.offset ?? 0);
  const offset = minutes === 0 ? "Z" : `${minutes > 0 ? "+" : "-"}${pad(Math.floor(Math.abs(minutes) / 60))}:${pad(Math.abs(minutes) % 60)}`;
  return `${new Date(time + minutes * MINUTE).toISOString().slice(0, 19)}${offset}`;
}

/**
 * This function gives the time zone of a computation. The zone `local` becomes `local` (the zone
 * of the process) or the zone that the host gives for it.
 */
export function zoneFor(timeZone: ScheduleTimeZone, local: string | undefined): ScheduleTimeZone {
  return timeZone === "local" && local !== undefined ? local : timeZone;
}
