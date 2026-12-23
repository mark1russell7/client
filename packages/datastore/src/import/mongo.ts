/**
 * The entry `@procedures/datastore/import/mongo`: the reader of the definitions of a MongoDB database. A collection has no
 * schema, so the reader infers the fields from the documents. The indexes come from the server. It changes nothing.
 */

import type { Db, Document } from "mongodb";
import type { ValueType } from "../catalog/shapes.js";
import { CATALOG_PREFIX } from "../catalog/records.js";
import type { DefinitionsReader } from "./attach.js";
import { OTHER_TYPES, pathKey, type FieldPath, type StoreContainerDefinition, type StoreDefinitions, type StoreField, type StoreIndex, type StoreKey } from "./definitions.js";
import { inferFields, type InferredFields } from "./infer.js";

/** The documents that the reader reads of each collection at most. */
export const DOCUMENT_LIMIT = 10_000;

/** The options of the reader. */
export interface MongoReaderOptions {
  readonly database: Db;
  /** The start of the name of each collection that the reader reads. The definitions have the names with no prefix. */
  readonly prefix?: string;
  /**
   * The form of the documents. The default `documents` gives each collection as it is. The form `rows` is the form of the
   * adapter of this package: each document is a row, and its cells are in `values`.
   */
  readonly form?: "documents" | "rows";
  /** The most documents of each collection. The default is `DOCUMENT_LIMIT`. The newest documents by `_id` are first. */
  readonly documents?: number;
}

/** The types of the values of MongoDB that JSON does not have. */
const BSON: Readonly<Record<string, ValueType>> = {
  ObjectId: { type: "string", format: "objectid" },
  UUID: { type: "string", format: "uuid" },
  Binary: { type: "string", format: "byte" },
  Timestamp: { type: "string", format: "timestamp" },
  Decimal128: { type: "number" },
  Double: { type: "number" },
  Int32: { type: "number" },
  Long: { type: "number" },
};

/** This function gives the type of a value of MongoDB, and nothing for a value of JSON. */
export function bsonType(value: unknown): ValueType | undefined {
  if (value instanceof Date) return { type: "string", format: "date-time" };
  if (value instanceof RegExp) return { type: "string", format: "regex" };
  const name = (value as { _bsontype?: unknown } | null | undefined)?._bsontype;
  if (typeof name !== "string") return undefined;
  return Object.hasOwn(BSON, name) ? BSON[name]! : { type: "string", format: name.toLowerCase() };
}

/** The type of a column for each type of a value in a row of the adapter. */
const COLUMN_TYPES: Readonly<Record<string, Pick<StoreField, "type" | "holds">>> = {
  string: { type: "text", holds: ["link", "date", "ref", OTHER_TYPES] },
  number: { type: "number", holds: [OTHER_TYPES] },
  boolean: { type: "yes-no", holds: [OTHER_TYPES] },
};

/** This function tells if a filter of an index only keeps out the documents with no value. Then the index is a key of the catalog. */
function filtersOnlyEmpty(filter: Document): boolean {
  return Object.values(filter).every((test: unknown) => {
    const names = Object.keys((test ?? {}) as object);
    return names.length === 1 && (names[0] === "$type" || (names[0] === "$exists" && (test as { $exists: unknown }).$exists === true));
  });
}

/** This function gives the path of a field from its name in an index. */
// path-check: a field path of a MongoDB document, not a procedure path.
const indexPath = (name: string): FieldPath => name.split(".");

/** This function gives the keys and the indexes of a collection, with the words of the indexes that a catalog cannot hold. */
function partsOf(indexes: readonly Document[]): { readonly keys: StoreKey[]; readonly indexes: StoreIndex[]; readonly notes: string[] } {
  const parts = { keys: [] as StoreKey[], indexes: [] as StoreIndex[], notes: [] as string[] };
  for (const { name, key, unique, partialFilterExpression: filter, weights } of indexes as readonly (Document & { readonly name: string; readonly key: Document })[]) {
    if (name === "_id_") {
      parts.keys.push({ name: "primary", fields: [["_id"]], primary: true });
      continue;
    }
    if (weights !== undefined) {
      parts.indexes.push({ name, fields: Object.keys(weights as object).map(indexPath), kind: "text" });
      continue;
    }
    const isPlain = Object.entries(key).every(([path, order]) => typeof order === "number" && !path.includes("$**"));
    if (!isPlain || (filter !== undefined && !filtersOnlyEmpty(filter as Document))) {
      parts.notes.push(`The index ${name} has a filter or a kind that a catalog cannot hold`);
      continue;
    }
    const fields = Object.keys(key).map(indexPath);
    if (unique === true) parts.keys.push({ name, fields });
    else parts.indexes.push({ name, fields, kind: "value" });
  }
  return parts;
}

