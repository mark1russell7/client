/**
 * json.mergeThreeWay - Join two changes of one JSON value and give each conflict as data
 */

import { mergeThreeWay } from "../../three-way.js";
import type { JsonInput, JsonValue } from "../../value.js";
import type { JsonMergeThreeWayInput, JsonMergeThreeWayOutput } from "../../types.js";

/** The fields that have a value. JSON has no `undefined`, so a side with no value is an absent field. */
function present<K extends string>(fields: Readonly<Record<K, JsonValue | undefined>>): { [key in K]?: JsonValue } {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as { [key in K]?: JsonValue };
}

/**
 * This function joins the changes of `ours` and `theirs` over `base`. An absent field is no value. A conflict is not an
 * error: the output lists it.
 */
export async function jsonMergeThreeWay(input: JsonMergeThreeWayInput): Promise<JsonMergeThreeWayOutput> {
  // mergeThreeWay examines the three values
  const { merged, conflicts } = mergeThreeWay(input.base as JsonInput | undefined, input.ours as JsonInput | undefined, input.theirs as JsonInput | undefined);
  return { ...present({ merged }), conflicts: conflicts.map(({ path, base, ours, theirs }) => ({ path, ...present({ base, ours, theirs }) })) };
}
