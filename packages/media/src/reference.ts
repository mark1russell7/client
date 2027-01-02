/**
 * Media references: the one shape of a stored file in any document.
 *
 * A document of any type (a page, a board, a comment, a table row, a message) holds a file as a reference value:
 * `{ "$file": <id> }`, with the optional fields `type` and `name`. The id is the SHA-256 of the bytes, so two
 * documents that hold the same file name one stored copy.
 *
 * The address of a reference is its id and the JSON Pointer (RFC 6901) of the value in its document: a `MediaRef`.
 * Each document type examines its references with the same function, `findMediaRefs`.
 *
 * This file has no import of a platform, so it operates in a browser too.
 */

import { ok, err, type Result } from "@mark1russell7/optional";
import { isRecord } from "@mark1russell7/optional/read";
import { formatPointer, lookup, parsePointer } from "@procedures/json";
import { isMediaId, isMediaType } from "./document.js";

/** The key of a reference value. A record with this key is a reference value. */
export const MEDIA_REF_KEY = "$file";

/** The most characters of the name of a file in a reference value. */
export const MAX_REF_NAME = 255;

/** The most depth of a document that `findMediaRefs` examines. A deeper value is a problem `TOO_DEEP`. */
export const MAX_REF_DEPTH = 64;

/** A reference value: the form of a stored file inside a document. It is a type, not an interface, so it is also a JSON value. */
export type MediaRefValue = {
  /** The id of the file: the SHA-256 of its bytes, in 64 lowercase hex characters. */
  readonly $file: string;
  /** The media type of the file, in lowercase, for example `image/png`. */
  readonly type?: string;
  /** The name of the file, for a person. It has 1 to 255 characters. */
  readonly name?: string;
};

/** A reference in a document: the id of the file, and the JSON Pointer of the reference value in the document. */
export interface MediaRef {
  /** The id of the file. */
  readonly id: string;
  /** The JSON Pointer of the reference value in its document. */
  readonly path: string;
  readonly type?: string;
  readonly name?: string;
}

/** The kind of a problem of a reference value. */
export type MediaRefIssueCode = "BAD_ID" | "BAD_TYPE" | "BAD_NAME" | "UNKNOWN_FIELD" | "TOO_DEEP";

/** A problem of a reference value. `at` is the JSON Pointer of the bad value in the document. */
export interface MediaRefIssue {
  readonly at: string;
  readonly code: MediaRefIssueCode;
  readonly message: string;
}

const REF_FIELDS: ReadonlySet<string> = new Set([MEDIA_REF_KEY, "type", "name"]);

/** This function makes a reference value for a file. An id, a type or a name that `isMediaRefValue()` refuses throws a `RangeError`. */
export function mediaRefValue(id: string, options: { readonly type?: string; readonly name?: string } = {}): MediaRefValue {
  const value = { $file: id, ...(options.type === undefined ? {} : { type: options.type }), ...(options.name === undefined ? {} : { name: options.name }) };
  const [issue] = refIssues(value, []);
  if (issue !== undefined) throw new RangeError(`mediaRefValue: ${issue.message}`);
  return value;
}

/** This function tells if a value is a record with the key `$file`. Such a record is a reference value, good or bad. */
function looksLikeRef(value: unknown): value is Readonly<Record<string, unknown>> {
  return isRecord(value) && Object.hasOwn(value, MEDIA_REF_KEY);
}

