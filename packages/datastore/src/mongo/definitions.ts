/**
 * The definitions of the MongoDB adapter: the collection of each table and of each document container, with its validator,
 * its indexes and its blocks. The document family gives the steps of a change, and this file gives each step to the server.
 */

import type { CreateCollectionOptions, Db, Document, IndexDescription } from "mongodb";
import { REF_TYPE, type Catalog } from "../catalog/records.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { schemaOf } from "../contract/schema.js";
import { documentForms, type DocumentForm } from "../document/form.js";
import { collectionOf, definitionSteps, DOCUMENT_INDEX_PREFIX, type BlockDefinition, type CollectionDefinition, type CollectionState, type DefinitionStep, type IndexDefinition } from "../document/steps.js";
import type { JsonSchema } from "../document/validator.js";

/** One unique index of a collection. */
export interface MongoUniqueIndex {
  /** The MongoDB collection: the prefix and the stored name of the table. */
  readonly collection: string;
  /** The name of the index. The adapter owns each index whose name starts with `ux:`. */
  readonly name: string;
  readonly key: Readonly<Record<string, 1>>;
  /** The filter of the documents in the index: each column of the index holds a cell of its type. */
  readonly partialFilterExpression: Readonly<Record<string, { readonly $type: MongoCellType }>>;
}

/** A type of a cell in a filter of MongoDB. */
export type MongoCellType = "string" | "number" | "bool";

/** The type of MongoDB of each type of a column that a unique index can hold. A list and a document are not one cell of an index. */
const CELL_TYPES: ReadonlyMap<string, MongoCellType> = new Map<string, MongoCellType>([
  ...["text", "link", "date", REF_TYPE].map((type): [string, MongoCellType] => [type, "string"]),
  ["number", "number"],
  ["yes-no", "bool"],
]);

/** The start of the name of each unique index of a table. */
const INDEX_PREFIX = "ux:";

/**
 * This function gives the unique indexes of a catalog: one for each key, each join table and each link from one to one.
 *
 * @throws DatastoreRefusal with the code `BAD_CATALOG` for a stored name of a column that a path of MongoDB cannot hold.
 *   A key over a column whose cells are lists or documents has the same code.
 */
export function mongoIndexes(catalog: Catalog, prefix = ""): MongoUniqueIndex[] {
  return [...schemaOf(catalog).byId.values()].flatMap((view) =>
    view.unique.map((set): MongoUniqueIndex => {
      const types = set.map(({ type }) => {
        const found = CELL_TYPES.get(type);
        if (found === undefined) throw new DatastoreRefusal("BAD_CATALOG", `A key has a column of the type ${type}. A unique index of MongoDB cannot hold a list or a document`);
        return found;
      });
      for (const { stored } of set) {
        if (stored.includes(".") || stored.startsWith("$")) throw new DatastoreRefusal("BAD_CATALOG", "The stored name of a unique column has a dot or starts with $, so a path of MongoDB cannot hold it");
      }
      const paths = set.map(({ stored }) => `values.${stored}`);
      return {
        collection: `${prefix}${view.record.stored}`,
        // The type is in the name, so a change of the type makes a new index.
        name: `${INDEX_PREFIX}${set.map(({ stored }, index) => (types[index] === "string" ? stored : `${stored}(${types[index]})`)).join(":")}`,
        key: Object.fromEntries(paths.map((path) => [path, 1 as const])),
        partialFilterExpression: Object.fromEntries(paths.map((path, index) => [path, { $type: types[index]! }])),
      };
    }),
  );
}

/** The fields that the adapter adds to each document of a container: the version, the end time and the time of the document. */
export const OWN_FIELDS = { id: "_id", version: "_version", ends: "_ends", at: "_at" } as const;

/** The field that a text index reads for the language of a document. No document has it, so each document has the words of no language. */
const NO_LANGUAGE = "_datastore_language";

/** The codes of MongoDB for a collection that is not there, and for a collection that a different program made at the same time. */
const NO_NAMESPACE = 26;
const NAMESPACE_EXISTS = 48;

const codeOf = (error: unknown): unknown => (error as { code?: unknown } | null | undefined)?.code;

/** The smallest size of a collection with a size limit. The server rounds a size up to a multiple of 256 bytes. */
const SMALLEST = 4096;
/** The longest time in seconds that the server takes for old documents. A longer time stays in the end time of each document only. */
const LONGEST = 1_000_000_000;

/** This function gives the numbers of the blocks as the server keeps them. The server then does not remove a document too early. */
function blocksOf(blocks: BlockDefinition): BlockDefinition {
  if (blocks.by === "size") return { ...blocks, bytes: Math.max(SMALLEST, Math.ceil(blocks.bytes / 256) * 256) };
  return blocks.seconds === undefined || blocks.seconds > LONGEST ? { by: "time" } : { by: "time", seconds: Math.ceil(blocks.seconds) };
}

/** This function gives the name of the collection of a document container. The names of a namespace start with its stored name. */
export const documentCollection = ({ namespace, stored }: Pick<DocumentForm, "namespace" | "stored">, prefix = ""): string => `${prefix}${namespace === undefined ? "" : `${namespace}.`}${stored}`;

/** This function gives the collections of a catalog: one for each table, and one for each live document container. */
export function mongoCollections(catalog: Catalog, prefix = ""): CollectionDefinition<MongoUniqueIndex | IndexDefinition>[] {
  const unique = mongoIndexes(catalog, prefix);
  const tables = [...new Set([...schemaOf(catalog).byId.values()].map(({ record }) => `${prefix}${record.stored}`))];
  return [
    ...tables.map((name) => ({ name, indexes: unique.filter(({ collection }) => collection === name) })),
    ...[...documentForms(catalog).values()].map((form) => {
      const made = collectionOf(form, documentCollection(form, prefix), Object.values(OWN_FIELDS));
      return made.blocks === undefined ? made : { ...made, blocks: blocksOf(made.blocks) };
    }),
  ];
}

