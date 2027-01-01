/**
 * The entry `@procedures/json/value`: the checks, the copy and the comparison of JSON values, without the rest of the package.
 *
 * This entry exports the same functions and types as the root. Its static imports reach no
 * `@procedures/client`, no `zod` and no `yaml`. The only package is `@mark1russell7/optional`.
 */

export { assertJson, cloneJson, isPlainObject, jsonEqual, JsonError, parseJsonOrUndefined, PROTOTYPE_KEYS, type JsonErrorCode, type JsonErrorDetails, type JsonValue } from "./value.js";
