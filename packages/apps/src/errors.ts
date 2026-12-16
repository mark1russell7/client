/**
 * The errors of the procedures `apps.*`.
 */

import type { AppProblem } from "./types.js";

/**
 * The reason of an `AppsError`.
 *
 * - `INVALID_MANIFEST`: the manifest has problems, so `apps.describe` cannot describe it.
 * - `INVALID_APP_NAME`: the name of an app has a bad form, so `asApp` does not run the call.
 */
export type AppsErrorCode = "INVALID_MANIFEST" | "INVALID_APP_NAME";

/** An error of the procedures `apps.*`. It holds the problems of the manifest, each with the path of its field. */
export class AppsError extends Error {
  override readonly name = "AppsError";
  /** The reason of the error. */
  readonly code: AppsErrorCode;
  /** The problems of the manifest. */
  readonly problems: readonly AppProblem[];

  constructor(code: AppsErrorCode, message: string, problems: readonly AppProblem[] = []) {
    super(message);
    this.code = code;
    this.problems = problems;
  }
}
