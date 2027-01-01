/**
 * The entry `@procedures/json/patch`: JSON Patch, the diff, the merge patch and the three-way merge, without the rest of the package.
 *
 * This entry exports the same functions and types as the root. Its static imports reach no
 * `@procedures/client`, no `zod` and no `yaml`. The only package is `@mark1russell7/optional`.
 */

export { diffJson } from "./diff.js";
export { mergePatch } from "./merge.js";
export { applyPatch, type PatchOperation } from "./patch.js";
export { mergeThreeWay, type ThreeWayConflict, type ThreeWayResult } from "./three-way.js";
// The errors have the codes `INVALID_PATCH` and `TEST_FAILED`
export { JsonError, type JsonErrorCode, type JsonErrorDetails, type JsonValue } from "./value.js";
