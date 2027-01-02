/**
 * The limits of the procedures that make many items from a small input. The functions of the home have no limit, and a
 * caller of a procedure can be on a wire. A call above the limit stops before the work, so it allocates nothing.
 */

import { keysBetween, missingRanges, planChunks, range, rangeTo } from "@mark1russell7/collections";
import { InvocationError } from "@procedures/client/browser";

/** The most items that one call of `range`, `rangeTo`, `keysBetween` or `planChunks` makes. It is the limit of the lazy functions too. */
export const MAX_MADE_ITEMS = 100_000;

/** This function throws for a call that makes more items than the limit. A count that is not a number goes to the home, which refuses it. */
function limit(name: string, count: number): void {
  if (count > MAX_MADE_ITEMS) throw new InvocationError("VALIDATION_ERROR", `The call makes ${count} items, and the limit is ${MAX_MADE_ITEMS}. Make a smaller input`, ["collections", name]);
}

/** The functions of the home with the limit, by the names of the home. */
export const LIMITED_FUNCTIONS: {
  readonly range: typeof range;
  readonly rangeTo: typeof rangeTo;
  readonly keysBetween: typeof keysBetween;
  readonly planChunks: typeof planChunks;
} = {
  range: (start, end, step = 1) => {
    if (step !== 0) limit("range", Math.ceil((end - start) / step));
    return range(start, end, step);
  },
  rangeTo: (end) => {
    limit("rangeTo", Math.ceil(end));
    return rangeTo(end);
  },
  keysBetween: (prev, next, count) => {
    limit("keysBetween", count);
    return keysBetween(prev, next, count);
  },
  planChunks: (span, chunkSize, received = []) => {
    // Only the missing parts of the span make chunks, and each part has one chunk for each cell of the grid that it touches
    if (chunkSize >= 1) {
      limit(
        "planChunks",
        missingRanges(span, received).reduce((count, { start, end }) => count + Math.ceil(end / chunkSize) - Math.floor(start / chunkSize), 0),
      );
    }
    return planChunks(span, chunkSize, received);
  },
};
