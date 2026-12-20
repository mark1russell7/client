/**
 * Random catalogs near the ones that the move makes: the catalog of random schema documents, with some changes. Some
 * changes have a place in the documents, and some do not.
 */

import { bindProgram, nameProgram, type RespelledProgram } from "@mark1russell7/coeval/query";
import fc from "fast-check";
import * as z from "zod";
import type { Catalog, CatalogRecord } from "../src/catalog/records.js";
import { catalogOfSchemas } from "../src/move/index.js";
import { CatalogSchema } from "../src/types.js";
import { schemaDocuments, WORKSPACE } from "./schema-documents.js";

type Collection = "tables" | "columns" | "links";
type Values = Readonly<Record<string, unknown>>;
const COLLECTIONS = ["tables", "columns", "links"] as const;

/** Random catalogs that the move makes. */
const moved: fc.Arbitrary<Catalog> = schemaDocuments.map((documents) => catalogOfSchemas(WORKSPACE, documents).catalog as Catalog);

/** This function sets some fields of one record. A field with the value `undefined` goes away. */
const set = (catalog: Catalog, collection: Collection, at: number, fields: Values): Catalog => ({
  ...catalog,
  [collection]: (catalog[collection] as readonly CatalogRecord[]).map((record, index) => (index === at ? Object.fromEntries(Object.entries({ ...record, ...fields }).filter(([, value]) => value !== undefined)) : record)),
});

/** A change that the documents cannot hold: the new catalog, and the JSON Pointer of the field that gets lost. */
interface Loss {
  readonly name: string;
  readonly collection: Collection;
  readonly change: (catalog: Catalog, at: number) => readonly [catalog: Catalog, pointer: string];
}

/** A loss that sets one field of a record. `field` is the name of the lost field, and it can have two steps. */
const sets = (collection: Collection, field: string, fields: (record: Values) => Values, name = field): Loss => ({
  name: `${collection}: ${name}`,
  collection,
  change: (catalog, at) => [set(catalog, collection, at, fields(catalog[collection][at] as unknown as Values)), `/${collection}/${at}/${field}`],
});

/** A loss that gives a record a new id, also in each record that names it. */
const newId = (collection: Collection, fresh: string, names: (catalog: Catalog, swap: (id: string) => string) => Catalog): Loss => ({
  name: `${collection}: id`,
  collection,
  change: (catalog, at) => {
    const old = (catalog[collection][at] as CatalogRecord).id;
    return [set(names(catalog, (id) => (id === old ? fresh : id)), collection, at, { id: fresh }), `/${collection}/${at}/id`];
  },
});

/** This function gives the program of a good answer of coeval. */
const programOf = (answer: RespelledProgram): Values => {
  if (!answer.ok) throw new Error(JSON.stringify(answer.problems));
  return answer.program as Values;
};

/** This function gives a new id to a column in each program that reads it: coeval gives the names, then the new ids. */
const inPrograms = (catalog: Catalog, swap: (id: string) => string): Catalog => {
  const swapped = { ...catalog, columns: catalog.columns.map((column) => ({ ...column, id: swap(column.id) })) };
  return {
    ...catalog,
    columns: catalog.columns.map((column) => (column.program === undefined ? column : { ...column, program: programOf(bindProgram(programOf(nameProgram(column.program, column.table, catalog)), column.table, swapped)) })),
  };
};

/** A loss that adds a dropped record. */
const addsDropped = (collection: Collection, record: (catalog: Catalog) => Values): Loss => ({
  name: `${collection}: dropped`,
  collection,
  change: (catalog) => [{ ...catalog, [collection]: [...catalog[collection], { ...record(catalog), dropped: true }] }, `/${collection}/${catalog[collection].length}/dropped`],
});

const STAMP = { by: "ada", at: "2026-03-04T05:06:07Z" };
const longer = ({ name }: Values): Values => ({ name: `${name as string} (new)` });

