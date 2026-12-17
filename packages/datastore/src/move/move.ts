/**
 * The move between the schema documents and the catalog, as two plain functions. They read and write no store, so a call
 * of `catalogOfSchemas` is a dry run.
 *
 * - The move writes no row. The stored name of each record is the name in its document.
 * - An id comes from a hash of the workspace, the table and the column. Thus a second run gives the same ids.
 * - No field gets lost. A field with no place in the catalog stops the move, and the refusal has its path.
 */

import { pointerText } from "@mark1russell7/optional/schema";
import type { Path } from "@mark1russell7/optional/read";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { checkCatalog, type CatalogRule } from "../catalog/check.js";
import { programReads, withReads } from "../catalog/reads.js";
import { CATALOG_PREFIX, FORMULA_TYPE, REF_TYPE, isLive, type Catalog, type ColumnRecord, type DeleteRule, type LinkRecord, type TableRecord } from "../catalog/records.js";
import { SCHEMA_DOCUMENT_KIND, documentIssues, type SchemaDocument, type SchemaField } from "./documents.js";

/** The codes of a refusal of the move: the text tells what each code means. */
export const MOVE_CODES = {
  UNKNOWN_FIELD: "The document has a field with no place in the catalog.",
  BAD_FORM: "A field is missing, or its value has a wrong form.",
  OTHER_WORKSPACE: "The document is of a different workspace.",
  RESERVED_NAME: "The table has a name that is reserved for the catalog.",
  MISSING_TABLE: "A ref field points to a table with no document.",
  MISSING_COLUMN: "A formula reads a column that its table does not have.",
  BROKEN_RULE: "The catalog breaks one of the rules C1 to C9.",
  NO_PLACE: "The schema documents have no place for a record of the catalog.",
} as const;

/** The code of a refusal of the move. */
export type MoveCode = keyof typeof MOVE_CODES;

/** One reason why the move stops. */
export interface MoveRefusal {
  readonly code: MoveCode;
  /** The rule of the catalog, for `BROKEN_RULE`. */
  readonly rule?: CatalogRule;
  /** The path of the bad field from the root of the input: the list of documents, or the catalog. */
  readonly path: Path;
  /** The path as a JSON Pointer, for example `/0/fields/2/table`. */
  readonly pointer: string;
  /** The reason in words. It can hold a name of a person's data. */
  readonly message: string;
}

/** The counts of a move. A document with a bad form adds no record to them. */
export interface MoveCounts {
  readonly documents: number;
  readonly tables: number;
  readonly columns: number;
  readonly links: number;
  readonly refusals: number;
}

/** The result of `catalogOfSchemas`. Only a move with no refusal has a catalog. */
export interface CatalogOfSchemas {
  readonly ok: boolean;
  readonly counts: MoveCounts;
  readonly refusals: readonly MoveRefusal[];
  readonly catalog?: Catalog;
}

/** The result of `schemasOfCatalog`. Only a move with no refusal has documents. */
export interface SchemasOfCatalog {
  readonly ok: boolean;
  readonly counts: MoveCounts;
  readonly refusals: readonly MoveRefusal[];
  readonly documents?: readonly SchemaDocument[];
}

/** The count of the ids of one prefix: ten digits of base 36. */
const ID_COUNT = 36n ** 10n;

/** This function gives the id of a record from its names. The same names always give the same id. */
function idOf(prefix: "tbl" | "col" | "lnk", ...names: readonly string[]): string {
  // The input "json" accepts each text, also a text with a lone surrogate.
  const tail = BigInt(`0x${canonicalHash(names, { form: "json" })}`) % ID_COUNT;
  return `${prefix}-${tail.toString(36).padStart(10, "0")}`;
}

/** This function makes a refusal. */
const refusalOf = (code: MoveCode, path: Path, message: string): MoveRefusal => ({ code, path, pointer: pointerText(path), message });

/** This function gives the refusals of the form of a document. */
function formRefusals(document: unknown, at: number): MoveRefusal[] {
  return documentIssues(document).flatMap((issue) => {
    const path = [at, ...(issue.path as Path)];
    if (issue.code !== "unrecognized_keys") return [refusalOf("BAD_FORM", path, issue.message)];
    return issue.keys.map((key) => refusalOf("UNKNOWN_FIELD", [...path, key], `The catalog has no place for the field "${key}".`));
  });
}

/** One `ref` field with its place: the link that the move makes from it. */
interface RefField {
  readonly id: string;
  readonly from: SchemaDocument;
  readonly column: string;
  readonly target: string;
  readonly onDelete: DeleteRule;
}

/**
 * This function gives the names that the target tables give to the rows that point to them, by the id of the link.
 *
 * The first wish is the name of the table with the `ref` field. The second wish adds the name of the field. The id of the
 * link is the last one. The first free name is the result. A name is free when no column of the target and no other link
 * can have it. Thus the order of the documents does not change a name.
 */
