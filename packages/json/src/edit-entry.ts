/**
 * The entry `@procedures/json/edit`: the edit of a JSON text without the rest of the package.
 *
 * This entry exports the same function as the root. Its static imports reach no package: no `yaml`, no `zod` and no
 * `@procedures/client`. Thus a command-line tool that changes one value of a file starts faster.
 */

export { withJsonValue } from "./edit.js";
// The errors of the edit: the code `NOT_JSON`
export { JsonError, type JsonErrorCode } from "./value.js";
