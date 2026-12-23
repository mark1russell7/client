/**
 * The kinds of the values of Redis as data. Each kind is a container of the shape `key`, with the type of its values in
 * the catalog. For example, a hash is an object, and a list is an array.
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { ValueType } from "../catalog/shapes.js";
import { compareNames } from "../contract/order.js";
import { textOfValue, valueOfText } from "../key/family.js";

/** The names of the kinds, as the command `TYPE` of Redis gives them. */
export type RedisKind = "string" | "hash" | "list" | "set" | "zset" | "stream";

/** The words of one command, with no key. */
type Command = readonly string[];

/** One kind of a value. */
export interface RedisKindRecord {
  /** The words for a person: the form of a value that the kind keeps. */
  readonly title: string;
  /** The value type for a container of this kind. */
  readonly valueType: ValueType;
  /** This function gives the text of a value from the reply of the server. */
  readonly textOf: (reply: unknown) => string;
  /** This function gives the commands that write the value of a text. It gives nothing for a value that the kind cannot keep. */
  readonly commandsOf: (text: string) => readonly Command[] | undefined;
}

/** The most words of one command: Lua gives a function 8000 values at most. The number is even, so a pair stays together. */
const MOST_WORDS = 1_000;

/** This function divides the words of a value into commands. A value with no words has no form in Redis. */
function commands(name: string, words: readonly string[]): readonly Command[] | undefined {
  if (words.length === 0) return undefined;
  return Array.from({ length: Math.ceil(words.length / MOST_WORDS) }, (_none, n) => [name, ...words.slice(n * MOST_WORDS, (n + 1) * MOST_WORDS)]);
}

/** This function makes the functions of a kind whose value is an object or an array. */
const valueKind = <R>(decode: (reply: R) => unknown, encode: (value: unknown) => readonly Command[] | undefined): Pick<RedisKindRecord, "textOf" | "commandsOf"> => ({
  textOf: (reply) => JSON.stringify(decode(reply as R)),
  commandsOf: (text) => encode(valueOfText(text)),
});

/** This function gives the pairs of a flat reply. */
const pairsOf = (reply: readonly string[]): (readonly [string, string])[] => Array.from({ length: reply.length / 2 }, (_none, n) => [reply[2 * n]!, reply[2 * n + 1]!]);

const objectOf = (reply: readonly string[]): Record<string, unknown> => Object.fromEntries(pairsOf(reply).map(([name, text]) => [name, valueOfText(text)]));
const wordsOf = (value: unknown): string[] => (isRecord(value) ? Object.entries(value).flatMap(([name, one]) => [name, textOfValue(one)]) : []);
const itemsOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

/** This function gives the words of a member with its score, or `undefined` for a different value. */
function scoreOf(item: unknown): Command | undefined {
  if (!isRecord(item) || item["member"] === undefined || typeof item["score"] !== "number") return undefined;
  return [String(item["score"]), textOfValue(item["member"])];
}

/** This function gives the id of an entry of a stream and its words, or `undefined` for a different value. */
function entryOf(item: unknown): readonly [id: string, words: readonly string[]] | undefined {
  if (!isRecord(item) || typeof item["id"] !== "string" || !/^\d{1,19}-\d{1,19}$/.test(item["id"])) return undefined;
  const words = wordsOf(item["values"]);
  return words.length === 0 || words.length > MOST_WORDS ? undefined : [item["id"], words];
}

/** This function gives an id of a stream as one number. */
function placeOf(id: string): bigint {
  const [time, count] = id.split("-") as [string, string];
  return BigInt(time) * 2n ** 64n + BigInt(count);
}

/** This function gives the items of a list, or no items when one of them is `undefined`. */
function full<T>(items: readonly (T | undefined)[]): readonly T[] {
  return items.includes(undefined) ? [] : (items as readonly T[]);
}

/** The kinds, by the name of their type in Redis. */
export const REDIS_KINDS: Readonly<Record<RedisKind, RedisKindRecord>> = {
  string: {
    title: "One value",
    valueType: {},
    textOf: (reply) => reply as string,
    commandsOf: (text) => [["SET", text]],
  },
  hash: {
    title: "An object with one field or more",
    valueType: { type: "object" },
    ...valueKind(objectOf, (value) => commands("HSET", wordsOf(value))),
  },
  list: {
    title: "An array with one item or more",
    valueType: { type: "array" },
    ...valueKind(
      (reply: readonly string[]) => reply.map(valueOfText),
      (value) => commands("RPUSH", itemsOf(value).map(textOfValue)),
    ),
  },
  set: {
    title: "An array with one item or more, in the order of the texts. The store keeps equal items one time",
    valueType: { type: "array" },
    ...valueKind(
      (reply: readonly string[]) => [...reply].sort(compareNames).map(valueOfText),
      (value) => commands("SADD", itemsOf(value).map(textOfValue)),
    ),
  },
  zset: {
    title: "An array of objects with a `member` and a `score`, in the order of the scores",
    valueType: { type: "array", items: { type: "object" } },
    ...valueKind(
      (reply: readonly string[]) => pairsOf(reply).map(([member, score]) => ({ member: valueOfText(member), score: Number(score) })),
      (value) => commands("ZADD", full(itemsOf(value).map(scoreOf)).flat()),
    ),
  },
  stream: {
    title: "An array of objects with an `id` and named `values`, in the order of the ids",
    valueType: { type: "array", items: { type: "object" } },
    ...valueKind(
      (reply: readonly (readonly [string, readonly string[]])[]) => reply.map(([id, words]) => ({ id, values: objectOf(words) })),
      (value) => {
        const entries = full(itemsOf(value).map(entryOf));
        // The server refuses an id that is not more than the id before it.
        const places = entries.map(([id]) => placeOf(id));
        return places.length > 0 && places.every((place, n) => place > (places[n - 1] ?? 0n)) ? entries.map(([id, words]) => ["XADD", id, ...words]) : undefined;
      },
    ),
  },
};
