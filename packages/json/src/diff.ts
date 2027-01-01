/**
 * The diff of two JSON values: a JSON Patch (RFC 6902) that changes the first value into the
 * second value. `applyPatch(a, diffJson(a, b))` gives a value equal to `b`.
 *
 * - Two objects: a `remove` for each key that only the first has, a diff of each shared key, and
 *   an `add` for each key that only the second has.
 * - Two arrays: the longest list of items that the two share in the same order stays (the shortest
 *   edit script of Myers). The items between two of these get a diff for each shared position, then
 *   a `remove` or an `add` for each other item.
 * - Other values: one `replace`.
 *
 * The search for the shared items of arrays has a limit of work for each call. After the limit, only
 * the items of the shared start and end of an array stay. The patch is correct in each case.
 *
 * The patch never names `__proto__`, `constructor` or `prototype`, because `applyPatch` refuses
 * them. When a difference is under such a key, the patch replaces the object that holds the key.
 */

import { equality, type CountedEquality } from "./equality.js";
import type { PatchOperation } from "./patch.js";
import { assertJson, cloneJson, formatPointer, hasOwn, PROTOTYPE_KEYS, type JsonInput } from "./value.js";

/** The most steps of the searches for shared items in one diff. A step is one pair of values, or one number of the trace. */
const MAX_SEARCH_STEPS = 250_000;

/** The parts that one diff shares between its levels. */
interface Diff {
  readonly out: PatchOperation[];
  readonly same: CountedEquality;
  /** The steps of the searches up to now. */
  searched: number;
}

type Tokens = readonly (string | number)[];
type Items = readonly JsonInput[];

/** A run of items that the two arrays do not share: its first index and its length in each array. */
interface Gap {
  readonly a: number;
  readonly b: number;
  readonly removed: number;
  readonly added: number;
}

const isObject = (value: JsonInput): value is { readonly [key: string]: JsonInput } => value !== null && typeof value === "object" && !Array.isArray(value);

function diffAt(diff: Diff, a: JsonInput, b: JsonInput, tokens: Tokens): void {
  if (a === b) return;
  if (Array.isArray(a) && Array.isArray(b)) {
    diffArrays(diff, a as Items, b as Items, tokens);
    return;
  }
  if (isObject(a) && isObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    const named = [...keysA, ...keysB].some((key) => PROTOTYPE_KEYS.has(key) && !(hasOwn(a, key) && hasOwn(b, key) && diff.same.equal(a[key], b[key])));
    if (!named) {
      for (const key of keysA) if (!hasOwn(b, key)) diff.out.push({ op: "remove", path: formatPointer([...tokens, key]) });
      for (const key of keysA) if (hasOwn(b, key)) diffAt(diff, a[key]!, b[key]!, [...tokens, key]);
      for (const key of keysB) if (!hasOwn(a, key)) diff.out.push({ op: "add", path: formatPointer([...tokens, key]), value: cloneJson(b[key]!) });
      return;
    }
  }
  diff.out.push({ op: "replace", path: formatPointer(tokens), value: cloneJson(b) });
}

function diffArrays(diff: Diff, a: Items, b: Items, tokens: Tokens): void {
  const { equal } = diff.same;
  let start = 0;
  while (start < a.length && start < b.length && equal(a[start], b[start])) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && equal(a[a.length - 1 - end], b[b.length - 1 - end])) end++;
  const middle: Gap = { a: start, b: start, removed: a.length - start - end, added: b.length - start - end };
  // The gaps come from the start to the end. The items before a gap are those of b already, so its index in b is its index now
  for (const gap of gapsOf(diff, a, b, middle)) {
    const shared = Math.min(gap.removed, gap.added);
    for (let i = 0; i < shared; i++) diffAt(diff, a[gap.a + i]!, b[gap.b + i]!, [...tokens, gap.b + i]);
    // The items after the shared positions: remove from the last one, so each index stays valid
    for (let i = gap.removed - 1; i >= shared; i--) diff.out.push({ op: "remove", path: formatPointer([...tokens, gap.b + i]) });
    for (let i = shared; i < gap.added; i++) diff.out.push({ op: "add", path: formatPointer([...tokens, gap.b + i]), value: cloneJson(b[gap.b + i]!) });
  }
}

/**
 * The gaps of the shortest edit script of the middle part, in order (E. Myers, "An O(ND) difference
 * algorithm and its variations", 1986). The result is the whole middle part when no search is necessary,
 * and when the searches of the call are at their limit.
 */
function gapsOf(diff: Diff, a: Items, b: Items, middle: Gap): readonly Gap[] {
  const { removed, added } = middle;
  // One item on each side differs, or one side has no item: no shared item is possible
  if (removed === 0 || added === 0 || (removed === 1 && added === 1)) return removed + added === 0 ? [] : [middle];
  /** For each number of edits, the furthest index in the part of a on each diagonal (index in a minus index in b). */
  const trace: Int32Array[] = [];
  for (let edits = 0; ; edits++) {
    const before = trace[edits - 1];
    const furthest = new Int32Array(2 * edits + 1);
    diff.searched += furthest.length;
    for (let diagonal = -edits; diagonal <= edits; diagonal += 2) {
      let x = before === undefined ? 0 : stepFrom(before, edits, diagonal).x;
      let y = x - diagonal;
      const compared = diff.same.compared();
      while (x < removed && y < added && diff.same.equal(a[middle.a + x], b[middle.b + y])) {
        x++;
        y++;
      }
      diff.searched += diff.same.compared() - compared;
      if (diff.searched > MAX_SEARCH_STEPS) return [middle];
      furthest[diagonal + edits] = x;
      if (x >= removed && y >= added) return gapsOfTrace([...trace, furthest], middle);
    }
    trace.push(furthest);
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
function gapsOfTrace(trace: readonly Int32Array[], middle: Gap): Gap[] {
  const gaps: Gap[] = [];
  let x = middle.removed;
  let y = middle.added;
  let gap = { x, y, removed: 0, added: 0 };
  const close = (): void => {
    if (gap.removed + gap.added > 0) gaps.push({ a: middle.a + gap.x, b: middle.b + gap.y, removed: gap.removed, added: gap.added });
  };
  for (let edits = trace.length - 1; edits > 0; edits--) {
    const diagonal = x - y;
    const step = stepFrom(trace[edits - 1]!, edits, diagonal);
    // The shared items after the step end the gap that comes after them
    if (x > step.x) {
      close();
      gap = { x: step.x, y: step.x - diagonal, removed: 0, added: 0 };
    }
    const right = step.from < diagonal;
    x = right ? step.x - 1 : step.x;
    y = x - step.from;
    gap = { x, y, removed: gap.removed + (right ? 1 : 0), added: gap.added + (right ? 0 : 1) };
  }
  close();
  return gaps.reverse();
}

/**
 * This function gives a JSON Patch that changes `a` into `b`. Equal values give an empty patch. An
 * input that is not a JSON value throws `NOT_JSON`.
 */
export function diffJson(a: JsonInput, b: JsonInput): PatchOperation[] {
  assertJson(a, "json.diff: from");
  assertJson(b, "json.diff: to");
  const diff: Diff = { out: [], same: equality(), searched: 0 };
  diffAt(diff, a, b, []);
  return diff.out;
}
