/** The writes of the entries of a container one after the other, and the check of an entry before its write. */

import { canonicalJson } from "@mark1russell7/rigor-generators";
import { isRecord } from "@mark1russell7/optional/read";
import type { Shape } from "../catalog/shapes.js";

/** The result of `writeEach`: the count of the written entries, and the entry that stopped the work. */
export interface WrittenEntries<T> {
  readonly done: number;
  readonly all: number;
  /** The first entry with no write, and its error. Each entry after it also has no write. */
  readonly stopped?: { readonly entry: T; readonly error: unknown };
}

/**
 * This function writes the entries one after the other, and stops at the first error. A store has no transaction over documents,
 * keys or files, so the entries before the error stay. The result tells their count. With the count 0, nothing changed.
 */
export async function writeEach<T>(entries: readonly T[], write: (entry: T) => Promise<unknown>): Promise<WrittenEntries<T>> {
  const all = entries.length;
  for (const [done, entry] of entries.entries()) {
    try {
      await write(entry);
    } catch (error) {
      return { done, all, stopped: { entry, error } };
    }
  }
  return { done: all, all };
}

/** This function tells in words what a stopped write did. `name` is the name of the entry for a person, for example `the key "a"`. */
export const writtenText = ({ done, all }: Pick<WrittenEntries<unknown>, "done" | "all">, name: string): string =>
  done === 0 ? "Nothing changed." : `${done} of ${all} entries changed, and ${name} and each entry after it did not. Read the entries again.`;

/** One entry of a save. Only the fields that are there count. */
export interface EntryValue {
  /** The value of a document or of a key. */
  readonly value?: unknown;
  /** The bytes of a file in base64. */
  readonly data?: string | undefined;
  /** The media type of a file. */
  readonly type?: string | undefined;
  readonly size?: number | undefined;
  /** The time limit in seconds, or `null` for the limit of the container. */
  readonly seconds?: number | null | undefined;
}

/**
 * The faults of an entry for the shape of its container.
 *
 * - `no-value` and `no-data`: a new entry has no value or no bytes, or a save changes nothing.
 * - `value-of-file`: a file has the field `value`.
 * - `file-fields`: a document or a key has the bytes, the media type or the size of a file.
 */
export type EntryFault = "no-value" | "no-data" | "value-of-file" | "file-fields";

/**
 * This function gives the fault of an entry before its write, or nothing. An entry with only `seconds` changes the time limit,
 * so it needs a current entry.
 *
 * @param isKnown - `true` when the store has a current entry with this id.
 */
export function entryFault(shape: Shape, entry: EntryValue, isKnown: boolean): EntryFault | undefined {
  const isFile = shape === "file";
  const hasValue = Object.hasOwn(entry, "value");
  if (isFile && hasValue) return "value-of-file";
  if (!isFile && (entry.data !== undefined || entry.type !== undefined || entry.size !== undefined)) return "file-fields";
  if (hasValue || entry.data !== undefined || (isKnown && entry.seconds !== undefined)) return undefined;
  return isFile ? "no-data" : "no-value";
}

/** This function gives the fields whose value is different in two stored documents, for example to test the right to write each one. */
export function changedFields<F extends { readonly stored: string }>(fields: readonly F[], before: unknown, after: unknown): readonly F[] {
  // A field that is not there is different from a field with the value null
  const jsonIn = (document: unknown, stored: string): string => (isRecord(document) && Object.hasOwn(document, stored) && document[stored] !== undefined ? canonicalJson(document[stored]) : "");
  return fields.filter(({ stored }) => jsonIn(before, stored) !== jsonIn(after, stored));
}
