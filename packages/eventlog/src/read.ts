/**
 * The small decoders that the envelope and the catalog share. Each decoder builds on a reader or a decoder of
 * `@mark1russell7/optional/read`. Each error has the same form: the path of the first bad field.
 *
 * This module has no browser and no Node import.
 */

import { decodePattern, decoderOf, readNumber, type Decoder } from "@mark1russell7/optional/read";
import { EXACT_TEXT_PATTERN } from "@mark1russell7/text/unicode";

/**
 * This decoder gives a text as it is: a text of `EXACT_TEXT_PATTERN`. Thus the decoder does not change a text, and one fact
 * has one form.
 */
export const decodeExactText: Decoder<string> = decodePattern(EXACT_TEXT_PATTERN, "a text with no space at its ends and no control character");

/** This decoder gives a whole number from 1. */
export const decodeCount: Decoder<number> = decoderOf((value) => {
  const count = readNumber(value);
  return count !== undefined && Number.isSafeInteger(count) && count >= 1 ? count : undefined;
}, "a whole number from 1");

/** The fields of a record that have a value. A field that can be `undefined` becomes an optional field. */
export type Present<T> = { readonly [K in keyof T as undefined extends T[K] ? never : K]: T[K] } & {
  readonly [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
};

/** This function gives a record without the fields that have the value `undefined`. */
export function present<T extends object>(fields: T): Present<T> {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Present<T>;
}
