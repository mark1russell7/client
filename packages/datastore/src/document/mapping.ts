/**
 * The mapping between a container of documents and tables, as data.
 *
 * - An object with fields gives columns of the same table. A list gives a child table with the place of each item, or one JSON column.
 * - A field with no type, a list of lists and an object with free names give one JSON column.
 * - A person changes the choice of a field with `choices`. `documentMapping` then gives the new mapping.
 * - `mappingRecords` gives the tables, columns, links and keys for the catalog of a store with tables.
 * - `notes` has each case that the tables do not hold as a typed cell.
 *
 * An id and a stored name come from the ids of the container and its fields. Thus a rename of a person changes no table in the store.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { isLive, type Catalog, type ColumnRecord, type LinkRecord, type TableRecord } from "../catalog/records.js";
import { recordsIn, type FieldRecord, type KeyRecord, type ValueType } from "../catalog/shapes.js";
import { documentForms, type DocumentField } from "./form.js";

/** The format of a mapping. */
export const MAPPING_FORMAT = "document-mapping/1";

/** The choices of a field: one cell, one column for each field of an object, a child table for a list, or one JSON cell. */
export const MAPPING_CHOICES = ["column", "columns", "table", "json"] as const;

/** A choice of a field. */
export type MappingChoice = (typeof MAPPING_CHOICES)[number];

/** The type of a cell of a mapped column. */
export type MappedType = "text" | "number" | "yes-no" | "json";

/** One column of a field. */
export interface MappedColumn {
  readonly id: string;
  readonly name: string;
  readonly stored: string;
  /** The id of the field. For the value of a list, it is the field of the list. */
  readonly field: string;
  /** The stored names from the item of the table to the value. The value of a list has an empty path. */
  readonly path: readonly string[];
  readonly type: MappedType;
}

/** One table of a mapping: the table of the documents, or the child table of a list. */
export interface MappedTable {
  readonly id: string;
  readonly name: string;
  readonly stored: string;
  /** The id of the field of the list. The table of the documents has none. */
  readonly field?: string;
  /** The id of the table whose items have the list. */
  readonly parent?: string;
  /** The stored names from the item of the parent to the list. */
  readonly path: readonly string[];
  readonly columns: readonly MappedColumn[];
}

/** The cases that the tables do not hold as a typed cell. */
export const MAPPING_CASES = {
  "two-types": "The field has no type, so its values can have two types. A JSON cell keeps each value, and no query reads it.",
  "list-of-lists": "The items of the list are lists. A JSON cell keeps the list, and no query reads it.",
  "free-items": "The items of the list have no fields in the catalog. A JSON cell keeps the list, and no query reads it.",
  "free-names": "The object has no fields in the catalog. A JSON cell keeps it, and no query reads it.",
  "json-choice": "The choice of the field is json. One cell keeps the value with its nested fields, and no query of the tables reads it.",
  "no-value": "The type of the field is null, so it has no column. The cell of the rest keeps the value.",
  "dropped": "The field is dropped, so it has no column. The cell of the rest keeps an old value.",
  "rules": "The container has rules of its values. The tables do not have them. The check of the document before the write holds them.",
  "key": "A field of the key has no column in the table of the documents. The tables do not hold the key.",
  "end": "The container has a limit of time or size, or the order of the time. A table has none, so the store of the tables refuses the container.",
} as const;

/** A case that the tables do not hold as a typed cell. */
export type MappingCase = keyof typeof MAPPING_CASES;

/** One case of a mapping. */
export interface MappingNote {
  readonly case: MappingCase;
  /** The id of the field, the rule or the key. A note of the full container has none. */
  readonly record?: string;
}

/** The mapping of one container of documents. */
export interface DocumentMapping {
  readonly format: typeof MAPPING_FORMAT;
  /** The id of the container. */
  readonly container: string;
  /** The choice of each live field with a value, by the id of the field. */
  readonly choices: Readonly<Record<string, MappingChoice>>;
  /** The table of the documents first. The table of a parent is before the tables of its lists. */
  readonly tables: readonly MappedTable[];
  /** The keys of the container that the table of the documents holds, with the ids of their columns. */
  readonly keys: readonly { readonly id: string; readonly name: string; readonly columns: readonly string[] }[];
  readonly notes: readonly MappingNote[];
}

