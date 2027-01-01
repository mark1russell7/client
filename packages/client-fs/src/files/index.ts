/**
 * The file helpers of the package (roadmap O51 and O52): the `./files` entry. They are functions,
 * not procedures, and an import of this entry registers nothing.
 *
 * - `writeFileAtomic()` and `writeFileAtomicSync()` write a file in one step for each reader. Their home is the entry
 *   `./atomic` of `@mark1russell7/files`. This entry has no code of its own for them.
 * - `healNdjsonTail()` and `healNdjsonTailSync()` repair the end of an append-only NDJSON file after a crash.
 * - `KeyedLock` and `withLock()` let one caller at a time hold a key.
 * - `editFile()` changes a file, one edit at a time for each path.
 */

export { writeFileAtomic, writeFileAtomicSync, type WriteFileAtomicOptions } from "@mark1russell7/files/atomic";
export {
  healNdjsonTail,
  healNdjsonTailSync,
  NDJSON_LINE_TOO_LONG,
  type HealNdjsonTailOptions,
  type NdjsonTailAction,
  type NdjsonTailResult,
} from "./ndjson-tail.js";
export {
  KeyedLock,
  withLock,
  type LockOutcome,
  type LockRelease,
  type LockSkipOptions,
  type LockWaitOptions,
} from "./lock.js";
export { editFile, NOT_UTF8, type EditFileOptions, type EditFileResult, type EditTransform } from "./edit.js";
