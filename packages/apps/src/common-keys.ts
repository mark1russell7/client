/**
 * The common keys of two lists in the same order, for the diff of a list (`changes.ts`).
 *
 * This module is not an entry of the package. The diff finds the items that stay in their place with it.
 */

/**
 * This function gives a longest list of keys that is in the two lists in the same order.
 *
 * - Each key comes one time in each list. `diffApps` checks this rule first.
 * - Thus a common list is an increasing list of the places in `b` of the keys of `a`. The search keeps the smallest end of
 *   an increasing list of each length (patience sort), so it uses O(n log n) time and O(n) memory, not a table of n by m.
 *
 * @param a - The keys of the first list, each one time.
 * @param b - The keys of the second list, each one time.
 * @returns The keys of a longest common list.
 */
export function commonKeys(a: readonly string[], b: readonly string[]): Set<string> {
  const placeInB = new Map(b.map((key, index) => [key, index] as const));
  const keys: string[] = [];
  const places: number[] = [];
  for (const key of a) {
    const place = placeInB.get(key);
    if (place === undefined) continue;
    keys.push(key);
    places.push(place);
  }
  // `ends[k]` is the index in `places` of the smallest end of an increasing list of length k + 1.
  const ends: number[] = [];
  const previous = new Array<number>(places.length);
  for (const [index, place] of places.entries()) {
    let low = 0;
    let high = ends.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (places[ends[middle]!]! < place) low = middle + 1;
      else high = middle;
    }
    previous[index] = low > 0 ? ends[low - 1]! : -1;
    ends[low] = index;
  }
  const kept = new Set<string>();
  for (let index = ends.length > 0 ? ends[ends.length - 1]! : -1; index >= 0; index = previous[index]!) kept.add(keys[index]!);
  return kept;
}