/** The mapping, or its problems in words. */
export type MappingAnswer = { readonly ok: true; readonly mapping: DocumentMapping } | { readonly ok: false; readonly problems: readonly string[] };

/** The own columns of the tables. A column of a field has a different stored name, because its name ends with a part of a hash. */
export const MAPPING_COLUMNS = {
  /** The hash of the document. A read finds the rows of two versions with it. */
  digest: "m_digest",
  /** The values that no other cell holds. */
  rest: "m_rest",
  /** The document of a row of a child table. */
  document: "m_document",
  /** The row of the outer list, for a list in a list. */
  parent: "m_parent",
  /** The place of the item in its list. The first place is 0. */
  place: "m_place",
} as const;

type OwnColumn = keyof typeof MAPPING_COLUMNS;

/** The names of the own columns for a person. */
export const OWN_NAMES: Readonly<Record<OwnColumn, string>> = { digest: "digest", rest: "rest", document: "document", parent: "parent", place: "place" };

/** This function gives an id with a prefix from the parts of a record. The same parts give the same id. */
const idOf = (prefix: "tbl" | "col" | "lnk", ...parts: readonly string[]): string => `${prefix}-${canonicalHash(parts).slice(0, 10)}`;

/** This function gives a name of small letters, digits and one sign between the words. The first step leaves no two signs in a row. */
const slug = (text: string, sign: "-" | "_"): string => text.toLowerCase().replace(/[^a-z0-9]+/g, () => sign).replace(/^[^a-z]+|[-_]$/g, "").slice(0, 28).replace(/[-_]$/, "");

/** This function gives a stored name: a part to read, and a part of the hash of the ids. */
const storedOf = (text: string, ...ids: readonly string[]): string => `${slug(text, "_") || "x"}_${canonicalHash(ids).slice(0, 8)}`;

/** This function gives names that are different from each name before. A second name gets a part of a hash. */
function namer(sign: "-" | "_", used: Iterable<string> = []): (text: string, id: string) => string {
  const names = new Set(used);
  return (text, id) => {
    const short = slug(text, sign) || "x";
    const name = names.has(short) ? `${short}${sign}${canonicalHash(id).slice(0, 8)}` : short;
    names.add(name);
    return name;
  };
}

const CELL_TYPES: Readonly<Partial<Record<NonNullable<ValueType["type"]>, MappedType>>> = { string: "text", number: "number", integer: "number", boolean: "yes-no" };

/** This function gives the type of the cell of a value, or nothing for a value with no typed cell. */
export const cellTypeOf = ({ type }: ValueType): MappedType | undefined => (type === undefined ? undefined : CELL_TYPES[type]);

/** This function gives the choices that a field can have, the default first, and the case of a field that can only be JSON. */
function choicesOf({ value, fields }: DocumentField): { readonly choices: readonly MappingChoice[]; readonly only?: MappingCase } {
  if (cellTypeOf(value) !== undefined) return { choices: ["column", "json"] };
  if (value.type === "object") return fields === undefined ? { choices: ["json"], only: "free-names" } : { choices: ["columns", "json"] };
  if (value.type !== "array") return { choices: ["json"], only: "two-types" };
  const { items = {} } = value;
  if (cellTypeOf(items) !== undefined || (items.type === "object" && fields !== undefined)) return { choices: ["table", "json"] };
  return { choices: ["json"], only: items.type === "array" ? "list-of-lists" : "free-items" };
}

/** A table while the function builds it. */
interface Building extends Omit<MappedTable, "columns"> {
  readonly columns: MappedColumn[];
  readonly nameOf: (text: string, id: string) => string;
}

