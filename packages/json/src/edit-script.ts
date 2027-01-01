/**
 * The shortest edit script of two lists (E. Myers, "An O(ND) difference algorithm and its variations",
 * 1986), with a limit of work. It knows no JSON: the caller gives the lengths of the lists and the
 * equality of two items.
 */

/** A run of items that the two lists do not share: its first index and its length in each list. */
export interface Gap {
  readonly a: number;
  readonly b: number;
  readonly removed: number;
  readonly added: number;
}

/**
 * This function gives the gaps between the items that two lists share in the same order. The number of
 * removed and added items is the smallest that is possible.
 *
 * `spend` gets the steps of each part of the search and gives false to stop it. Then the result is
 * undefined. A step is one number of the trace, and the caller adds the cost of its comparisons.
 */
export function shortestGaps(
  lengthA: number,
  lengthB: number,
  equal: (indexA: number, indexB: number) => boolean,
  spend: (steps: number) => boolean,
): Gap[] | undefined {
  /** For each number of edits, the furthest index in the list a on each diagonal (index in a minus index in b). */
  const trace: Int32Array[] = [];
  for (let edits = 0; ; edits++) {
    const before = trace[edits - 1];
    if (!spend(2 * edits + 1)) return undefined;
    const furthest = new Int32Array(2 * edits + 1);
    trace.push(furthest);
    for (let diagonal = -edits; diagonal <= edits; diagonal += 2) {
      let x = before === undefined ? 0 : stepFrom(before, edits, diagonal).x;
      let y = x - diagonal;
      while (x < lengthA && y < lengthB && equal(x, y)) {
        x++;
        y++;
      }
      if (!spend(0)) return undefined;
      furthest[diagonal + edits] = x;
      if (x >= lengthA && y >= lengthB) return gapsOfTrace(trace, lengthA, lengthB);
    }
  }
}

/** The best step to a diagonal: the index in a after the step, and the diagonal that it comes from. `before` has one edit less. */
function stepFrom(before: Int32Array, edits: number, diagonal: number): { readonly x: number; readonly from: number } {
  // The index of a diagonal in `before` is the diagonal plus the number of its edits
  const down = diagonal < edits ? before[diagonal + edits]! : -1;
  const right = diagonal > -edits ? before[diagonal + edits - 2]! : -1;
  return down > right ? { x: down, from: diagonal + 1 } : { x: right + 1, from: diagonal - 1 };
}

/** The gaps of a complete trace: it goes back from the end, and joins the edits with no shared item between them. */
function gapsOfTrace(trace: readonly Int32Array[], lengthA: number, lengthB: number): Gap[] {
  const gaps: Gap[] = [];
  let x = lengthA;
  let y = lengthB;
  let gap: Gap = { a: x, b: y, removed: 0, added: 0 };
  const close = (): void => {
    if (gap.removed + gap.added > 0) gaps.push(gap);
  };
  for (let edits = trace.length - 1; edits > 0; edits--) {
    const diagonal = x - y;
    const step = stepFrom(trace[edits - 1]!, edits, diagonal);
    // The shared items after the step end the gap that comes after them
    if (x > step.x) {
      close();
      gap = { a: step.x, b: step.x - diagonal, removed: 0, added: 0 };
    }
    const right = step.from < diagonal;
    x = right ? step.x - 1 : step.x;
    y = x - step.from;
    gap = { a: x, b: y, removed: gap.removed + (right ? 1 : 0), added: gap.added + (right ? 0 : 1) };
  }
  close();
  return gaps.reverse();
}
