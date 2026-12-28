/** The time that is left before an end. */

/** The shortest time limit in seconds. A record whose end is in the past gets it, so the store removes the record at once. */
export const SHORTEST_SECONDS = 0.001;

/**
 * This function gives the seconds from a clock to an end, for the time limit of a write that keeps the end of a record. It
 * gives `SHORTEST_SECONDS` for an end that is in the past, because a time limit is more than 0. The two times are in milliseconds.
 */
export const secondsLeft = (end: number, now: number): number => Math.max(SHORTEST_SECONDS, (end - now) / 1000);
