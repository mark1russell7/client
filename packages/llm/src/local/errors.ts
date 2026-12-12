/**
 * The errors of the local models: the keep of a model file on a device, and the load and the runs of the model.
 */

/** The reason of a `LocalModelError`. */
export type LocalModelErrorCode =
  /** The browser has no private file store of the origin (OPFS), so the device cannot keep a model file. */
  | "NO_FILE_STORE"
  /** The store did not keep the file after a good copy. */
  | "NOT_KEPT"
  /** The fetch of the file failed, or the server answered with an error status. */
  | "FETCH"
  /** The file from the server has the wrong size or the wrong SHA-256. The store keeps no part of it. */
  | "CHECK"
  /** llama.cpp refused the model file. */
  | "LOAD"
  /** The URL of the WebAssembly file is not a URL of the origin of the page. */
  | "WASM_URL"
  /** A run of the model gave an output of the wrong form. */
  | "BAD_OUTPUT";

/** An error of a local model. */
export class LocalModelError extends Error {
  override readonly name = "LocalModelError";
  readonly code: LocalModelErrorCode;
  /** The HTTP status of a `FETCH` error, when the server answered. */
  readonly status: number | undefined;

  constructor(code: LocalModelErrorCode, message: string, options: { readonly status?: number | undefined; readonly cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.code = code;
    this.status = options.status;
  }
}
