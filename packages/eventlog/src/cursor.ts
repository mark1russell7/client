/**
 * The cursor of a read: an opaque text that names one log and one position in it.
 *
 * A cursor is the base64url form of the canonical JSON of `{ log, position }`. A reader keeps it and gives it back. The
 * log refuses a cursor of another log. This module has no browser and no Node import.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import { isRecord } from "@mark1russell7/optional/read";
import { decodeBase64Url, encodeBase64Url } from "@mark1russell7/text/base64";
import { canonicalJson } from "@mark1russell7/rigor-generators";

/** The contents of a cursor: the id of the log and a position. Position 0 is the start of the log. */
export interface CursorValue {
  readonly log: string;
  readonly position: number;
}

/** The pattern of a cursor text: base64url with no padding. */
const CURSOR_TEXT: RegExp = /^[A-Za-z0-9_-]{1,200}$/u;

/** This function gives the cursor of a position in a log. */
export function encodeCursor(value: CursorValue): string {
  // A log id and a position are ASCII, so each character of the JSON is one byte.
  return encodeBase64Url(Uint8Array.from(canonicalJson({ log: value.log, position: value.position }), (character) => character.charCodeAt(0)));
}

/**
 * This function reads a cursor. It gives the log id and the position, or `undefined` for a text that is not a cursor.
 * It does not compare the log id with a log: the log does that.
 */
export function decodeCursor(text: unknown): CursorValue | undefined {
  if (typeof text !== "string" || !CURSOR_TEXT.test(text)) return undefined;
  const bytes = decodeBase64Url(text);
  if (bytes === undefined) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(String.fromCharCode(...bytes));
  } catch {
    return undefined;
  }
  if (!isRecord(value) || Object.keys(value).length !== 2) return undefined;
  const { log, position } = value;
  if (typeof log !== "string" || log.length === 0 || typeof position !== "number" || !Number.isSafeInteger(position) || position < 0) return undefined;
  // One position has one cursor text. Thus a reader can compare two cursors of one log as texts.
  return encodeCursor({ log, position }) === text ? { log, position } : undefined;
}

/** The error of a cursor that the log does not know: a bad text, a cursor of another log, or a position after the head. */
export const CURSOR_UNKNOWN = "CURSOR_UNKNOWN" as const;

/** This function reads a cursor of one log. An absent cursor gives position 0. `head` is the last position of the log. */
export function cursorPosition(text: string | undefined, log: string, head: number): Result<number, typeof CURSOR_UNKNOWN> {
  if (text === undefined) return ok(0);
  const value = decodeCursor(text);
  return value !== undefined && value.log === log && value.position <= head ? ok(value.position) : err(CURSOR_UNKNOWN);
}
