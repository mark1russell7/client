/**
 * The checks C1 to C9 of a catalog, as plain functions. Each problem names its rule, its record and the path of the bad field.
 *
 * The checks read records of the correct form. They do not check the form: the input schema of the procedure does that.
 */

import type { Path } from "@mark1russell7/optional/read";
import { pointerText } from "@mark1russell7/optional/schema";
import { programReads, queryReads, type Read } from "./reads.js";
import { FORMULA_TYPE, REF_TYPE, SIDES, isLive, type Catalog, type CatalogRecord, type ColumnRecord, type LinkRecord, type Side, type TableRecord } from "./records.js";

/** The rules of a catalog, in the order of the checks: the text tells what each rule holds. */
export const CATALOG_RULES = {
  C1: "Each id is in the catalog one time.",
  C2: "A live name is in its table one time, with the names of the link sides.",
  C3: "A stored name is given one time, also after a drop.",
  C4: "The table of each live column is live.",
  C5: "A ref column names a live link and its side. No other column does.",
  C6: "Each side of a live link names a live table.",
  C7: "A link has the correct number of ref columns, join tables and side names.",
  C8: "The delete rule agrees with the cardinality and with a required column.",
  C9: "A view and a formula read only live ids.",
} as const;

/** The id of a rule of a catalog. */
export type CatalogRule = keyof typeof CATALOG_RULES;

/** One problem of a catalog. */
export interface CatalogProblem {
  /** The rule that the catalog breaks. */
  readonly rule: CatalogRule;
  /** The id of the record with the problem. */
  readonly record: string;
  /** The path of the bad field from the root of the catalog, for example `["columns", 3, "name"]`. */
  readonly path: Path;
  /** The path as a JSON Pointer, for example `/columns/3/name`. */
  readonly pointer: string;
  /** The problem in words. It can hold a name of a person's data. */
  readonly message: string;
}

/** The result of the checks of a catalog. */
export interface CatalogCheck {
  /** This field is `true` when the catalog has no problem. */
  readonly ok: boolean;
  /** The problems, in the order of the rules. */
  readonly problems: readonly CatalogProblem[];
}

/** A problem before the check adds its rule and its pointer. */
type Found = Pick<CatalogProblem, "record" | "path" | "message">;

/** A record with its path in the catalog. */
interface Placed<T extends CatalogRecord> {
  readonly record: T;
  readonly path: Path;
}

/** The records of a catalog, as the checks read them. */
interface Index {
  readonly tables: readonly Placed<TableRecord>[];
  readonly columns: readonly Placed<ColumnRecord>[];
  readonly links: readonly Placed<LinkRecord>[];
  /** The live records of each collection, by their ids. */
  readonly live: {
    readonly tables: ReadonlyMap<string, TableRecord>;
    readonly columns: ReadonlyMap<string, ColumnRecord>;
    readonly links: ReadonlyMap<string, LinkRecord>;
  };
  /** The live `ref` columns, by the id of the link. */
  readonly refs: ReadonlyMap<string, readonly Placed<ColumnRecord>[]>;
  /** The live join tables that name a link, by the id of the link. */
  readonly joins: ReadonlyMap<string, readonly Placed<TableRecord>[]>;
}

/** This function puts the items of a list into groups by a key. An item with no key is in no group. */
function groupsOf<T>(items: readonly T[], keyOf: (item: T) => string | undefined): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key === undefined) continue;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [item]);
    else group.push(item);
  }
  return groups;
}

/** This function gives the live records of a list. */
function liveOf<T extends CatalogRecord>(placed: readonly Placed<T>[]): Placed<T>[] {
  return placed.filter(({ record }) => isLive(record));
}

