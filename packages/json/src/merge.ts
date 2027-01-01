/**
 * JSON Merge Patch (RFC 7396): a patch is a JSON value of the same form as the target.
 *
 * - A patch that is an object changes the target member by member. A member with the value null
 *   removes the key. Another member merges into the key.
 * - A patch that is not an object replaces the target.
 *
 * The merge applies to a copy of the target. A key `__proto__`, `constructor` or `prototype` in
 * an object of the patch is refused (roadmap R6).
 */

import { assertJson, cloneJson, formatPointer, hasOwn, isPlainObject, JsonError, PROTOTYPE_KEYS, put, type JsonInput, type JsonValue } from "./value.js";

function mergeAt(target: JsonInput | undefined, patch: JsonInput, tokens: string[]): JsonValue {
  if (!isPlainObject(patch)) return cloneJson(patch);
  const result: Record<string, JsonValue> = {};
  // A member that the patch names gets its value below. Only each other member is a copy, so no level is a copy two times
  const members = isPlainObject(target) ? (target as Record<string, JsonInput>) : {};
  for (const key of Object.keys(members)) {
    if (!hasOwn(patch, key)) put(result, key, cloneJson(members[key]!));
    else if (patch[key] !== null) put(result, key, null);
  }
  for (const key of Object.keys(patch)) {
    if (PROTOTYPE_KEYS.has(key)) {
      throw new JsonError("PROTOTYPE_KEY", `The merge patch has the key "${key}" at "${formatPointer([...tokens, key])}", which reaches a prototype`);
    }
    const value = patch[key] as JsonInput;
    if (value !== null) put(result, key, mergeAt(hasOwn(members, key) ? members[key] : undefined, value, [...tokens, key]));
  }
  return result;
}

/**
 * This function applies a JSON merge patch to a copy of the target and gives the result. A target or
 * a patch that is not a JSON value throws `NOT_JSON`.
 */
export function mergePatch(target: JsonInput, patch: JsonInput): JsonValue {
  assertJson(target, "json.merge: target");
  assertJson(patch, "json.merge: patch");
  return mergeAt(target, patch, []);
}
