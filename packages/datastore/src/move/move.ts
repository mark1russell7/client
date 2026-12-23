/**
 * The move between the schema documents and the catalog, as two plain functions. They read and write no store, so a call
 * of `catalogOfSchemas` is a dry run.
 *
 * - The move writes no row. The stored name of each record is the name in its document.
 * - An id comes from a hash of the workspace, the table and the column. Thus a second run gives the same ids.
 * - No field gets lost, in the two directions. A field with no place on the other side stops the move, and the refusal
 *   has its path.
 */

import { bindProgram, nameProgram, type QueryCatalog } from "@mark1russell7/coeval/query";
import { pointerText } from "@mark1russell7/optional/schema";
import type { Path } from "@mark1russell7/optional/read";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { checkCatalog, type CatalogRule } from "../catalog/check.js";
import { programReads } from "../catalog/reads.js";
import { CATALOG_PREFIX, FORMULA_TYPE, REF_TYPE, isLive, type Catalog, type CatalogRecord, type ColumnRecord, type DeleteRule, type LinkRecord, type TableRecord } from "../catalog/records.js";
import { SCHEMA_DOCUMENT_KIND, documentIssues, type SchemaDocument, type SchemaField } from "./documents.js";

/** The codes of a refusal of the move: the text tells what each code means. */
export const MOVE_CODES = {
  UNKNOWN_FIELD: "The document has a field with no place in the catalog.",
  BAD_FORM: "A field is missing, or its value has a wrong form.",
  OTHER_WORKSPACE: "The document is of a different workspace.",
  RESERVED_NAME: "The table has a name that is reserved for the catalog.",
  MISSING_TABLE: "A ref field points to a table with no document.",
  MISSING_COLUMN: "A formula reads a column that its table does not have.",
  BROKEN_RULE: "The catalog breaks one of its rules, C1 to C9 or S1 to S6.",
  NO_PLACE: "The schema documents have no place for a record or a field of the catalog.",
} as const;

/** The code of a refusal of the move. */
export type MoveCode = keyof typeof MOVE_CODES;