/** This function gives the fields of the indexes that no document has. The index tells that the field is a part of the collection. */
function indexedFields(inferred: InferredFields, parts: readonly { readonly fields: readonly FieldPath[] }[]): StoreField[] {
  const known = new Set(inferred.fields.map(({ path }) => pathKey(path)));
  const missing: StoreField[] = [];
  for (const path of parts.flatMap(({ fields }) => fields)) {
    for (let length = 1; length <= path.length; length++) {
      const part = path.slice(0, length);
      if (known.has(pathKey(part))) continue;
      known.add(pathKey(part));
      missing.push({ path: part, value: length < path.length ? { type: "object" } : {}, seen: 0, types: {} });
    }
  }
  return missing;
}

/** This function gives a collection of the adapter as a table: the cells of `values` are its columns. */
function asRows(container: StoreContainerDefinition): StoreContainerDefinition {
  const cell = (path: FieldPath): FieldPath => path.slice(1);
  const inCells = ({ fields }: StoreKey | StoreIndex): boolean => fields.every((path) => path.length === 2 && path[0] === "values");
  return {
    ...container,
    shape: "table",
    fields: container.fields
      .filter(({ path }) => path.length === 2 && path[0] === "values")
      .map((field) => ({ ...field, path: cell(field.path), ...(COLUMN_TYPES[field.value.type ?? ""] ?? { type: "json", holds: ["file", OTHER_TYPES] }) })),
    keys: container.keys.filter(inCells).map((key) => ({ ...key, fields: key.fields.map(cell) })),
    indexes: container.indexes.filter(inCells).map((index) => ({ ...index, fields: index.fields.map(cell) })),
  };
}

/** This function reads one collection. */
async function readCollection(database: Db, name: string, stored: string, limit: number): Promise<StoreContainerDefinition> {
  const collection = database.collection(name);
  const parts = partsOf(await collection.listIndexes().toArray());
  // One document more than the limit tells that the read is not complete.
  const documents = await collection.find({}).sort({ _id: -1 }).limit(limit + 1).toArray();
  const inferred = inferFields(documents.slice(0, limit), { typeOf: bsonType });
  const notes = [...parts.notes, ...inferred.notes];
  return {
    shape: "document",
    stored,
    declared: false,
    documents: inferred.documents,
    complete: documents.length <= limit,
    fields: [...inferred.fields, ...indexedFields(inferred, [...parts.keys, ...parts.indexes])],
    keys: parts.keys,
    indexes: parts.indexes,
    links: [],
    ...(notes.length > 0 ? { notes } : {}),
  };
}

/**
 * This function gives the reader of a MongoDB database. It does not read the collections of MongoDB, of the catalog and of
 * the change log of the adapter.
 */
export function mongoReader({ database, prefix = "", form = "documents", documents = DOCUMENT_LIMIT }: MongoReaderOptions): DefinitionsReader {
  return async (): Promise<StoreDefinitions> => {
    const list = await database.listCollections().toArray();
    const own = list.filter(({ name }) => name.startsWith(prefix) && !name.startsWith("system.") && !name.slice(prefix.length).startsWith(CATALOG_PREFIX));
    const open = own.filter(({ type }) => type === undefined || type === "collection").sort((a, b) => (a.name < b.name ? -1 : 1));
    const containers: StoreContainerDefinition[] = [];
    for (const { name } of open) {
      const container = await readCollection(database, name, name.slice(prefix.length), documents);
      // A collection of the adapter has documents with `values`. The collection of the counters does not.
      if (form === "documents") containers.push(container);
      else if (container.fields.some(({ path }) => path[0] === "values")) containers.push(asRows(container));
    }
    const notes = own.filter(({ type }) => type !== undefined && type !== "collection").map(({ name, type }) => `The ${type} ${name.slice(prefix.length)} is not in the definitions`);
    return { system: "mongodb", declared: false, containers, ...(notes.length > 0 ? { notes } : {}) };
  };
}
