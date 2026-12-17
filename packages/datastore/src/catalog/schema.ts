/**
 * The zod schemas of the data of the entry `/catalog`: the records of a catalog, and the typed changes. A schema checks
 * the form of one record or one change. The rules between two records are the checks C1 to C9.
 */

import * as z from "zod";
import type { SchemaChange } from "./change.js";
import { CARDINALITIES, DELETE_RULES, ID_PATTERNS, ONE_CARDINALITIES, SIDES, TABLE_KINDS, type Catalog } from "./records.js";

/** This function gives the schema of a name. A name is not empty. */
export const name = (what: string): z.ZodString => z.string().min(1).describe(what);

/** A JSON document whose form a different package checks. */
export const document = (what: string): z.ZodRecord<z.ZodString, z.ZodUnknown> => z.record(z.string(), z.unknown()).describe(what);

/** The fields that each record has. */
const COMMON = {
  dropped: z.literal(true).optional().describe("True after a drop. The record stays, so its id and its stored name are not given again"),
  by: z.string().optional().describe("The person who made the record"),
  at: z.string().optional().describe("The time when the person made the record, as an ISO 8601 text"),
  changed: z.strictObject({ by: z.string(), at: z.string() }).optional().describe("The last change of the record"),
};

const TableSchema = z.strictObject({
  id: z.string().regex(ID_PATTERNS.tables),
  name: name("The name that a person sees"),
  title: z.string(),
  kind: z.enum(TABLE_KINDS),
  stored: name("The name in the store. It never changes"),
  link: z.string().optional().describe("For a join table: the id of its link"),
  query: document("For a view: its query, with ids in the place of names").optional(),
  ...COMMON,
});

const ColumnSchema = z.strictObject({
  id: z.string().regex(ID_PATTERNS.columns),
  table: z.string().describe("The id of the table"),
  name: name("The name that a person sees"),
  stored: name("The key of the cells in the store. It never changes"),
  type: name("The type of the cells, for example text, ref or formula"),
  order: z.number().describe("The place of the column in its table"),
  required: z.boolean().optional(),
  link: z.string().optional().describe("For a ref column: the id of its link"),
  side: z.enum(SIDES).optional().describe("For a ref column: the side that it points to"),
  result: z.string().optional().describe("For a formula: the type of its result"),
  program: document("For a formula: its program, with ids in the place of names").optional(),
  ...COMMON,
});

const LinkSideSchema = z.strictObject({
  table: z.string().describe("The id of the table of this side"),
  name: name("The name that a row of this table gives to the other side").optional(),
});

const LinkSchema = z.strictObject({
  id: z.string().regex(ID_PATTERNS.links),
  cardinality: z.enum(CARDINALITIES),
  left: LinkSideSchema,
  right: LinkSideSchema,
  onDelete: z.enum(DELETE_RULES),
  ...COMMON,
});

/** The schema of a catalog: the form of each record, with no rule between two records. */
export const CatalogSchema: z.ZodType<Catalog> = z.strictObject({
  workspace: z.string(),
  tables: z.array(TableSchema),
  columns: z.array(ColumnSchema),
  links: z.array(LinkSchema),
}) as unknown as z.ZodType<Catalog>;

/** The person and the time of a change. */
const StampSchema = z.strictObject({ by: name("The person who makes the change"), at: name("The time of the change, as an ISO 8601 text") }).describe("The person and the time that the records keep");

/** This function gives the schema of one kind of change. Each kind can have a stamp. */
const change = <O extends SchemaChange["op"], F extends z.ZodRawShape>(op: O, fields: F) => z.strictObject({ op: z.literal(op), ...fields, stamp: StampSchema.optional() });

const tableId = z.string().regex(ID_PATTERNS.tables);
const columnId = z.string().regex(ID_PATTERNS.columns);
const linkId = z.string().regex(ID_PATTERNS.links);
const newName = name("The new name that a person sees");
const program = document("For a formula: its program, with ids in the place of names").optional();
const result = z.string().optional().describe("For a formula: the type of its result");
const query = document("The query, with ids in the place of names");
const sideName = name("The name that a row of this table gives to the other side");
const newColumn = z.strictObject({ id: columnId, name: newName });
const manySide = z.strictObject({ table: tableId, name: sideName, column: newColumn });

/** The schema of one typed change of a catalog. */
export const SchemaChangeSchema: z.ZodType<SchemaChange> = z.discriminatedUnion("op", [
  change("add-table", { id: tableId, name: newName, title: z.string() }),
  change("rename-table", { table: tableId, name: newName, title: z.string().optional() }),
  change("drop-table", { table: tableId }),
  change("add-view", { id: tableId, name: newName, title: z.string(), query, kept: z.boolean().optional().describe("True when the store keeps the rows of the view") }),
  change("set-view", { view: tableId, query: query.optional(), kept: z.boolean().optional() }),
  change("add-column", { id: columnId, table: tableId, name: newName, type: name("The type of the cells"), required: z.boolean().optional(), order: z.number().optional(), result, program }),
  change("rename-column", { column: columnId, name: newName }),
  change("set-column", { column: columnId, type: name("The type of the cells").optional(), required: z.boolean().optional(), result, program }),
  change("move-column", { column: columnId, order: z.number().describe("The new place of the column in its table") }),
  change("drop-column", { column: columnId }),
  change("add-link", {
    id: linkId,
    cardinality: z.enum(ONE_CARDINALITIES),
    left: z.strictObject({ table: tableId, name: sideName }),
    right: z.strictObject({ table: tableId, column: newColumn }),
    onDelete: z.enum(DELETE_RULES),
  }),
  change("add-many-link", { id: linkId, join: z.strictObject({ id: tableId, name: newName, title: z.string().optional() }), left: manySide, right: manySide, onDelete: z.enum(DELETE_RULES) }),
  change("rename-end", { link: linkId, side: z.enum(SIDES), name: newName }),
  change("set-link", { link: linkId, cardinality: z.enum(ONE_CARDINALITIES).optional(), onDelete: z.enum(DELETE_RULES).optional() }),
  change("drop-link", { link: linkId }),
  change("restore", { record: z.union([tableId, columnId, linkId]).describe("The id of the dropped table, column or link"), parts: z.array(z.union([tableId, columnId])).describe("The ids of the dropped parts that come back with it") }),
  z.strictObject({ op: z.literal("set-records"), tables: z.array(TableSchema).optional(), columns: z.array(ColumnSchema).optional(), links: z.array(LinkSchema).optional() }),
]) as unknown as z.ZodType<SchemaChange>;