/** This function makes the index of a catalog. */
function indexOf(catalog: Catalog): Index {
  const place = <T extends CatalogRecord>(collection: string, records: readonly T[]): Placed<T>[] => records.map((record, index) => ({ record, path: [collection, index] }));
  const mapOf = <T extends CatalogRecord>(placed: readonly Placed<T>[]): Map<string, T> => new Map(liveOf(placed).map(({ record }) => [record.id, record]));
  const tables = place("tables", catalog.tables);
  const columns = place("columns", catalog.columns);
  const links = place("links", catalog.links);
  return {
    tables,
    columns,
    links,
    live: { tables: mapOf(tables), columns: mapOf(columns), links: mapOf(links) },
    refs: groupsOf(liveOf(columns), ({ record }) => (record.type === REF_TYPE ? record.link : undefined)),
    joins: groupsOf(liveOf(tables), ({ record }) => (record.kind === "join" ? record.link : undefined)),
  };
}

/** One use of a name: the record that has the name, the path of the name, and the name. */
interface NameUse {
  readonly record: string;
  readonly path: Path;
  readonly name: string;
}

/** This function gives a problem for each name that a name before it has. A capital letter makes no difference. */
function* repeated(uses: readonly NameUse[], message: (name: string) => string): Generator<Found> {
  for (const [, ...more] of groupsOf(uses, (use) => use.name.toLowerCase()).values()) {
    for (const { record, path, name } of more) yield { record, path, message: message(name) };
  }
}

/** C1: the ids of the three collections are different. */
function* uniqueIds({ tables, columns, links }: Index): Generator<Found> {
  for (const [id, [, ...more]] of groupsOf([...tables, ...columns, ...links], ({ record }) => record.id)) {
    for (const { path } of more) yield { record: id, path: [...path, "id"], message: `A record before this one has the id "${id}".` };
  }
}

/** C2: the live tables have different names. In each live table, the columns and the sides of the links have different names. */
function* uniqueNames({ tables, columns, links, live }: Index): Generator<Found> {
  const useOf = ({ record, path }: Placed<TableRecord | ColumnRecord>): NameUse => ({ record: record.id, path: [...path, "name"], name: record.name });
  yield* repeated(liveOf(tables).map(useOf), (name) => `Two live tables have the name "${name}".`);
  const inTables = [
    ...liveOf(columns).map((column) => ({ table: column.record.table, ...useOf(column) })),
    ...liveOf(links).flatMap(({ record, path }) =>
      SIDES.flatMap((side) => {
        const { table, name } = record[side];
        return name === undefined ? [] : [{ table, record: record.id, path: [...path, side, "name"], name }];
      }),
    ),
  ];
  for (const [table, uses] of groupsOf(inTables, (use) => use.table)) {
    if (live.tables.has(table)) yield* repeated(uses, (name) => `Two live columns or link sides of the table ${table} have the name "${name}".`);
  }
}

/** C3: the stored names are different, also the stored names of dropped records. */
function* uniqueStoredNames({ tables, columns }: Index): Generator<Found> {
  const useOf = ({ record, path }: Placed<TableRecord | ColumnRecord>): NameUse => ({ record: record.id, path: [...path, "stored"], name: record.stored });
  yield* repeated(tables.map(useOf), (name) => `Two tables have the stored name "${name}".`);
  for (const [table, inTable] of groupsOf(columns, ({ record }) => record.table)) {
    yield* repeated(inTable.map(useOf), (name) => `Two columns of the table ${table} have the stored name "${name}".`);
  }
}

/** C4: each live column is in a live table. */
function* liveTables({ columns, live }: Index): Generator<Found> {
  for (const { record, path } of liveOf(columns)) {
    if (!live.tables.has(record.table)) yield { record: record.id, path: [...path, "table"], message: `No live table has the id "${record.table}".` };
  }
}

