/**
 * The draft of a definition text: the tables that a person wants, with the place of each part in the text. Each language
 * has a reader that makes a draft. The rest of the code knows only the draft, so three texts can give the same changes.
 *
 * A draft holds the tables, the columns that hold data, and the links with one `ref` column. The other parts of a catalog
 * have no place in a text: the views, the formulas, the links from many to many and the records of the other shapes. A plan
 * does not change them.
 */

import { FORMULA_TYPE, REF_TYPE, isLive, type Catalog, type ColumnRecord, type DeleteRule, type LinkRecord, type TableRecord } from "../catalog/records.js";

/** A place in a text. The first line and the first column are 1. */
export interface TextPlace {
  readonly line: number;
  readonly column: number;
}

/** One problem of a text, with its place and the reason. */
export interface TextProblem extends TextPlace {
  readonly problem: string;
}

/** The link of a column of a draft. A part that is not there keeps the value of the link, or gets the default of a new link. */
export interface DraftLink {
  /** The name of the table that the column points to. */
  table: string;
  /** The name that a row of that table gives to the rows that point to it. */
  back?: string | undefined;
  /** True for a link from one to one. */
  one?: boolean | undefined;
  onDelete?: DeleteRule | undefined;
}

/** One column of a draft. */
export interface DraftColumn {
  /** The id of the column in the catalog. A new column has no id. */
  id?: string | undefined;
  name: string;
  /** The name before a rename, in a text that has no statement for a rename. */
  was?: string | undefined;
  type: string;
  required: boolean;
  link?: DraftLink | undefined;
  place: TextPlace;
}

/** One table of a draft. */
export interface DraftTable {
  id?: string | undefined;
  name: string;
  was?: string | undefined;
  title?: string | undefined;
  columns: DraftColumn[];
  place: TextPlace;
}

/** A draft that a reader made. */
export interface Draft {
  readonly tables: DraftTable[];
  readonly problems: TextProblem[];
  /** The place of the statement that dropped a record, by the id of the record. */
  readonly dropped?: ReadonlyMap<string, TextPlace>;
}

/** The first place of a text. */
export const START: TextPlace = { line: 1, column: 1 };

/** This function gives a function that gives the place of an offset in a text. */
export function placesOf(text: string): (offset: number) => TextPlace {
  const starts = [0, ...Array.from(text.matchAll(/\r\n|\n|\r/g), (end) => end.index + end[0].length)];
  return (offset) => {
    let [low, high] = [0, starts.length];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (starts[middle]! <= offset) low = middle;
      else high = middle;
    }
    return { line: low + 1, column: offset - starts[low]! + 1 };
  };
}

/** This function tells if a definition text can show a table. */
export const isTextTable = (table: TableRecord): boolean => isLive(table) && table.kind === "table";

/** This function tells if a definition text can show a column of a table that it shows. */
export const isTextColumn = (column: ColumnRecord): boolean => isLive(column) && column.type !== FORMULA_TYPE;

/** This function gives the live columns of a table that a text can show, in their order. */
export const textColumns = (catalog: Catalog, table: string): ColumnRecord[] => catalog.columns.filter((column) => column.table === table && isTextColumn(column)).sort((a, b) => a.order - b.order);

/** This function gives the live link of a `ref` column. */
export const linkOf = (catalog: Catalog, column: ColumnRecord): LinkRecord | undefined => (column.type === REF_TYPE ? catalog.links.find((link) => link.id === column.link && isLive(link)) : undefined);

/** This function gives the draft of a catalog. Each part has its id, and the first place of a text. */
export function draftOf(catalog: Catalog): DraftTable[] {
  return catalog.tables.filter(isTextTable).map(({ id, name, title }) => ({
    id,
    name,
    title,
    place: START,
    columns: textColumns(catalog, id).map((column): DraftColumn => {
      const link = linkOf(catalog, column);
      return {
        id: column.id,
        name: column.name,
        type: column.type,
        required: column.required === true,
        place: START,
        ...(link !== undefined && { link: { table: catalog.tables.find((table) => table.id === link.left.table)!.name, back: link.left.name, one: link.cardinality === "one-to-one", onDelete: link.onDelete } }),
      };
    }),
  }));
}

/** This function gives the names of the live records of a catalog that a text cannot show, for example `teams.members`. */
export function keptNames(catalog: Catalog): string[] {
  const shown = new Set(catalog.tables.filter(isTextTable).map(({ id }) => id));
  return [
    ...catalog.tables.filter((table) => isLive(table) && !shown.has(table.id)).map(({ name }) => name),
    ...catalog.columns.filter((column) => isLive(column) && shown.has(column.table) && !isTextColumn(column)).map((column) => `${catalog.tables.find(({ id }) => id === column.table)!.name}.${column.name}`),
  ];
}

type Named = Pick<DraftColumn, "id" | "name" | "was" | "place">;

/** This function gives each part of a text the id of its record: first by the name before a rename, then by the name. */
function match(parts: readonly Named[], records: readonly { readonly id: string; readonly name: string }[], what: string, problems: TextProblem[]): void {
  const byName = new Map(records.map(({ id, name }) => [name, id]));
  const free = (name: string): string | undefined => {
    const id = byName.get(name);
    byName.delete(name);
    return id;
  };
  for (const part of parts) if (part.was !== undefined) part.id = free(part.was);
  for (const part of parts) {
    part.id ??= free(part.name);
    if (part.id === undefined && part.was !== undefined) problems.push({ ...part.place, problem: `No ${what} has the name "${part.was}", so it cannot get the name "${part.name}"` });
  }
}

/** This function gives the ids of the catalog to the tables and the columns of a text that shows all of them. */
export function matchDraft(catalog: Catalog, tables: readonly DraftTable[], problems: TextProblem[]): void {
  match(tables, catalog.tables.filter(isTextTable), "table", problems);
  for (const { id, columns } of tables) match(columns, id === undefined ? [] : textColumns(catalog, id), "column", problems);
}

/** This function gives a problem for each name that comes two times. The problem is at the later place. */
function repeated(parts: readonly Named[], what: string, kept: ReadonlySet<string>, problems: TextProblem[]): void {
  const first = new Map<string, Named>();
  for (const part of [...parts].sort((a, b) => a.place.line - b.place.line || a.place.column - b.place.column)) {
    if (kept.has(part.name)) problems.push({ ...part.place, problem: `The name "${part.name}" is taken by a view, a formula or a join table. A text does not show these, and it does not change them` });
    else if (first.has(part.name)) problems.push({ ...part.place, problem: `The text has the ${what} "${part.name}" two times` });
    else first.set(part.name, part);
  }
}

/** This function gives the problems between the parts of a draft: a name that comes two times, and a link to no table. */
export function checkDraft(catalog: Catalog, tables: readonly DraftTable[], problems: TextProblem[]): void {
  repeated(tables, "table", new Set(catalog.tables.filter((table) => isLive(table) && !isTextTable(table)).map(({ name }) => name)), problems);
  const names = new Set(tables.map(({ name }) => name));
  for (const table of tables) {
    repeated(table.columns, "column", new Set(catalog.columns.filter((column) => column.table === table.id && isLive(column) && !isTextColumn(column)).map(({ name }) => name)), problems);
    for (const { name, link, place } of table.columns) {
      if (link !== undefined && !names.has(link.table)) problems.push({ ...place, problem: `The column "${name}" points to the table "${link.table}", and the text has no such table` });
    }
  }
}