/** This function gives an index in the form of the driver. */
function driverIndex(index: MongoUniqueIndex | IndexDefinition): IndexDescription {
  const { name } = index;
  if (!("kind" in index)) return { name, key: { ...index.key }, unique: true, partialFilterExpression: { ...index.partialFilterExpression } };
  // path-check: MongoDB writes the place of a nested field with dots, and no stored name has a dot.
  const paths = index.fields.map(({ path, type }) => ({ path: path.join("."), type }));
  const key = (value: 1 | "text"): Record<string, 1 | "text"> => Object.fromEntries(paths.map(({ path }) => [path, value]));
  switch (index.kind) {
    // A document with an empty value has no place in a unique index.
    case "key":
      return { name, key: key(1), unique: true, partialFilterExpression: Object.fromEntries(paths.map(({ path, type }) => [path, { $type: type === "boolean" ? "bool" : type === "string" ? "string" : "number" }])) };
    case "value":
      return { name, key: key(1) };
    case "text":
      return { name, key: key("text"), default_language: "none", language_override: NO_LANGUAGE };
    case "end":
      return { name, key: { [OWN_FIELDS.ends]: 1 }, expireAfterSeconds: 0 };
  }
}

/** This function gives the options of a new collection. */
const createOptions = (validator: JsonSchema | undefined, blocks: BlockDefinition | undefined): CreateCollectionOptions => ({
  ...(validator === undefined ? {} : { validator: { $jsonSchema: validator } }),
  ...(blocks?.by === "size" ? { capped: true, size: blocks.bytes, ...(blocks.records === undefined ? {} : { max: blocks.records }) } : {}),
  ...(blocks?.by === "time" ? { timeseries: { timeField: OWN_FIELDS.at }, ...(blocks.seconds === undefined ? {} : { expireAfterSeconds: blocks.seconds }) } : {}),
});

/** This function reads the blocks of a collection from its options. The server keeps no number of documents as 0 or less. */
function readBlocks({ capped, size, max, timeseries, expireAfterSeconds }: Document): BlockDefinition | undefined {
  if (capped === true) return { by: "size", bytes: Number(size), ...(Number(max) > 0 ? { records: Number(max) } : {}) };
  if (timeseries !== undefined) return { by: "time", ...(expireAfterSeconds === undefined ? {} : { seconds: Number(expireAfterSeconds) }) };
  return undefined;
}

/** This function reads the definitions of the wanted collections that are in the database. */
export async function readState(db: Db, want: readonly CollectionDefinition<{ readonly name: string }>[]): Promise<Map<string, CollectionState>> {
  const defined = want.filter(({ validator, blocks }) => validator !== undefined || blocks !== undefined).map(({ name }) => name);
  // The server gives the options of each collection when the call does not ask for the names only.
  const infos = defined.length === 0 ? [] : ((await db.listCollections({ name: { $in: defined } }, { nameOnly: false }).toArray()) as unknown as { readonly name: string; readonly options: Document }[]);
  const options = new Map(infos.map((info) => [info.name, info.options]));
  const state = new Map<string, CollectionState>();
  for (const { name } of want) {
    const indexes = await db
      .collection(name)
      .listIndexes()
      .toArray()
      .catch((error: unknown) => {
        if (codeOf(error) === NO_NAMESPACE) return undefined;
        throw error;
      });
    if (indexes === undefined) continue;
    const own = options.get(name) ?? {};
    const names = indexes.map((index) => String(index["name"])).filter((index) => index.startsWith(INDEX_PREFIX) || index.startsWith(DOCUMENT_INDEX_PREFIX));
    state.set(name, { validator: (own["validator"] as { $jsonSchema?: JsonSchema } | undefined)?.$jsonSchema, blocks: readBlocks(own), indexes: names });
  }
  return state;
}

/** This function gives one step to the server. */
async function run(db: Db, step: DefinitionStep<MongoUniqueIndex | IndexDefinition>): Promise<void> {
  const { collection } = step;
  switch (step.step) {
    case "make":
      await db.createCollection(collection, createOptions(step.validator, step.blocks));
      return;
    case "validate":
      await db.command({ collMod: collection, validator: { $jsonSchema: step.validator } });
      return;
    case "resize":
      // The value 0 and the word `off` take a limit away.
      await db.command({ collMod: collection, ...(step.blocks.by === "size" ? { cappedSize: step.blocks.bytes, cappedMax: step.blocks.records ?? 0 } : { expireAfterSeconds: step.blocks.seconds ?? "off" }) });
      return;
    case "drop-index":
      await db.collection(collection).dropIndex(step.name);
      return;
    case "make-indexes":
      await db.collection(collection).createIndexes(step.indexes.map(driverIndex));
  }
}

/** This function gives the wanted collections to the server: it reads the state, and it does each step that is not done. */
export async function followDefinitions(db: Db, want: readonly CollectionDefinition<MongoUniqueIndex | IndexDefinition>[]): Promise<void> {
  for (const step of definitionSteps(await readState(db, want), want)) {
    try {
      await run(db, step);
    } catch (error) {
      // A different program made the collection after the read. Its definitions can be different, so the steps start again.
      if (step.step === "make" && codeOf(error) === NAMESPACE_EXISTS) return followDefinitions(db, want);
      throw error;
    }
  }
}