/** C5: a `ref` column names a live link and its side, and no other column names a link or a side. */
function* refColumns({ columns, live }: Index): Generator<Found> {
  for (const { record, path } of liveOf(columns)) {
    const { id, type, link, side } = record;
    if (type === REF_TYPE) {
      if (link === undefined) yield { record: id, path, message: "A ref column names its link." };
      else if (!live.links.has(link)) yield { record: id, path: [...path, "link"], message: `No live link has the id "${link}".` };
      if (side === undefined) yield { record: id, path, message: "A ref column names the side that it points to." };
    } else {
      if (link !== undefined) yield { record: id, path: [...path, "link"], message: `A column of the type "${type}" names no link.` };
      if (side !== undefined) yield { record: id, path: [...path, "side"], message: `A column of the type "${type}" names no side.` };
    }
  }
}

/** C6: the two sides of each live link are live tables. A row of a view or of a join table has no place on a side. */
function* linkedTables({ links, live }: Index): Generator<Found> {
  for (const { record, path } of liveOf(links)) {
    for (const side of SIDES) {
      const { table } = record[side];
      const kind = live.tables.get(table)?.kind;
      if (kind === undefined) yield { record: record.id, path: [...path, side, "table"], message: `No live table has the id "${table}".` };
      else if (kind !== "table") yield { record: record.id, path: [...path, side, "table"], message: `A link joins two tables, and ${table} is of the kind "${kind}".` };
    }
  }
}

/** This function gives the problems of the columns of a link to one row: one `ref` column in the right table, which points to the left side. */
function* columnOfLink({ record, path }: Placed<LinkRecord>, refs: readonly Placed<ColumnRecord>[]): Generator<Found> {
  if (refs.length !== 1) yield { record: record.id, path, message: `A link of the cardinality ${record.cardinality} has one ref column, and this link has ${refs.length}.` };
  for (const { record: column, path: at } of refs) {
    if (column.table !== record.right.table) yield { record: column.id, path: [...at, "table"], message: `The ref column of the link ${record.id} is in its right table.` };
    if (column.side === "right") yield { record: column.id, path: [...at, "side"], message: `The ref column of the link ${record.id} points to the left side.` };
  }
}

/** This function gives the problems of the parts of a link from many to many: one join table with a required `ref` column for each side. */
function* partsOfManyLink({ record, path }: Placed<LinkRecord>, refs: readonly Placed<ColumnRecord>[], joins: readonly Placed<TableRecord>[]): Generator<Found> {
  if (joins.length !== 1) yield { record: record.id, path, message: `A link from many to many has one join table, and this link has ${joins.length}.` };
  for (const side of SIDES) {
    const count = refs.filter(({ record: column }) => column.side === side).length;
    if (count !== 1) yield { record: record.id, path, message: `A link from many to many has one ref column for the ${side} side, and this link has ${count}.` };
  }
  for (const { record: column, path: at } of refs) {
    if (joins.length === 1 && column.table !== joins[0]?.record.id) yield { record: column.id, path: [...at, "table"], message: `The ref columns of the link ${record.id} are in its join table.` };
    if (column.required !== true) yield { record: column.id, path: at, message: "A ref column of a join table is required." };
  }
}

/** This function tells if a side of a link has its name in the link. The right side of a link to one row has a column with the name. */
function hasSideName(link: LinkRecord, side: Side): boolean {
  return link.cardinality === "many-to-many" || side === "left";
}

/** C7: each live link has its `ref` columns, its join table and its side names, and each join table has a link from many to many. */
function* partsOfLinks({ tables, links, live, refs, joins }: Index): Generator<Found> {
  for (const link of liveOf(links)) {
    const { record, path } = link;
    const own = refs.get(record.id) ?? [];
    if (record.cardinality === "many-to-many") yield* partsOfManyLink(link, own, joins.get(record.id) ?? []);
    else yield* columnOfLink(link, own);
    for (const side of SIDES) {
      const named = record[side].name !== undefined;
      if (hasSideName(record, side) && !named) yield { record: record.id, path: [...path, side], message: `The ${side} side of this link has a name.` };
      if (!hasSideName(record, side) && named) yield { record: record.id, path: [...path, side, "name"], message: "The right side has its name in the ref column, not in the link." };
    }
  }
  for (const { record, path } of liveOf(tables)) {
    const { id, kind, link } = record;
    if (kind === "join" && link === undefined) yield { record: id, path, message: "A join table names the link that owns it." };
    else if (kind === "join" && live.links.get(link ?? "")?.cardinality !== "many-to-many") yield { record: id, path: [...path, "link"], message: `No live link from many to many has the id "${link}".` };
    else if (kind !== "join" && link !== undefined) yield { record: id, path: [...path, "link"], message: `A table of the kind "${kind}" names no link.` };
  }
}

