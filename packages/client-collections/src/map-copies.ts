/**
 * The functions that make a map from the collection of a handle. A map of the home gives records with a key and a value, and
 * its functions `hashMap`, `linkedHashMap` and `treeMap` read pairs only. Thus a copy of a map needs this file.
 */

import { hashMap, linkedHashMap, treeMap } from "@mark1russell7/collections";
import { InvocationError } from "@procedures/client/browser";

/** The pair of an entry: a pair stays as it is, and a record of a map becomes a pair. */
function pairOf<K, V>(name: string, entry: unknown): [K, V] {
  if (Array.isArray(entry) && entry.length === 2) return entry as [K, V];
  if (typeof entry === "object" && entry !== null && "key" in entry && "value" in entry) return [entry.key as K, entry.value as V];
  throw new InvocationError("VALIDATION_ERROR", "An entry is not a pair of a key and a value. Give a list of pairs or a map", ["collections", name]);
}

/** The input with pairs as its entries. The options of a map stay as they are. */
function pairs<K, V, Options extends object>(name: string, input: Options | Iterable<readonly [K, V]> | undefined): Options | [K, V][] | undefined {
  return input !== undefined && Symbol.iterator in input ? Array.from(input as Iterable<unknown>, (entry) => pairOf<K, V>(name, entry)) : (input as Options | undefined);
}

/** The functions of the home that make a map, by the names of the home. */
export const MAP_FUNCTIONS: {
  readonly hashMap: typeof hashMap;
  readonly linkedHashMap: typeof linkedHashMap;
  readonly treeMap: typeof treeMap;
} = {
  hashMap: (input) => hashMap(pairs("hashMap", input)),
  linkedHashMap: (input) => linkedHashMap(pairs("linkedHashMap", input)),
  treeMap: (input) => treeMap(pairs("treeMap", input)),
};
