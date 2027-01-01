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

import { shortestGaps, type Gap } from "./edit-script.js";
import { equality, type CountedEquality } from "./equality.js";
import type { PatchOperation } from "./patch.js";
import { assertJson, cloneJson, formatPointer, hasOwn, PROTOTYPE_KEYS, type JsonInput } from "./value.js";

/** The most steps of the searches for shared items in one diff. A step is one pair of values, one key of an object or one number of the trace. */
const MAX_SEARCH_STEPS = 2_000_000;

/** The parts that one diff shares between its levels. */
interface Diff {
  readonly out: PatchOperation[];
  readonly same: CountedEquality;
  /** The steps of the searches up to now. */
  searched: number;
}

type Tokens = readonly (string | number)[];
type Items = readonly JsonInput[];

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

/** The gaps of the middle part, in order. It is one gap when no search is necessary, and when the searches of the call are at their limit. */
function gapsOf(diff: Diff, a: Items, b: Items, middle: Gap): readonly Gap[] {
  const { removed, added } = middle;
  // One item on each side differs, or one side has no item: no shared item is possible
  if (removed === 0 || added === 0 || (removed === 1 && added === 1)) return removed + added === 0 ? [] : [middle];
  const { equal, work } = diff.same;
  let before = work();
  const gaps = shortestGaps(
    removed,
    added,
    (x, y) => equal(a[middle.a + x], b[middle.b + y]),
    (steps) => {
      const now = work();
      diff.searched += steps + now - before;
      before = now;
      return diff.searched <= MAX_SEARCH_STEPS;
    },
  );
  return gaps?.map((gap) => ({ ...gap, a: middle.a + gap.a, b: middle.b + gap.b })) ?? [middle];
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
