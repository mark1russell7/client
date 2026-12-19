/**
 * The known error codes of the client, without their texts (roadmap O95).
 *
 * The error policy of a server needs only the codes, not the summaries and the suggestions of
 * `ERROR_REGISTRY`. This module gives the codes from `ErrorCode` and `ERROR_CODES`, so a bundle
 * of the server engine gets no copy of the texts. A test makes sure that this set and the keys of
 * `ERROR_REGISTRY` are equal.
 */

import { ErrorCode } from "./codes.js";
import { ERROR_CODES, httpStatusOf } from "../../protocol.js";

/** The known error codes: each value of `ErrorCode` and each code of the wire protocol. */
export const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set<string>([...Object.values(ErrorCode), ...Object.keys(ERROR_CODES)]);

/**
 * This function gives `true` for a known error code. It gives the same answer as
 * `isKnownErrorCode` of the registry, but it does not import the texts of the registry.
 */
export function isKnownCode(code: unknown): code is string {
  return typeof code === "string" && KNOWN_ERROR_CODES.has(code);
}

/** The values of `ErrorCode` in the order of `codes.ts`. */
const CODES: readonly string[] = Object.values(ErrorCode);

/** The block "Client errors (4xx equivalent)" of `ErrorCode`, without `METADATA_TOO_LARGE`, which has no HTTP status. */
const CALLER_CODES: ReadonlySet<string> = new Set(CODES.slice(CODES.indexOf(ErrorCode.BAD_REQUEST), CODES.indexOf(ErrorCode.METADATA_TOO_LARGE)));

/**
 * This function gives `true` for the code of a caller error: `errorCodeToHTTPStatus` gives it a
 * status of the HTTP class 4xx. An unknown code gets 500, so it is not a caller error. The function
 * does not import `http-errors.ts`, so a bundle of the server engine gets no copy of its texts. A
 * test makes sure that the two functions agree for each known code.
 */
export function isCallerErrorCode(code: string): boolean {
  const status = httpStatusOf(code);
  return status === undefined ? CALLER_CODES.has(code) : status >= 400 && status < 500;
}