/**
 * This function gives the mapping of a container of a good catalog.
 *
 * @param choices - The choice of each field that a person wants to change, by the id of the field. A field in a JSON cell keeps its choice for later.
 */
export function documentMapping(catalog: Catalog, container: string, choices: Readonly<Record<string, MappingChoice>> = {}): MappingAnswer {
  const form = documentForms(catalog).get(container);
  if (form === undefined) return { ok: false, problems: [`The catalog has no live container of documents ${container}`] };
  const records = new Map(recordsIn(catalog, "fields").map((field): [string, FieldRecord] => [field.id, field]));
  const problems: string[] = [];
  const chosen: Record<string, MappingChoice> = {};
  const notes: MappingNote[] = [];
  const tables: Building[] = [];
  const tableNames = namer("-", [...catalog.tables, ...recordsIn(catalog, "containers")].filter(isLive).map(({ name }) => name));

  const addTable = (text: string, from: Pick<MappedTable, "field" | "parent" | "path">): Building => {
    const parts = [container, from.field ?? ""];
    const own = from.field === undefined ? (["digest", "rest"] as const) : (["document", "parent", "place", "rest"] as const);
    const table: Building = { id: idOf("tbl", ...parts), name: tableNames(text, canonicalHash(parts)), stored: storedOf(text, ...parts), ...from, columns: [], nameOf: namer("_", own.map((one) => OWN_NAMES[one])) };
    tables.push(table);
    return table;
  };
  const addColumn = (table: Building, field: DocumentField, path: readonly string[], type: MappedType, text: string): void => {
    table.columns.push({ id: idOf("col", table.id, field.id), name: table.nameOf(text, field.id), stored: storedOf(path.at(-1) ?? "value", table.id, field.id), field: field.id, path, type });
  };

  /** This function records the choices of the fields in a JSON cell. They have no column, and a later mapping can use them. */
  const inJson = (level: readonly DocumentField[]): void => {
    for (const field of level) {
      if (field.dropped || field.value.type === "null") continue;
      chosen[field.id] = choiceOf(field);
      inJson(field.fields ?? []);
    }
  };
  const choiceOf = (field: DocumentField): MappingChoice => {
    const possible = choicesOf(field).choices;
    const choice = Object.hasOwn(choices, field.id) ? choices[field.id]! : possible[0]!;
    if (possible.includes(choice)) return choice;
    problems.push(`The field ${field.id} cannot have the choice ${choice}. It can have: ${possible.join(", ")}`);
    return possible[0]!;
  };

  /** This function adds the columns and the child tables of one level. `words` has the names of the outer objects of the table. */
  const addLevel = (table: Building, level: readonly DocumentField[], start: readonly string[], words: readonly string[]): void => {
    for (const field of level) {
      if (field.dropped || field.value.type === "null") {
        notes.push({ case: field.dropped ? "dropped" : "no-value", record: field.id });
        continue;
      }
      const choice = (chosen[field.id] = choiceOf(field));
      const path = [...start, field.stored];
      const names = [...words, records.get(field.id)!.name];
      const text = names.join(" ");
      if (choice === "json") {
        notes.push({ case: choicesOf(field).only ?? "json-choice", record: field.id });
        inJson(field.fields ?? []);
        addColumn(table, field, path, "json", text);
      } else if (choice === "columns") addLevel(table, field.fields!, path, names);
      else if (choice === "column") addColumn(table, field, path, cellTypeOf(field.value)!, text);
      else {
        const child = addTable(`${table.name} ${text}`, { field: field.id, parent: table.id, path });
        if (field.fields === undefined) addColumn(child, field, [], cellTypeOf(field.value.items!)!, "value");
        else addLevel(child, field.fields, [], []);
      }
    }
  };

  const root = addTable(`${recordsIn(catalog, "containers").find(({ id }) => id === container)!.name} rows`, { path: [] });
  addLevel(root, form.fields, [], []);
  for (const id of Object.keys(choices)) if (!Object.hasOwn(chosen, id)) problems.push(`The container ${container} has no live field ${id} with a value`);
  if (problems.length > 0) return { ok: false, problems };

  const columnOf = new Map(root.columns.filter(({ type }) => type !== "json").map((column) => [column.field, column.id]));
  const keyRecords = new Map(recordsIn(catalog, "keys").map((key): [string, KeyRecord] => [key.id, key]));
  const [held, open] = [form.keys.filter(({ fields }) => fields.every(({ id }) => columnOf.has(id))), form.keys.filter(({ fields }) => !fields.every(({ id }) => columnOf.has(id)))];
  if (form.sizeLimit !== undefined || form.timeField !== undefined || form.timeLimit !== undefined) notes.push({ case: "end" });
  return {
    ok: true,
    mapping: {
      format: MAPPING_FORMAT,
      container,
      choices: chosen,
      tables: tables.map(({ nameOf: _nameOf, ...table }) => table),
      keys: held.map(({ id, fields }) => ({ id, name: keyRecords.get(id)!.name, columns: fields.map((field) => columnOf.get(field.id)!) })),
      notes: [...notes, ...open.map(({ id }): MappingNote => ({ case: "key", record: id })), ...form.rules.map(({ id }): MappingNote => ({ case: "rules", record: id }))],
    },
  };
}

