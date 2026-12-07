/**
 * The small decoders that the envelope and the catalog share. Each decoder builds on a reader or a decoder of
 * `@mark1russell7/optional/read`. Each error has the same form: the path of the first bad field.
 *
 * This module has no browser and no Node import.
 */

import { err, ok } from "@mark1russell7/optional";
import { decodeArray, decoderOf, kindOf, readNumber, type DecodeError, type Decoder, type Path } from "@mark1russell7/optional/read";

/** This function makes the error of a bad field: its path, the expected value and the kind of the found value. */
export function problem(path: Path, expected: string, value: unknown): DecodeError {
  return { path, expected, found: kindOf(value) };
}

/** This function makes a decoder of a text that agrees with a pattern. The pattern has the form of JSON Schema. */
export function decodePattern(pattern: string, expected: string): Decoder<string> {
  const test = new RegExp(pattern, "u");
  return decoderOf((value) => (typeof value === "string" && test.test(value) ? value : undefined), expected);
}

/** The control characters, as the inside of a character class: U+0000 to U+001F and U+007F to U+009F. */
const CONTROLS: string = "\\u0000-\\u001f\\u007f-\\u009f";

/** The surrogates, as the inside of a character class. With the flag `u`, the class finds only a lone surrogate. */
const SURROGATES: string = "\\ud800-\\udfff";

/** The noncharacters of Unicode, as the inside of a character class: U+FDD0 to U+FDEF, and the last two code points of each plane. */
const NONCHARACTERS: string =
  "\\ufdd0-\\ufdef\\ufffe\\uffff" +
  Array.from({ length: 16 }, (_, index) => (index + 1).toString(16))
    .map((plane) => `\\u{${plane}fffe}\\u{${plane}ffff}`)
    .join("");

/** The code points that a text does not have, as the inside of a character class. */
const REFUSED: string = CONTROLS + SURROGATES + NONCHARACTERS;

/**
 * The pattern of a text, in the form of JSON Schema. A text is not empty and has no space at its ends. As a String of
 * CloudEvents 1.0, it has no control character, no noncharacter and no lone surrogate.
 */
export const TEXT_PATTERN: string = `^[^\\s${REFUSED}]([^${REFUSED}]*[^\\s${REFUSED}])?$`;

/**
 * This decoder gives a text as it is: a text of `TEXT_PATTERN`. Thus the decoder does not change a text, and one fact
 * has one form.
 */
export const decodeExactText: Decoder<string> = decodePattern(TEXT_PATTERN, "a text with no space at its ends and no control character");

/** This decoder gives a whole number from 1. */
export const decodeCount: Decoder<number> = decoderOf((value) => {
  const count = readNumber(value);
  return count !== undefined && Number.isSafeInteger(count) && count >= 1 ? count : undefined;
}, "a whole number from 1");

/**
 * This function makes a decoder of a field that can be absent. An absent field gives `undefined`. The value `null`
 * goes to `decoder`, which refuses it. Thus an absent field has one form only.
 */
export function decodeAbsentOr<T>(decoder: Decoder<T>): Decoder<T | undefined> {
  return (value) => (value === undefined ? ok(undefined) : decoder(value));
}

/**
 * This function makes a decoder of a list with one item or more. An empty list gives an error with the name
 * `expected`. `keyOf` gives the key of an item. A second item with the same key gives an error at its index.
 */
export function decodeList<T>(item: Decoder<T>, expected: string, keyOf: (item: T) => string | number): Decoder<readonly T[]> {
  const list = decodeArray(item);
  return (value) => {
    const items = list(value);
    if (items.tag === "err") return items;
    if (items.value.length === 0) return err(problem([], expected, value));
    const seen = new Set<string | number>();
    for (const [index, entry] of items.value.entries()) {
      const key = keyOf(entry);
      if (seen.has(key)) return err(problem([index], "an item that the list has one time", entry));
      seen.add(key);
    }
    return items;
  };
}

/** The fields of a record that have a value. A field that can be `undefined` becomes an optional field. */
export type Present<T> = { readonly [K in keyof T as undefined extends T[K] ? never : K]: T[K] } & {
  readonly [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
};

/** This function gives a record without the fields that have the value `undefined`. */
export function present<T extends object>(fields: T): Present<T> {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Present<T>;
}
