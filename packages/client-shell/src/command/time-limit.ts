/**
 * The time limit of a command: its meaning, its check and its timer.
 *
 * Each command form reads a time limit in the same way. `undefined`, 0 and `Infinity` mean no limit. A negative number and
 * `NaN` are an error. The timer of Node holds at most `MAX_DELAY_MS`, and it changes a longer delay to 1 ms. Thus a longer
 * limit waits in steps.
 */

/** The longest delay of one timer of Node, in milliseconds: about 24.8 days. */
export const MAX_DELAY_MS: number = 2 ** 31 - 1;

/** This function gives the error text of a time that is not a time limit, or `undefined`. `name` is the option of the caller. */
export function timeLimitFault(name: string, ms: number | undefined): string | undefined {
  return ms === undefined || ms >= 0 ? undefined : `The option ${name} is ${ms}. Use a count of milliseconds of 0 or more.`;
}

/** This function calls `passed` after `ms` milliseconds. It starts no timer when there is no limit. The result stops the wait. */
export function startTimeLimit(ms: number | undefined, passed: () => void): () => void {
  if (ms === undefined || ms === 0 || ms === Infinity) return () => undefined;
  let left = ms;
  let timer: NodeJS.Timeout;
  const step = (): void => {
    const wait = Math.min(left, MAX_DELAY_MS);
    left -= wait;
    timer = setTimeout(left > 0 ? step : passed, wait);
  };
  step();
  return () => clearTimeout(timer);
}
