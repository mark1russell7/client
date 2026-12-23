/**
 * A database of documents for the tests of the reader, with no server. It has the reads that the reader makes. The tests of
 * `mongo.server.test.ts` make the same checks on a real server.
 */

import type { Db, Document } from "mongodb";

/** One collection of the database: its documents, its indexes and its type. */
export interface FakeCollection {
  readonly documents?: readonly Document[];
  readonly indexes?: readonly Document[];
  readonly type?: string;
}

/** This function makes a database from its collections. The indexes have the index of `_id` first, as in MongoDB. */
export function documentsDatabase(collections: Readonly<Record<string, FakeCollection>>): Db {
  const cursor = (documents: readonly Document[]) => ({
    sort: () => cursor([...documents].reverse()),
    limit: (count: number) => cursor(documents.slice(0, count)),
    toArray: async () => documents,
  });
  return {
    listCollections: () => ({ toArray: async () => Object.entries(collections).map(([name, { type = "collection" }]) => ({ name, type })) }),
    collection: (name: string) => ({
      listIndexes: () => ({ toArray: async () => [{ name: "_id_", key: { _id: 1 } }, ...(collections[name]!.indexes ?? [])] }),
      find: () => cursor(collections[name]!.documents ?? []),
    }),
  } as unknown as Db;
}

/** The plants of the tests: documents of a person, with nested fields, a list of objects and a field with two types. */
export const PLANTS: readonly Document[] = [
  { _id: 1, name: "Rose", height: 60, place: { bed: "A", row: 3 }, care: [{ day: 1, water: true }, { day: 2 }] },
  { _id: 2, name: "Fern", height: "tall", place: { bed: "B" }, care: [] },
  { _id: 3, name: "Moss", planted: new Date(0), gone: null },
  { _id: 4, name: "Oak", height: 900, planted: new Date(1), tags: ["old", "big"] },
];

/** The indexes of the plants. A shell gives an index such a form. */
export const PLANT_INDEXES: readonly Document[] = [
  { name: "name_1", key: { name: 1 }, unique: true },
  { name: "place.bed_1_height_-1", key: { "place.bed": 1, height: -1 } },
  { name: "words", key: { _fts: "text", _ftsx: 1 }, weights: { name: 1 } },
];