function sideNames(documents: readonly SchemaDocument[], refs: readonly RefField[]): Map<string, string> {
  const wishes = refs.map(({ id, from, column, target }) => ({ id, target, names: [from.table, `${from.table}-by-${column}`] }));
  const counts = new Map<string, number>();
  const keyOf = (table: string, name: string): string => JSON.stringify([table, name.toLowerCase()]);
  const uses = [...documents.flatMap(({ table, fields }) => fields.map(({ name }) => keyOf(table, name))), ...wishes.flatMap(({ target, names }) => names.map((name) => keyOf(target, name)))];
  for (const use of uses) counts.set(use, (counts.get(use) ?? 0) + 1);
  return new Map(wishes.map(({ id, target, names }) => [id, names.find((name) => counts.get(keyOf(target, name)) === 1) ?? id]));
}

/**
 * This function gives the catalog of the schema documents of one workspace, with the counts and each refusal.
 * `schemasOfCatalog` gives the same documents back.
 *
 * @param workspace - The id of the workspace. A document of a different workspace is refused.
 * @param documents - The documents as JSON data. The function checks their form.
 */
export function catalogOfSchemas(workspace: string, documents: readonly unknown[]): CatalogOfSchemas {
  const refusals: MoveRefusal[] = [];
  const good: { readonly at: number; readonly document: SchemaDocument }[] = [];
  for (const [at, document] of documents.entries()) {
    const problems = formRefusals(document, at);
    refusals.push(...problems);
    if (problems.length === 0) good.push({ at, document: document as SchemaDocument });
  }
  // A document with a bad form is there too. Thus a ref field that points to it gives no second refusal.
  const known = new Set(documents.map((document) => (document as { readonly table?: unknown } | null | undefined)?.table));

  const made = new Set(good.map(({ document }) => document.table));

  const tables: TableRecord[] = [];
  const columns: ColumnRecord[] = [];
  const refs: RefField[] = [];
  // The place of each record in the documents, for the refusals of the rules.
  const places: Record<"tables" | "columns" | "links", Path[]> = { tables: [], columns: [], links: [] };
  for (const { at, document } of good) {
    const { table, title, fields, by, at: time, changed } = document;
    if (document.workspace !== workspace) refusals.push(refusalOf("OTHER_WORKSPACE", [at, "workspace"], `The table "${table}" is of the workspace "${document.workspace}", not of "${workspace}".`));
    if (table.toLowerCase().startsWith(CATALOG_PREFIX)) refusals.push(refusalOf("RESERVED_NAME", [at, "table"], `The names that start with "${CATALOG_PREFIX}" are reserved. Give the table "${table}" a different name first.`));
    const id = idOf("tbl", workspace, table);
    const columnId = (name: string): string => idOf("col", workspace, table, name);
    const names = new Set(fields.map(({ name }) => name));
    tables.push({ id, name: table, title, kind: "table", stored: table, by, at: time, ...(changed === undefined ? {} : { changed }) });
    places.tables.push([at]);
    for (const [order, field] of fields.entries()) {
      const { name, type, required, table: target, onDelete, result, program } = field;
      const path = [at, "fields", order];
      const plain: ColumnRecord = { id: columnId(name), table: id, name, stored: name, type, order, ...(required === undefined ? {} : { required }) };
      places.columns.push(path);
      if (target !== undefined && onDelete !== undefined) {
        const link = idOf("lnk", workspace, table, name);
        columns.push({ ...plain, link, side: "left" });
        if (made.has(target)) {
          refs.push({ id: link, from: document, column: name, target, onDelete });
          places.links.push(path);
        } else if (!known.has(target)) {
          refusals.push(refusalOf("MISSING_TABLE", [...path, "table"], `The field "${name}" points to the table "${target}", and no document has that table.`));
        }
      } else if (result !== undefined && program !== undefined) {
        for (const read of programReads(program)) {
          if (!names.has(read.id)) refusals.push(refusalOf("MISSING_COLUMN", [...path, "program", ...read.path], `The formula "${name}" reads the column "${read.id}", and its table has no such column.`));
        }
        columns.push({ ...plain, result, program: withReads(program, columnId) });
      } else columns.push(plain);
    }
  }
  const back = sideNames(good.map(({ document }) => document), refs);
  const links = refs.map(({ id, from, target, onDelete }): LinkRecord => ({
    id,
    cardinality: "one-to-many",
    left: { table: idOf("tbl", workspace, target), name: back.get(id) as string },
    right: { table: idOf("tbl", workspace, from.table) },
    onDelete,
  }));

  const catalog: Catalog = { workspace, tables, columns, links };
  // The rules compare the records, so they have a meaning only when each document gave its records.
  if (refusals.length === 0) {
    for (const { rule, path: [collection, index], message } of checkCatalog(catalog).problems) {
      refusals.push({ ...refusalOf("BROKEN_RULE", places[collection as keyof typeof places][index as number] as Path, message), rule });
    }
  }
  const ok = refusals.length === 0;
  const counts = { documents: documents.length, tables: tables.length, columns: columns.length, links: links.length, refusals: refusals.length };
  return { ok, counts, refusals, ...(ok ? { catalog } : {}) };
}