/** One reason why the move stops. */
export interface MoveRefusal {
  readonly code: MoveCode;
  /** The rule of the catalog, for `BROKEN_RULE`. */
  readonly rule?: CatalogRule;
  /** The path of the bad field from the root of the input: the list of documents, or the catalog. It is empty when the id of the workspace is bad. */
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

/** This function gives the catalog of one table as coeval reads it: the columns that a formula of the table can read. */
const tableCatalog = (table: string, name: string, columns: readonly Pick<ColumnRecord, "id" | "name" | "type">[]): QueryCatalog => ({
  tables: [{ id: table, name }],
  columns: columns.map((column) => ({ id: column.id, table, name: column.name, type: column.type })),
  links: [],
});

/** The words for an empty id of a workspace. */
const NO_WORKSPACE = "The id of the workspace is empty.";

/** This function tells if a name of a table is reserved for the catalog. */
const isReserved = (table: string): boolean => table.toLowerCase().startsWith(CATALOG_PREFIX);

/** This function makes the refusal of a reserved name of a table. */
const reservedRefusal = (path: Path, table: string): MoveRefusal => refusalOf("RESERVED_NAME", path, `The names that start with "${CATALOG_PREFIX}" are reserved. Give the table "${table}" a different name first.`);

/** This function gives the refusals of the form of a document. */
function formRefusals(document: unknown, at: number): MoveRefusal[] {
  return documentIssues(document).flatMap((issue) => {
    const path = [at, ...(issue.path as Path)];
    if (issue.code !== "unrecognized_keys") return [refusalOf("BAD_FORM", path, issue.message)];
    return issue.keys.map((key) => refusalOf("UNKNOWN_FIELD", [...path, key], `The catalog has no place for the field "${key}".`));
  });
}

/** The id of a table or of a column in the move. The names are the names in the documents. */
const tableIdOf = (workspace: string, table: string): string => idOf("tbl", workspace, table);
const columnIdOf = (workspace: string, table: string, column: string): string => idOf("col", workspace, table, column);

/** The id of the link of a `ref` field in the move. */
const linkIdOf = (workspace: string, table: string, column: string): string => idOf("lnk", workspace, table, column);

/** The names of a table and of its columns. */
interface TableNames {
  readonly table: string;
  readonly columns: readonly string[];
}

/** One `ref` field with its place: the id of its link, its table, its name and its target table. */
interface RefPlace {
  readonly id: string;
  readonly from: string;
  readonly column: string;
  readonly target: string;
}

/**
 * This function gives the names that the target tables give to the rows that point to them, by the id of the link.
 *
 * The first wish is the name of the table with the `ref` field. The second wish adds the name of the field. The id of the
 * link is the last one. The first free name is the result. A name is free when no column of the target and no other link
 * can have it. Thus the order of the documents does not change a name.
 */
function sideNames(tables: readonly TableNames[], refs: readonly RefPlace[]): Map<string, string> {
  const wishes = refs.map(({ id, from, column, target }) => ({ id, target, names: [from, `${from}-by-${column}`] }));
  const counts = new Map<string, number>();
  const keyOf = (table: string, name: string): string => JSON.stringify([table, name.toLowerCase()]);
  const uses = [...tables.flatMap(({ table, columns }) => columns.map((name) => keyOf(table, name))), ...wishes.flatMap(({ target, names }) => names.map((name) => keyOf(target, name)))];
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
  const refusals: MoveRefusal[] = workspace === "" ? [refusalOf("BAD_FORM", [], NO_WORKSPACE)] : [];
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
  const refs: (RefPlace & { readonly onDelete: DeleteRule })[] = [];
  // The place of each record in the documents, for the refusals of the rules.
  const places: Record<"tables" | "columns" | "links", Path[]> = { tables: [], columns: [], links: [] };
  for (const { at, document } of good) {
    const { table, title, fields, by, at: time, changed } = document;
    if (document.workspace !== workspace) refusals.push(refusalOf("OTHER_WORKSPACE", [at, "workspace"], `The table "${table}" is of the workspace "${document.workspace}", not of "${workspace}".`));
    if (isReserved(table)) refusals.push(reservedRefusal([at, "table"], table));
    const id = tableIdOf(workspace, table);
    const columnId = (name: string): string => columnIdOf(workspace, table, name);
    const names = new Set(fields.map(({ name }) => name));
    const own = tableCatalog(id, table, fields.map(({ name, type }) => ({ id: columnId(name), name, type })));
    tables.push({ id, name: table, title, kind: "table", stored: table, by, at: time, ...(changed === undefined ? {} : { changed }) });
    places.tables.push([at]);
    for (const [order, field] of fields.entries()) {
      const { name, type, required, table: target, onDelete, result, program } = field;
      const path = [at, "fields", order];
      const plain: ColumnRecord = { id: columnId(name), table: id, name, stored: name, type, order, ...(required === undefined ? {} : { required }) };
      places.columns.push(path);
      if (target !== undefined && onDelete !== undefined) {
        const link = linkIdOf(workspace, table, name);
        columns.push({ ...plain, link, side: "left" });
        if (made.has(target)) {
          refs.push({ id: link, from: table, column: name, target, onDelete });
          places.links.push(path);
        } else if (!known.has(target)) {
          refusals.push(refusalOf("MISSING_TABLE", [...path, "table"], `The field "${name}" points to the table "${target}", and no document has that table.`));
        }
      } else if (result !== undefined && program !== undefined) {
        const missing = [...programReads(program)].filter((read) => !names.has(read.id));
        for (const read of missing) refusals.push(refusalOf("MISSING_COLUMN", [...path, "program", ...read.path], `The formula "${name}" reads the column "${read.id}", and its table has no such column.`));
        const bound = bindProgram(program, id, own);
        // A missing column has its refusal. coeval also refuses a program with too many levels.
        if (!bound.ok && missing.length === 0) refusals.push(...bound.problems.map(({ problem }) => refusalOf("BAD_FORM", [...path, "program"], `The formula "${name}": ${problem}`)));
        columns.push({ ...plain, result, program: bound.ok ? (bound.program as Readonly<Record<string, unknown>>) : program });
      } else columns.push(plain);
    }
  }
  const back = sideNames(good.map(({ document: { table, fields } }) => ({ table, columns: fields.map(({ name }) => name) })), refs);
  const links = refs.map(({ id, from, target, onDelete }): LinkRecord => ({
    id,
    cardinality: "one-to-many",
    left: { table: tableIdOf(workspace, target), name: back.get(id) as string },
    right: { table: tableIdOf(workspace, from) },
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

/** The values of a catalog that the documents do not hold, because the move makes them again from the names. */
interface MadeAgain {
  /** The id of each record that has a place in the documents, by the record. */
  readonly ids: ReadonlyMap<CatalogRecord, string>;
  /** The place of each live column in its table, by the record. */
  readonly orders: ReadonlyMap<CatalogRecord, number>;
  /** The name of the left side of each link to one row, by the record. */
  readonly sides: ReadonlyMap<CatalogRecord, string>;
}

/**
 * This function gives the values that `catalogOfSchemas` makes for the records of a catalog. It uses the stored names, so a
 * record with a new name gives one refusal for its name, and no more for its id. A record that breaks a rule can have no value.
 */
function madeAgain({ workspace, tables, columns, links }: Catalog): MadeAgain {
  const ids = new Map<CatalogRecord, string>();
  const orders = new Map<CatalogRecord, number>();
  const sides = new Map<CatalogRecord, string>();
  const refColumns = new Map<string, readonly [from: string, column: string]>();
  const names: TableNames[] = [];
  const own = tables.filter((table) => isLive(table) && table.kind === "table");
  for (const table of own) {
    ids.set(table, tableIdOf(workspace, table.stored));
    const inTable = columnsOf(table.id, columns);
    for (const [order, column] of inTable.entries()) {
      ids.set(column, columnIdOf(workspace, table.stored, column.stored));
      orders.set(column, order);
      if (column.type === REF_TYPE && column.link !== undefined) refColumns.set(column.link, [table.stored, column.stored]);
    }
    names.push({ table: table.stored, columns: inTable.map(({ stored }) => stored) });
  }
  const storedNames = new Map(own.map(({ id, stored }) => [id, stored]));
  const refs = links.filter(isLive).flatMap((link) => {
    const [from, column] = refColumns.get(link.id) ?? [];
    const target = storedNames.get(link.left.table);
    if (from === undefined || column === undefined || target === undefined) return [];
    const id = linkIdOf(workspace, from, column);
    ids.set(link, id);
    return [{ link, id, from, column, target }];
  });
  const back = sideNames(names, refs);
  for (const { link, id } of refs) sides.set(link, back.get(id) as string);
  return { ids, orders, sides };
}

/** This function gives the live columns of a table in their order. */
const columnsOf = (table: string, columns: readonly ColumnRecord[]): ColumnRecord[] => columns.filter((column) => isLive(column) && column.table === table).sort((a, b) => a.order - b.order);

/** This function gives a refusal for each record and each field that has no place in the schema documents. */
function placeRefusals(catalog: Catalog): MoveRefusal[] {
  const { workspace, tables, columns, links } = catalog;
  const refusals: MoveRefusal[] = workspace === "" ? [refusalOf("BAD_FORM", ["workspace"], NO_WORKSPACE)] : [];
  const refuse = (path: Path, message: string): void => void refusals.push(refusalOf("NO_PLACE", path, message));
  const { ids, orders, sides } = madeAgain(catalog);
  /** This function refuses a dropped record, and then it tells that the record has no more fields to examine. */
  const isGone = (record: CatalogRecord, path: Path): boolean => {
    if (!isLive(record)) refuse([...path, "dropped"], `The record ${record.id} is dropped, and the schema documents have no place for a dropped record.`);
    return !isLive(record);
  };
  const refuseId = (record: CatalogRecord, path: Path): void => {
    const id = ids.get(record);
    if (id !== undefined && id !== record.id) refuse([...path, "id"], `The move gives the id ${id} to the record ${record.id}, and a schema document has no place for an id.`);
  };
  const refuseStamps = (record: CatalogRecord, path: Path): void => {
    for (const key of ["by", "at", "changed"] as const) if (record[key] !== undefined) refuse([...path, key], `The record ${record.id} has the field "${key}", and a schema document has it only for a table.`);
  };

  for (const [at, record] of tables.entries()) {
    const path = ["tables", at];
    if (isGone(record, path)) continue;
    if (record.kind !== "table") {
      refuse([...path, "kind"], `A schema document describes a table, not a table record of the kind "${record.kind}".`);
      continue;
    }
    if (isReserved(record.name)) refusals.push(reservedRefusal([...path, "name"], record.name));
    refuseId(record, path);
    if (record.query !== undefined) refuse([...path, "query"], `The table "${record.name}" has a query, and a schema document has no place for it.`);
    if (record.name !== record.stored) refuse([...path, "stored"], `The table "${record.name}" has the stored name "${record.stored}", and a schema document has one name.`);
    for (const key of ["by", "at"] as const) if (record[key] === undefined) refuse(path, `The table "${record.name}" has no field "${key}", and a schema document must have it.`);
  }
  for (const [at, record] of columns.entries()) {
    const path = ["columns", at];
    if (isGone(record, path)) continue;
    refuseId(record, path);
    refuseStamps(record, path);
    if (record.name !== record.stored) refuse([...path, "stored"], `The column "${record.name}" has the stored name "${record.stored}", and a schema document has one name.`);
    const order = orders.get(record);
    if (order !== undefined && order !== record.order) refuse([...path, "order"], `The column "${record.name}" has the order ${record.order}. Its place in the schema document gives it the order ${order}.`);
    const formula = record.type === FORMULA_TYPE;
    if (formula && record.result === undefined) refuse(path, `The formula "${record.name}" has no field "result", and a schema document must have it.`);
    for (const key of ["result", "program"] as const) {
      if (!formula && record[key] !== undefined) refuse([...path, key], `The column "${record.name}" is not a formula, and only a formula has the field "${key}" in a schema document.`);
    }
  }
  for (const [at, record] of links.entries()) {
    const path = ["links", at];
    if (isGone(record, path)) continue;
    if (record.cardinality !== "one-to-many") refuse([...path, "cardinality"], `A schema document has no link of the cardinality ${record.cardinality}.`);
    refuseId(record, path);
    refuseStamps(record, path);
    const side = sides.get(record);
    if (side !== undefined && side !== record.left.name) refuse([...path, "left", "name"], `The move gives the name "${side}" to the left side of the link ${record.id}, and a schema document has no place for a different name.`);
  }
  return refusals;
}

/**
 * This function gives the schema documents of a catalog. It is the inverse of `catalogOfSchemas`.
 *
 * `catalogOfSchemas` gives the same records again from the documents, or the move stops. A refusal names each record and each field
 * that the documents cannot hold:
 *
 * - a dropped record, a view, and a link that is not from one to many
 * - a name that is not the stored name
 * - the person, the time and the last change of a column or a link
 * - an id, an order or a name of the left side of a link that is not the one of `catalogOfSchemas`
 *
 * The documents do not keep the place of a record in its list, because the `id` is the identity of a record.
 *
 * @param catalog - A catalog whose records have the correct form.
 */
export function schemasOfCatalog(catalog: Catalog): SchemasOfCatalog {
  const refusals = [...checkCatalog(catalog).problems.map(({ rule, path, message }): MoveRefusal => ({ ...refusalOf("BROKEN_RULE", path, message), rule })), ...placeRefusals(catalog)];
  const tables = catalog.tables.filter(isLive);
  const columns = catalog.columns.filter(isLive);
  const links = new Map(catalog.links.filter(isLive).map((link) => [link.id, link]));
  // The names of a formula have a meaning only when each record has its place. The change of the names can add a refusal.
  const made = refusals.length === 0 ? documentsOf(catalog, tables, columns, links, refusals) : undefined;
  const ok = refusals.length === 0;
  const documents = ok ? made : undefined;
  const counts = { documents: documents?.length ?? 0, tables: tables.length, columns: columns.length, links: links.size, refusals: refusals.length };
  return { ok, counts, refusals, ...(documents === undefined ? {} : { documents }) };
}

/** This function makes the documents from live records with a place in them. A formula that coeval cannot name adds a refusal. */
function documentsOf({ workspace, columns: records }: Catalog, tables: readonly TableRecord[], columns: readonly ColumnRecord[], links: ReadonlyMap<string, LinkRecord>, refusals: MoveRefusal[]): SchemaDocument[] {
  const tableNames = new Map(tables.map(({ id, name }) => [id, name]));
  const namedProgram = (column: ColumnRecord): Record<string, unknown> => {
    const { table, name, program } = column;
    const named = nameProgram(program, table, tableCatalog(table, tableNames.get(table) as string, columnsOf(table, columns)));
    if (!named.ok) refusals.push(...named.problems.map(({ problem }) => refusalOf("BAD_FORM", ["columns", records.indexOf(column), "program"], `The formula "${name}": ${problem}`)));
    return (named.ok ? named.program : program) as Record<string, unknown>;
  };
  const schemaFieldOf = (column: ColumnRecord): SchemaField => {
    const { name, type, required, link, result } = column;
    const to = type === REF_TYPE ? links.get(link as string) : undefined;
    return {
      name,
      type,
      ...(required === undefined ? {} : { required }),
      ...(to === undefined ? {} : { table: tableNames.get(to.left.table) as string, onDelete: to.onDelete }),
      ...(type === FORMULA_TYPE ? { result: result as string, program: namedProgram(column) } : {}),
    };
  };
  return tables.map(({ id, name, title, by, at, changed }) => ({
    kind: SCHEMA_DOCUMENT_KIND,
    table: name,
    title,
    workspace,
    fields: columnsOf(id, columns).map(schemaFieldOf),
    by: by as string,
    at: at as string,
    ...(changed === undefined ? {} : { changed }),
  }));
}
