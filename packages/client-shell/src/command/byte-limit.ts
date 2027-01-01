/**
 * The check of a limit of a size: a count of bytes, of characters or of records. `NaN` is the danger: each comparison with it is false, so
 * a limit of `NaN` is no limit, or it loses the output.
 */

/** This function gives the error text of a number that is not a size limit, or `undefined`. `name` is the option of the caller. `Infinity` is no limit. */
export function byteLimitFault(name: string, limit: number | undefined, least = 0): string | undefined {
  return limit === undefined || limit >= least ? undefined : `The option ${name} is ${limit}. Use a number of ${least} or more.`;
}
