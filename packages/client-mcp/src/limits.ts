/** The one check of a limit that an option gives: of the sessions, the stream items and the tasks. */

/** True for a limit: an integer of 1 or more, or no limit (`Infinity`). */
export function isLimit(value: number): boolean {
  return value === Number.POSITIVE_INFINITY || (Number.isInteger(value) && value >= 1);
}

/** This function gives the limit of the option `name`. It throws a `RangeError` for a value that is not a limit. */
export function limitOf(name: string, value: number): number {
  if (!isLimit(value)) throw new RangeError(`${name} must be an integer of 1 or more, or Infinity, not ${String(value)}`);
  return value;
}