/** Each way to put a value into a valid catalog that the schema documents have no place for. */
export const LOSSES: readonly Loss[] = [
  ...(["columns", "links"] as const).flatMap((collection) => [sets(collection, "by", () => ({ by: "ada" })), sets(collection, "at", () => ({ at: STAMP.at })), sets(collection, "changed", () => ({ changed: STAMP }))]),
  sets("links", "left/name", ({ left }) => ({ left: { ...(left as Values), ...longer(left as Values) } })),
  sets("columns", "order", ({ order }) => ({ order: (order as number) + 0.5 })),
  sets("tables", "stored", longer, "a new name"),
  sets("columns", "stored", longer, "a new name"),
  newId("tables", "tbl-new0000000", (catalog, swap) => ({
    ...catalog,
    columns: catalog.columns.map((column) => ({ ...column, table: swap(column.table) })),
    links: catalog.links.map((link) => ({ ...link, left: { ...link.left, table: swap(link.left.table) }, right: { table: swap(link.right.table) } })),
  })),
  newId("columns", "col-new0000000", inPrograms),
  newId("links", "lnk-new0000000", (catalog, swap) => ({ ...catalog, columns: catalog.columns.map((column) => (column.link === undefined ? column : { ...column, link: swap(column.link) })) })),
  addsDropped("tables", () => ({ id: "tbl-old0000000", name: "old", title: "Old", kind: "table", stored: "old (gone)", ...STAMP })),
  addsDropped("columns", ({ tables }) => ({ id: "col-old0000000", table: tables[0]?.id, name: "old", stored: "old (gone)", type: "text", order: 0 })),
  addsDropped("links", ({ tables }) => ({ id: "lnk-old0000000", cardinality: "one-to-many", left: { table: tables[0]?.id, name: "old" }, right: { table: tables[0]?.id }, onDelete: "refuse" })),
];

/** A valid catalog with some losses, and the pointer of each field that the documents cannot hold. */
export const lossyCatalogs: fc.Arbitrary<{ readonly catalog: Catalog; readonly lost: readonly string[]; readonly names: readonly string[] }> = fc
  .tuple(moved, fc.uniqueArray(fc.record({ loss: fc.constantFrom(...LOSSES), at: fc.nat(99) }), { minLength: 1, maxLength: 5, selector: ({ loss }) => loss.name }))
  .map(([start, plans]) => {
    let catalog = start;
    const lost: string[] = [];
    const names: string[] = [];
    for (const { loss, at } of plans) {
      // Only the records of the move change, not a dropped record that a loss added.
      const count = start[loss.collection].length;
      if (count === 0) continue;
      const [next, pointer] = loss.change(catalog, at % count);
      catalog = next;
      lost.push(pointer);
      names.push(loss.name);
    }
    return { catalog, lost, names };
  });

interface Form {
  readonly properties: Readonly<Record<string, { readonly items: Form }>>;
}
const FORM = z.toJSONSchema(CatalogSchema) as unknown as Form;

/** Each field of each record, from the schema of a catalog. Thus a new field of a record is here too. */
export const RECORD_FIELDS: readonly (readonly [collection: Collection, field: string])[] = COLLECTIONS.flatMap((collection) => Object.keys((FORM.properties[collection] as { items: Form }).items.properties).map((field) => [collection, field] as const));

/** Values for a field of a record. `undefined` removes the field. */
const values = fc.oneof(
  fc.constantFrom<unknown>(undefined, true, false, 0, 1, 2.5, "", "x", "beds", "Plants", "catalog-x", "text", "formula", "ref", "refuse", "cascade", "clear", "one-to-one", "many-to-many", "view", "left", "right", STAMP, { tag: "lit", value: 1 }),
  fc.string({ maxLength: 4 }),
);

/** One field of one record with a different value: the records before and after, and the place of the change. */
export interface Edited {
  readonly catalog: Catalog;
  /** The path of the record of each change. */
  readonly records: readonly string[];
}

/** Catalogs of the correct form with at most 3 random fields. A catalog can break a rule. */
export const editedCatalogs: fc.Arbitrary<Edited> = fc
  .tuple(moved, fc.array(fc.record({ field: fc.constantFrom(...RECORD_FIELDS), at: fc.nat(99), from: fc.nat(99), value: fc.option(values, { nil: null }) }), { maxLength: 3 }))
  .map(([start, edits]) => {
    let catalog = start;
    const records: string[] = [];
    for (const { field: [collection, field], at, from, value } of edits) {
      const { length } = catalog[collection];
      if (length === 0) continue;
      // A value comes from the list, or from the same field of a different record.
      const next = value === null ? (catalog[collection][from % length] as unknown as Values)[field] : value;
      const edited = set(catalog, collection, at % length, { [field]: next });
      if (!CatalogSchema.safeParse(edited).success) continue;
      catalog = edited;
      records.push(`/${collection}/${at % length}`);
    }
    return { catalog, records };
  });
