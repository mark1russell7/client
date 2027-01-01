/**
 * The entry `@procedures/json/pointer`: JSON Pointer (RFC 6901) and the path query, without the rest of the package.
 *
 * This entry exports the same functions and types as the root. Its static imports reach no
 * `@procedures/client`, no `zod` and no `yaml`. The only package is `@mark1russell7/optional`.
 */

export { arrayIndex, lookup, parsePointer, type Lookup } from "./pointer.js";
export { parsePath, queryPath, type PathMatch, type PathStep } from "./path.js";
// The errors have the codes `INVALID_POINTER` and `PROTOTYPE_KEY`
export { escapeToken, formatPointer, JsonError, type JsonErrorCode, type JsonErrorDetails, type JsonValue } from "./value.js";