/** The records of a mapping, for the catalog of a store with tables. */
export interface MappingRecords {
  readonly tables: readonly TableRecord[];
  readonly columns: readonly ColumnRecord[];
  readonly links: readonly LinkRecord[];
  readonly keys: readonly KeyRecord[];
}

/** This function gives the id of an own column of a table. */
export const ownColumnId = (table: string, column: OwnColumn): string => idOf("col", table, MAPPING_COLUMNS[column]);

/** This function gives the records of the tables of a mapping. A delete of a document also deletes the rows of its lists. */
export function mappingRecords({ container, tables, keys }: DocumentMapping): MappingRecords {
  const root = tables[0]!;
  const links: LinkRecord[] = [];
  const columns = tables.flatMap((table): ColumnRecord[] => {
    let order = 0;
    const own = (column: OwnColumn, type: string, more: Partial<ColumnRecord> = {}): ColumnRecord => ({ id: ownColumnId(table.id, column), table: table.id, name: OWN_NAMES[column], stored: MAPPING_COLUMNS[column], type, order: order++, ...more });
    /** This function makes the column of the row that owns this row, with its link. */
    const owner = (column: "document" | "parent", left: MappedTable): ColumnRecord => {
      const link = idOf("lnk", table.id, column);
      links.push({ id: link, cardinality: "one-to-many", left: { table: left.id, name: `${column === "document" ? "rows" : "items"} of ${table.name}` }, right: { table: table.id }, onDelete: "cascade" });
      return own(column, "ref", { required: true, link, side: "left" });
    };
    const before =
      table.parent === undefined
        ? [own("digest", "text", { required: true })]
        : [owner("document", root), ...(table.parent === root.id ? [] : [owner("parent", tables.find(({ id }) => id === table.parent)!)]), own("place", "number", { required: true })];
    const fields = table.columns.map(({ id, name, stored, type }): ColumnRecord => ({ id, table: table.id, name, stored, type, order: order++ }));
    return [...before, ...fields, own("rest", "json")];
  });
  return {
    tables: tables.map(({ id, name, stored }) => ({ id, name, title: name, kind: "table", stored })),
    columns,
    links,
    keys: keys.map(({ id, name, columns: fields }) => ({ id: `key-${canonicalHash([container, id]).slice(0, 10)}`, container: root.id, name, fields })),
  };
}

/** This function gives a catalog with the tables of a mapping added to it. The new store or the change of a store takes it. */
export function withMappedTables(catalog: Catalog, mapping: DocumentMapping): Catalog {
  const { tables, columns, links, keys } = mappingRecords(mapping);
  return { ...catalog, tables: [...catalog.tables, ...tables], columns: [...catalog.columns, ...columns], links: [...catalog.links, ...links], keys: [...recordsIn(catalog, "keys"), ...keys] };
}
