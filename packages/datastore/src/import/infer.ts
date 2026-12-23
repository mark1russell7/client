/**
 * The fields of documents with no schema. The function reads documents, and gives each field with the count of the
 * documents that have it and the types of its values. It keeps no value of a document.
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { ValueType } from "../catalog/shapes.js";
import { pathKey, type FieldPath, type SeenTypes, type StoreField } from "./definitions.js";

/** The most fields that the inference gives for one container. A document with free keys, for example dates, has no end of fields. */
export const FIELD_LIMIT = 500;

/** The most levels of nested fields. */
export const DEPTH_LIMIT = 8;

/** The options of `inferFields`. */
export interface InferOptions {
  /** This function gives the type of a value of a product, for example an id of MongoDB. It gives nothing for a value of JSON. */
  readonly typeOf?: (value: unknown) => ValueType | undefined;
}

/** The result of `inferFields`. */
export interface InferredFields {
  readonly fields: readonly StoreField[];
  /** The count of the documents. */
  readonly documents: number;
  readonly notes: readonly string[];
}

/** The counts of one field. */
interface Counts {
  readonly path: FieldPath;
  seen: number;
  /** The number of the last document that has the field. A list of objects can give a field many times in one document. */
  last: number;
  readonly types: Map<string, { value: ValueType; count: number; last: number }>;
}

/** This function gives the type of a value of JSON. */
function jsonType(value: unknown): ValueType {
  if (value === null || value === undefined) return { type: "null" };
  if (typeof value === "string") return { type: "string" };
  if (typeof value === "boolean") return { type: "boolean" };
  if (typeof value === "number" || typeof value === "bigint") return { type: "number" };
  return { type: "object" };
}

/** This function gives the one type of many types. An empty value changes nothing, and two different types give no type. */
export function joinTypes(types: readonly ValueType[]): ValueType {
  const [first, ...rest] = types.filter(({ type }) => type !== "null");
  if (first === undefined) return {};
  return rest.reduce<ValueType>((one, next) => {
    if (one.type !== next.type) return {};
    if (one.type === "array") {
      // An empty list tells nothing about its items.
      if (one.items === undefined || next.items === undefined) return one.items === undefined ? next : one;
      return { type: "array", items: joinTypes([one.items, next.items]) };
    }
    return one.format === next.format ? one : one.type === undefined ? {} : { type: one.type };
  }, first);
}

/** This function gives the words of a type, for example `array of object`. */
export function typeWords({ type, format, items }: ValueType): string {
  if (type === undefined) return "any";
  if (type === "array" && items !== undefined) return `array of ${typeWords(items)}`;
  return format === undefined ? type : `${type} (${format})`;
}

/** This function infers the fields of documents. The order of the fields is the order in which the documents show them. */
export function inferFields(documents: Iterable<Readonly<Record<string, unknown>>>, { typeOf }: InferOptions = {}): InferredFields {
  const found = new Map<string, Counts>();
  const notes = new Set<string>();
  let count = 0;

  /** This function reads one value, and gives its type. It counts the fields of an object, also in a list. */
  const read = (value: unknown, path: FieldPath): ValueType => {
    const own = typeOf?.(value);
    if (own !== undefined) return own;
    if (Array.isArray(value)) {
      const types = value.map((item) => read(item, path));
      return types.length === 0 ? { type: "array" } : { type: "array", items: joinTypes(types) };
    }
    if (isRecord(value)) readObject(value, path);
    return jsonType(value);
  };

  const readObject = (object: Readonly<Record<string, unknown>>, parent: FieldPath): void => {
    if (parent.length >= DEPTH_LIMIT) {
      notes.add(`The reader stops after ${DEPTH_LIMIT} levels of nested fields`);
      return;
    }
    for (const [key, value] of Object.entries(object)) {
      if (key === "") {
        notes.add("A field with an empty name is not in the catalog");
        continue;
      }
      const path = [...parent, key];
      const id = pathKey(path);
      if (!found.has(id) && found.size >= FIELD_LIMIT) {
        notes.add(`The reader stops after ${FIELD_LIMIT} fields`);
        continue;
      }
      const field = found.get(id) ?? { path, seen: 0, last: 0, types: new Map() };
      found.set(id, field);
      const type = read(value, path);
      if (field.last !== count) field.seen++;
      field.last = count;
      const words = typeWords(type);
      const known = field.types.get(words) ?? { value: type, count: 0, last: 0 };
      if (known.last !== count) known.count++;
      known.last = count;
      field.types.set(words, known);
    }
  };

  for (const document of documents) {
    count++;
    readObject(document, []);
  }
  return { fields: [...found.values()].map(seenFieldOf), documents: count, notes: [...notes] };
}

/** This function gives the field of its counts. */
function seenFieldOf({ path, seen, types }: Counts): StoreField {
  const all = [...types.values()];
  const seenTypes: SeenTypes = Object.fromEntries([...types].map(([words, { count }]) => [words, count]));
  return { path, value: joinTypes(all.map(({ value }) => value)), seen, types: seenTypes };
}
