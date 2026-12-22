/**
 * The size rules of a manifest and of the changes of one call (`changes.ts` and `module.ts`).
 *
 * This module is not an entry of the package. A rename reads each reference of a manifest. Thus the time of an apply grows with
 * the count of the changes times the size of the manifest. The rules put a limit on the two.
 */

import { pointerText } from "@mark1russell7/optional/schema";

/** The most items of each list of a manifest, also of a list in an item, for example `reads`. The power lines have the same limit. */
export const APP_LIST_LIMIT = 1000;

/** The most values of a manifest. Each object, each list and each value in them is one value. */
export const APP_VALUE_LIMIT = 20_000;

/** The most changes that one call of `applyAppChanges` or `apps.applyChanges` accepts. */
export const APP_CHANGE_LIMIT = 1000;

/** A part that is too large: its JSON Pointer and the words of the problem. */
export interface SizeProblem {
  readonly pointer: string;
  readonly message: string;
}

/** A value of the walk, with the link to the value that holds it. A link, not a full path, keeps the memory small for a deep value. */
interface Place {
  readonly value: unknown;
  readonly key: string | number;
  readonly parent: Place | undefined;
}

function pointerOf(place: Place): string {
  const path: (string | number)[] = [];
  for (let at = place; at.parent !== undefined; at = at.parent) path.push(at.key);
  return pointerText(path.reverse());
}

/**
 * This function gives the first part of the data that is too large, or undefined. The root comes first, then each level below it.
 *
 * - No list and no object has more than `APP_LIST_LIMIT` items.
 * - The data has no more than `APP_VALUE_LIMIT` values. The walk stops there, so its time has a limit for each input.
 */
export function sizeProblem(data: unknown): SizeProblem | undefined {
  const places: Place[] = [{ value: data, key: "", parent: undefined }];
  // The loop also reads the places that it adds.
  for (const place of places) {
    if (typeof place.value !== "object" || place.value === null) continue;
    const entries: [string | number, unknown][] = Array.isArray(place.value) ? [...place.value.entries()] : Object.entries(place.value);
    if (entries.length > APP_LIST_LIMIT) return { pointer: pointerOf(place), message: `This part has ${entries.length} items. The limit is ${APP_LIST_LIMIT}.` };
    if (places.length + entries.length > APP_VALUE_LIMIT) return { pointer: "", message: `The manifest has more than ${APP_VALUE_LIMIT} values.` };
    for (const [key, value] of entries) places.push({ value, key, parent: place });
  }
  return undefined;
}

/**
 * This function tells if some parts together have more values than a limit. A part that is a text, a number, a boolean or
 * `null` does not count. The count stops above the limit, so it also ends for a value with a cycle.
 */
export function moreValuesThan(limit: number, parts: Iterable<unknown>): boolean {
  let count = 0;
  for (const part of parts) {
    if (typeof part !== "object" || part === null) continue;
    const values: unknown[] = [part];
    for (const value of values) {
      count += 1;
      if (count > limit) return true;
      if (typeof value === "object" && value !== null) for (const child of Object.values(value)) values.push(child);
    }
  }
  return false;
}
