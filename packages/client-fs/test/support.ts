/** The helpers that more than one test file of the package uses. */

import { WINDOWS_RENAME_RETRY_MS } from "@mark1russell7/files/atomic";

/**
 * This function gives the time limit of a test with many renames in a row. On Windows, each rename can wait
 * `WINDOWS_RENAME_RETRY_MS` for a scan of the file before it. A Windows runner of the nightly run took over 5.2 s for 20
 * edits, and 0.45 s in the next job.
 */
export const limitOf = (renames: number): number => (process.platform === "win32" ? renames * WINDOWS_RENAME_RETRY_MS : 0) + 5000;
