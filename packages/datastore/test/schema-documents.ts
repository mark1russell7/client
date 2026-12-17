/**
 * Random schema documents of one workspace. Some names are the same as a name that the move makes for a side of a link,
 * and some names are the names of fields of each JavaScript object.
 */

import fc from "fast-check";
import { CATALOG_PREFIX, DELETE_RULES } from "../src/catalog/records.js";
import type { SchemaDocument, SchemaField } from "../src/move/index.js";

export const WORKSPACE = "garden";

/** Names with each collision of the sides: a column with the name of a table, and a table with the name of a table and a column. */
const tableNames = fc.oneof({ weight: 4, arbitrary: fc.constantFrom("beds", "plants", "plants-by-bed", "Tasks", "tasks-by-owner", "constructor") }, { weight: 1, arbitrary: fc.string({ minLength: 1, maxLength: 8 }) });
const columnNames = fc.oneof({ weight: 4, arbitrary: fc.constantFrom("bed", "owner", "PLANTS", "beds", "tasks", "plants-by-bed", "__proto__", "toString") }, { weight: 1, arbitrary: fc.string({ minLength: 1, maxLength: 8 }) });
const lower = (name: string): string => name.toLowerCase();

const columnPlans = fc.record({
  name: columnNames,
  type: fc.constantFrom("text", "number", "date", "yes-no", "link", "ref", "ref", "formula"),
  required: fc.constantFrom(undefined, true, false),
  target: fc.nat(9),
  onDelete: fc.constantFrom(...DELETE_RULES),
  result: fc.constantFrom("text", "number"),
  reads: fc.array(fc.nat(9), { maxLength: 3 }),
  literal: fc.jsonValue({ maxDepth: 2 }),
});

const stamps = fc.record({ by: fc.string({ maxLength: 8 }), at: fc.string({ maxLength: 8 }) });

const tablePlans = fc.record({
  table: tableNames.filter((name) => !lower(name).startsWith(CATALOG_PREFIX)),
  title: fc.string({ maxLength: 12 }),
  made: stamps,
  changed: fc.option(stamps, { nil: undefined }),
  columns: fc.uniqueArray(columnPlans, { maxLength: 6, selector: ({ name }) => lower(name) }),
});

/** Random documents that the catalog can hold: each field of each form, links between the tables, and formulas. */
export const schemaDocuments: fc.Arbitrary<SchemaDocument[]> = fc.uniqueArray(tablePlans, { maxLength: 5, selector: ({ table }) => lower(table) }).map((tables) =>
  tables.map(({ table, title, made, changed, columns }) => ({
    kind: "table-schema",
    table,
    title,
    workspace: WORKSPACE,
    fields: columns.map(({ name, type, required, target, onDelete, result, reads, literal }): SchemaField => {
      const refs = reads.map((n) => ({ tag: "ref", path: [(columns[n % columns.length] as { name: string }).name] }));
      // A required cell cannot become empty, so the rule "clear" has no required field.
      const rule = required === undefined || (type === "ref" && onDelete === "clear") ? {} : { required };
      if (type === "ref") return { name, type, ...rule, table: (tables[target % tables.length] as { table: string }).table, onDelete };
      // A literal can have the form of a node that reads a column.
      if (type === "formula") return { name, type, ...rule, result, program: { tag: "app", op: "sum", args: [{ tag: "lit", value: { tag: "ref", path: [name] } }, { tag: "lit", value: literal }, ...refs] } };
      return { name, type, ...rule };
    }),
    ...made,
    ...(changed === undefined ? {} : { changed }),
  })),
);

/** Two documents with a value in each field of each form. */
export const FULL_DOCUMENTS: readonly SchemaDocument[] = [
  {
    kind: "table-schema",
    table: "beds",
    title: "Beds",
    workspace: WORKSPACE,
    fields: [
      { name: "label", type: "text", required: true },
      { name: "width", type: "number", required: false },
      { name: "length", type: "number" },
      { name: "area", type: "formula", required: false, result: "number", program: { tag: "app", op: "multiply", args: [{ tag: "ref", path: ["width"] }, { tag: "ref", path: ["length"] }] } },
    ],
    by: "ada",
    at: "2026-01-02T03:04:05Z",
    changed: { by: "grace", at: "2026-02-03T04:05:06Z" },
  },
  {
    kind: "table-schema",
    table: "plants",
    title: "Plants",
    workspace: WORKSPACE,
    fields: [
      { name: "name", type: "text", required: true },
      { name: "bed", type: "ref", required: true, table: "beds", onDelete: "cascade" },
      { name: "parent", type: "ref", table: "plants", onDelete: "clear" },
    ],
    by: "ada",
    at: "2026-01-02T03:04:05Z",
  },
];