/** This function gives a refusal for each live record that has no place in the schema documents. */
function placeRefusals({ tables, columns, links }: Catalog): MoveRefusal[] {
  const refusals: MoveRefusal[] = [];
  const refuse = (path: Path, message: string): void => void refusals.push(refusalOf("NO_PLACE", path, message));
  for (const [at, record] of tables.entries()) {
    if (!isLive(record)) continue;
    if (record.kind === "table" && record.query !== undefined) refuse(["tables", at, "query"], `The table "${record.name}" has a query, and a schema document has no place for it.`);
    if (record.kind !== "table") refuse(["tables", at, "kind"], `A schema document describes a table, not a table record of the kind "${record.kind}".`);
    if (record.name !== record.stored) refuse(["tables", at, "stored"], `The table "${record.name}" has the stored name "${record.stored}", and a schema document has one name.`);
    for (const key of ["by", "at"] as const) if (record[key] === undefined) refuse(["tables", at], `The table "${record.name}" has no field "${key}", and a schema document must have it.`);
  }
  for (const [at, record] of columns.entries()) {
    if (!isLive(record)) continue;
    if (record.name !== record.stored) refuse(["columns", at, "stored"], `The column "${record.name}" has the stored name "${record.stored}", and a schema document has one name.`);
    const formula = record.type === FORMULA_TYPE;
    if (formula && record.result === undefined) refuse(["columns", at], `The formula "${record.name}" has no field "result", and a schema document must have it.`);
    for (const key of ["result", "program"] as const) {
      if (!formula && record[key] !== undefined) refuse(["columns", at, key], `The column "${record.name}" is not a formula, and only a formula has the field "${key}" in a schema document.`);
    }
  }
  for (const [at, record] of links.entries()) {
    if (isLive(record) && record.cardinality !== "one-to-many") refuse(["links", at, "cardinality"], `A schema document has no link of the cardinality ${record.cardinality}.`);
  }
  return refusals;
}

/**
 * This function gives the schema documents of a catalog. It is the inverse of `catalogOfSchemas`.
 *
 * A dropped record is not in the documents. A live record that they cannot describe stops the move. Examples are a view, a
 * link from many to many, and a record whose name is not its stored name. The documents do not have the person and the time
 * of a column or a link. They also do not have the name of the left side of a link.
 *
 * @param catalog - A catalog whose records have the correct form.
 */
export function schemasOfCatalog(catalog: Catalog): SchemasOfCatalog {
  const refusals = [...checkCatalog(catalog).problems.map(({ rule, path, message }): MoveRefusal => ({ ...refusalOf("BROKEN_RULE", path, message), rule })), ...placeRefusals(catalog)];
  const tables = catalog.tables.filter(isLive);
  const columns = catalog.columns.filter(isLive);
  const links = new Map(catalog.links.filter(isLive).map((link) => [link.id, link]));
  const ok = refusals.length === 0;
  const documents = ok ? documentsOf(catalog.workspace, tables, columns, links) : undefined;
  const counts = { documents: documents?.length ?? 0, tables: tables.length, columns: columns.length, links: links.size, refusals: refusals.length };
  return { ok, counts, refusals, ...(documents === undefined ? {} : { documents }) };
}

/** This function makes the documents from live records with a place in them. */
function documentsOf(workspace: string, tables: readonly TableRecord[], columns: readonly ColumnRecord[], links: ReadonlyMap<string, LinkRecord>): SchemaDocument[] {
  const tableNames = new Map(tables.map(({ id, name }) => [id, name]));
  const columnNames = new Map(columns.map(({ id, name }) => [id, name]));
  const schemaFieldOf = ({ name, type, required, link, result, program }: ColumnRecord): SchemaField => {
    const to = type === REF_TYPE ? links.get(link as string) : undefined;
    return {
      name,
      type,
      ...(required === undefined ? {} : { required }),
      ...(to === undefined ? {} : { table: tableNames.get(to.left.table) as string, onDelete: to.onDelete }),
      ...(type === FORMULA_TYPE ? { result: result as string, program: withReads(program as Record<string, unknown>, (id) => columnNames.get(id) as string) } : {}),
    };
  };
  return tables.map(({ id, name, title, by, at, changed }) => ({
    kind: SCHEMA_DOCUMENT_KIND,
    table: name,
    title,
    workspace,
    fields: columns.filter(({ table }) => table === id).sort((a, b) => a.order - b.order).map(schemaFieldOf),
    by: by as string,
    at: at as string,
    ...(changed === undefined ? {} : { changed }),
  }));
}
