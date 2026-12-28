/**
 * The errors of the store of the apps and of the code of an app. The module imports nothing, so the telemetry reads the codes with no import cycle.
 */

/**
 * A function of the store of the apps, or a function of the host. `workspaces` gives the model, and `folders` gives the folder apps.
 * `facts` gives the facts of a workspace, and `code` loads a module of an app.
 */
export type AppStoreOperation = "app" | "apps" | "versions" | "proposals" | "commit" | "workspaces" | "folders" | "facts" | "code";

/** The error of a document of the store that does not pass its check. The message holds pointers and no content. */
export class AppStoreError extends Error {
  override readonly name = "AppStoreError";
  /** The code of the error. */
  readonly code = "BAD_STORE";
}

/**
 * The error of the code of an app that a host cannot run, for example a module that imports code. The function `load` of a
 * host throws it for a fault that the author of the app must repair. The engine then refuses the call with the message, so
 * the message holds no path of the host.
 */
export class AppCodeError extends Error {
  override readonly name = "AppCodeError";
  /** The code of the error. */
  readonly code = "BAD_CODE";
  /** The same call fails again until the author repairs the code. */
  readonly retryable = false;
}

/** The error of an own procedure of an app that gave no answer in its time budget. The message holds no name of the app. */
export class AppCodeTimeout extends Error {
  override readonly name = "AppCodeTimeout";
  /** The code of the error. */
  readonly code = "CODE_TIMEOUT";
  /** True for an operation that writes nothing. An operation that writes can have done a part of its writes. */
  readonly retryable: boolean;
  constructor(writes: boolean) {
    super(`The code of the app gave no answer in its time budget${writes ? ". It is not known which writes it did: read the records again" : ""}`);
    this.retryable = !writes;
  }
}

/** The words of a failed call of the store, for each code. */
const CALL_WORDS = { STORE_TIMEOUT: "gave no answer in its time budget", STORE_FAILED: "failed" } as const;

/**
 * The error of a call of the store that failed, or that passed its time budget.
 *
 * - The message holds no text of the store, because that text can be private. The field `cause` has the first error for
 *   the code of the host, and no face sends it to a caller.
 * - A failed read is retryable. A failed write is not, because the store can have the write and lose only its answer.
 */
export class AppStoreCallError extends Error {
  override readonly name = "AppStoreCallError";
  /** The code: `STORE_TIMEOUT` after the time budget, and `STORE_FAILED` for an error of the store. */
  readonly code: "STORE_TIMEOUT" | "STORE_FAILED";
  /** The function of the store or of the host. */
  readonly operation: AppStoreOperation;
  /** True when the caller can do the same call again. */
  readonly retryable: boolean;
  constructor(operation: AppStoreOperation, code: "STORE_TIMEOUT" | "STORE_FAILED", cause?: unknown) {
    const write = operation === "commit";
    super(`The store of the apps ${CALL_WORDS[code]} (${operation})${write ? ". It is not known if the store has the write: read the app again" : ""}`, cause === undefined ? undefined : { cause });
    this.code = code;
    this.operation = operation;
    this.retryable = !write;
  }
}