/** C8: a link from many to many has no cascade, and a link with the rule `clear` has no required column. */
function* deleteRules({ links, refs }: Index): Generator<Found> {
  for (const { record, path } of liveOf(links)) {
    const at = [...path, "onDelete"];
    if (record.cardinality === "many-to-many") {
      if (record.onDelete === "cascade") yield { record: record.id, path: at, message: "A link from many to many deletes pairs, not rows. Use refuse or clear." };
    } else if (record.onDelete === "clear" && (refs.get(record.id) ?? []).some(({ record: column }) => column.required === true)) {
      yield { record: record.id, path: at, message: "A required column cannot be empty. Use refuse or cascade, or make the column optional." };
    }
  }
}

/** The words for a record of each collection. */
const RECORD_WORDS = { tables: "table", columns: "column", links: "link" } as const;

/** C9: each view has a query, each formula has a program, and the two read only live records. A formula reads the columns of its own table. */
function* liveReads({ tables, columns, live }: Index): Generator<Found> {
  const dead = (record: string, path: Path, { kind, id }: Read): Found => ({ record, path, message: `No live ${RECORD_WORDS[kind]} has the id "${id}".` });
  for (const { record, path } of liveOf(tables)) {
    const at = [...path, "query"];
    if (record.query === undefined) {
      if (record.kind === "view" || record.kind === "kept-view") yield { record: record.id, path, message: "A view has a query." };
      continue;
    }
    const reads = [...queryReads(record.query)];
    if (reads[0]?.path[0] !== "from") yield { record: record.id, path: at, message: "The query names no first table." };
    for (const read of reads) if (!live[read.kind].has(read.id)) yield dead(record.id, [...at, ...read.path], read);
  }
  for (const { record, path } of liveOf(columns)) {
    if (record.program === undefined) {
      if (record.type === FORMULA_TYPE) yield { record: record.id, path, message: "A formula has a program." };
      continue;
    }
    for (const read of programReads(record.program)) {
      const at = [...path, "program", ...read.path];
      const column = live.columns.get(read.id);
      if (column === undefined) yield dead(record.id, at, read);
      else if (column.table !== record.table) yield { record: record.id, path: at, message: `A formula reads the columns of its own table, and ${read.id} is in the table ${column.table}.` };
    }
  }
}

/** The check of each rule. */
const CHECKS: Readonly<Record<CatalogRule, (index: Index) => Iterable<Found>>> = {
  C1: uniqueIds,
  C2: uniqueNames,
  C3: uniqueStoredNames,
  C4: liveTables,
  C5: refColumns,
  C6: linkedTables,
  C7: partsOfLinks,
  C8: deleteRules,
  C9: liveReads,
};

/**
 * This function gives each problem of a catalog, in the order of the rules C1 to C9.
 *
 * A dropped record keeps its id and its stored name, so C1 and C3 read it. The other rules read only the live records.
 * One fault can break more than one rule. For example, a drop of a table alone breaks C4 for each of its columns.
 *
 * @param catalog - A catalog whose records have the correct form.
 */
export function checkCatalog(catalog: Catalog): CatalogCheck {
  const index = indexOf(catalog);
  const problems = Object.entries(CHECKS).flatMap(([rule, check]) =>
    Array.from(check(index), ({ record, path, message }): CatalogProblem => ({ rule: rule as CatalogRule, record, path, pointer: pointerText(path), message })),
  );
  return { ok: problems.length === 0, problems };
}