/** This function gives the problems of one reference value at the tokens `at`. */
function refIssues(value: Readonly<Record<string, unknown>>, at: readonly (string | number)[]): MediaRefIssue[] {
  const issues: MediaRefIssue[] = [];
  const add = (key: string, code: MediaRefIssueCode, message: string): void => void issues.push({ at: formatPointer([...at, key]), code, message });
  if (!isMediaId(value[MEDIA_REF_KEY])) add(MEDIA_REF_KEY, "BAD_ID", "The field $file is the id of a file: a SHA-256 in 64 lowercase hex characters");
  if (Object.hasOwn(value, "type") && !isMediaType(value["type"])) add("type", "BAD_TYPE", "The field type is a media type in lowercase, for example image/png");
  const name = value["name"];
  if (Object.hasOwn(value, "name") && (typeof name !== "string" || name.length === 0 || name.length > MAX_REF_NAME)) add("name", "BAD_NAME", `The field name is a text of 1 to ${MAX_REF_NAME} characters`);
  for (const key of Object.keys(value)) if (!REF_FIELDS.has(key)) add(key, "UNKNOWN_FIELD", "A reference value has only the fields $file, type and name");
  return issues;
}

/** This function tells if a value is a good reference value. */
export function isMediaRefValue(value: unknown): value is MediaRefValue {
  return looksLikeRef(value) && refIssues(value, []).length === 0;
}

/** This function gives the reference of a good reference value at a path. */
function refOf(value: MediaRefValue, path: string): MediaRef {
  return { id: value.$file, path, ...(value.type === undefined ? {} : { type: value.type }), ...(value.name === undefined ? {} : { name: value.name }) };
}

/**
 * This function examines each reference value of a document. It gives each reference in the order of the document
 * (the keys of a record in their order), or each problem that it found. A problem in one reference does not stop the
 * examination of the others. A reference value holds no other reference value.
 */
export function findMediaRefs(document: unknown): Result<readonly MediaRef[], readonly MediaRefIssue[]> {
  const refs: MediaRef[] = [];
  const issues: MediaRefIssue[] = [];
  const walk = (value: unknown, at: (string | number)[], depth: number): void => {
    if (value === null || typeof value !== "object") return;
    if (depth > MAX_REF_DEPTH) {
      issues.push({ at: formatPointer(at), code: "TOO_DEEP", message: `A document with references has a depth of ${MAX_REF_DEPTH} or less` });
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, [...at, index], depth + 1));
      return;
    }
    if (looksLikeRef(value)) {
      const found = refIssues(value, at);
      if (found.length === 0) refs.push(refOf(value as unknown as MediaRefValue, formatPointer(at)));
      else issues.push(...found);
      return;
    }
    if (!isRecord(value)) return;
    for (const [key, item] of Object.entries(value)) walk(item, [...at, key], depth + 1);
  };
  walk(document, [], 0);
  return issues.length === 0 ? ok(refs) : err(issues);
}

/** This function gives the ids of the files that a document references, each one time, in sorted order. */
export function referencedIds(refs: readonly MediaRef[]): string[] {
  return [...new Set(refs.map(({ id }) => id))].sort();
}

/**
 * This function gives the reference at a JSON Pointer of a document, or `undefined` when the document has no good
 * reference value there. A bad pointer gives `undefined`. The rules are the rules of `findMediaRefs()`: a pointer has at
 * most `MAX_REF_DEPTH` steps, and it does not go through another reference value.
 */
export function mediaRefAt(document: unknown, path: string): MediaRef | undefined {
  if (!isJsonPointer(path)) return undefined;
  const tokens = parsePointer(path, "path");
  if (tokens.length > MAX_REF_DEPTH) return undefined;
  const at = (count: number): ReturnType<typeof lookup> => lookup(document as Parameters<typeof lookup>[0], tokens.slice(0, count));
  for (let count = 0; count < tokens.length; count += 1) {
    const step = at(count);
    if (!step.found || looksLikeRef(step.value)) return undefined;
  }
  const found = at(tokens.length);
  return found.found && isMediaRefValue(found.value) ? refOf(found.value, path) : undefined;
}

/** This function tells if a text is a JSON Pointer: `""`, or a text that starts with `/` with good escapes. A URI fragment is not one. */
export function isJsonPointer(text: unknown): text is string {
  if (typeof text !== "string" || text.startsWith("#")) return false;
  try {
    parsePointer(text, "path");
    return true;
  } catch {
    return false;
  }
}
