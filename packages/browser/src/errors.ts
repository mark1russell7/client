/**
 * The errors of a render, of a session and of the connection to a browser. Each one has a code, so a caller does not read the
 * text. The text of an error has the origin and the path of a page only, because the query of an address can have a secret.
 */

/** The codes of a `BrowserError`. */
export const BROWSER_ERROR_CODES = [
  /** The search found no browser. */
  "NO_BROWSER",
  /** The browser program did not start. */
  "NOT_STARTED",
  /** The time limit ended the work. */
  "TIMEOUT",
  /** A signal ended the work. The cause is the reason of the signal. */
  "CANCELLED",
  /** The browser ended by itself. */
  "EXITED",
  /** The browser made no file, or an empty file. */
  "NO_FILE",
  /** The browser made a file of a different kind. */
  "BAD_FILE",
  /** The page did not load. */
  "NOT_LOADED",
  /** The server gave a status that is not a success, and the caller asked for a success. */
  "BAD_STATUS",
  /** No request went through the policy proxy, so the host policy did not apply. */
  "POLICY_BYPASSED",
  /** The session, the page or the connection is closed. */
  "CLOSED",
] as const;

/** One code of a `BrowserError`. */
export type BrowserErrorCode = (typeof BROWSER_ERROR_CODES)[number];

/** The more facts of a `BrowserError`. */
export interface BrowserErrorOptions extends ErrorOptions {
  /** The full address of the page. */
  readonly address?: string | undefined;
}

/** An error of this package with a code. */
export class BrowserError extends Error {
  /** The kind of the error. */
  readonly code: BrowserErrorCode;
  /**
   * The full address of the page, for an error of one page. The text of the error has only its origin and its path. The field is
   * not enumerable, so a log of the error does not print it.
   */
  declare readonly address?: string;

  constructor(code: BrowserErrorCode, message: string, options: BrowserErrorOptions = {}) {
    super(message, "cause" in options ? { cause: options.cause } : undefined);
    this.name = "BrowserError";
    this.code = code;
    if (options.address !== undefined) Object.defineProperty(this, "address", { value: options.address, enumerable: false });
  }
}

/** The error of a connection whose browser ended by itself. Its code is `EXITED`. */
export class BrowserExitError extends BrowserError {
  /** The exit code of the browser, or `null` after a signal. */
  readonly exitCode: number | null;

  constructor(message: string, exitCode: number | null) {
    super("EXITED", message);
    this.name = "BrowserExitError";
    this.exitCode = exitCode;
  }
}

/**
 * This function gives the error of a work that a signal ended. The reason of the signal is its cause. The signal of a time limit of
 * this package has a `BrowserError` as its reason, and that error stays as it is. Thus each part of the work gives the same code.
 */
export function cancelledError(signal?: AbortSignal): BrowserError {
  if (signal?.reason instanceof BrowserError) return signal.reason;
  return new BrowserError("CANCELLED", "The render was cancelled", signal?.aborted === true ? { cause: signal.reason as unknown } : {});
}

/** This function gives the origin and the path of an address, for the text of an error. The query, the hash and the user go away. */
export function addressText(address: string): string {
  try {
    const { protocol, host, pathname } = new URL(address);
    return `${protocol}//${host}${pathname}`;
  } catch {
    return "(not an address)";
  }
}
