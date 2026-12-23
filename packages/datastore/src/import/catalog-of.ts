/**
 * The catalog records of a store that exists. The function changes no store: a caller reads the definitions, makes the
 * records, and then keeps them.
 *
 * - The id of a record comes from a hash of its place, so a second import gives the same ids.
 * - The stored name of a record is the name in the store, and its first name is the same.
 * - A container that the catalog has already keeps its records, also after a drop. The drift check names its differences.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import type { SchemaChange } from "../catalog/change.js";
import { REF_TYPE, type Catalog, type ColumnRecord, type LinkRecord, type TableRecord } from "../catalog/records.js";
import { folded } from "../catalog/placed.js";
import { isLive } from "../catalog/records.js";
import { recordsIn, type ContainerRecord, type FieldRecord, type IndexRecord, type KeyRecord, type ValueType } from "../catalog/shapes.js";
import { pathKey, pathsKey, pathWords, type FieldPath, type SeenTypes, type StoreContainerDefinition, type StoreDefinitions, type StoreField } from "./definitions.js";

/** A field that the reader inferred, for a page that asks a person. */
export interface InferredField {
  /** The id of its record. */
  readonly field: string;
  /** The id of the record of its container. */
  readonly container: string;
  readonly name: string;
  /** The count of the documents that have the field, and the count of the documents that the reader read. */
  readonly seen: number;
  readonly documents: number;
  /** The part of the documents that have the field, from 0 to 1. */
  readonly share: number;
  readonly types: SeenTypes;
}

/** A part of the store that the catalog does not have. */
export interface ImportNote {
  /** The stored name of the container. It is absent for a note of the full store. */
  readonly container?: string;
  readonly note: string;
}

/** The result of `importCatalog`. */
export interface ImportedCatalog {
  /** The catalog with the new records. It breaks no rule when the base breaks none. */
  readonly catalog: Catalog;
  /** The change that puts the new records into the base. It is empty when the store has no new container. */
  readonly changes: readonly SchemaChange[];
  readonly inferred: readonly InferredField[];
  readonly notes: readonly ImportNote[];
}

/** The options of `importCatalog`. */
export interface ImportOptions {
  /** The id of the workspace of the store. */
  readonly workspace: string;
  /** The catalog that gets the records. The default is an empty catalog of the workspace. */
  readonly base?: Catalog;
}

/** The prefix of the id of each record that an import makes. */
type Prefix = "tbl" | "col" | "lnk" | "ctr" | "fld" | "key" | "idx";

/** This function gives the first free name: the name, or the name with a number. */
function freeName(taken: Set<string>, name: string, same: (name: string) => string = folded): string {
  let found = name;
  for (let number = 2; taken.has(same(found)); number++) found = `${name} ${number}`;
  taken.add(same(found));
  return found;
}

/** This function gives the innermost type of a list. */
const itemOf = (value: ValueType): ValueType => (value.type === "array" ? itemOf(value.items ?? {}) : value);

/** This function gives the catalog records of the containers of a store that the base does not have. */
export function importCatalog(definitions: StoreDefinitions, { workspace, base = { workspace, tables: [], columns: [], links: [] } }: ImportOptions): ImportedCatalog {
  const idOf = (prefix: Prefix, ...place: readonly unknown[]): string => `${prefix}-${canonicalHash([workspace, definitions.system, prefix, ...place]).slice(0, 10)}`;
  const known = { table: new Set(base.tables.map(({ stored }) => stored)), document: new Set(recordsIn(base, "containers").map(({ stored }) => stored)) };
  // The tables and the containers with no namespace are in one place, so each name and each stored name is there one time.
  const together = [...base.tables, ...recordsIn(base, "containers").filter(({ namespace }) => namespace === undefined)];
  const names = new Set(together.filter((record) => isLive(record)).map(({ name }) => folded(name)));
  const storedNames = new Set(together.map(({ stored }) => folded(stored)));
  const tables: TableRecord[] = [];
  const columns: ColumnRecord[] = [];
  const links: LinkRecord[] = [];
  const containers: ContainerRecord[] = [];
  const fields: FieldRecord[] = [];
  const keys: KeyRecord[] = [];
  const indexes: IndexRecord[] = [];
  const inferred: InferredField[] = [];
  const notes: ImportNote[] = (definitions.notes ?? []).map((note) => ({ note }));

  const fresh = definitions.containers.filter(({ shape, stored }) => {
    if (known[shape].has(stored)) return false;
    const isFree = !storedNames.has(folded(stored));
    if (isFree) storedNames.add(folded(stored));
    else notes.push({ container: stored, note: "A different container has this stored name, and a capital letter makes no difference. The catalog does not have this one" });
    return isFree;
  });
  /** The new tables by their stored name in small letters, because SQL compares names in this way. */
  const targets = new Map(fresh.filter(({ shape }) => shape === "table").map(({ stored }) => [folded(stored), stored]));
  /** The names of each new table: its columns, and the names of its link sides. */
  const taken = new Map([...targets.values()].map((stored) => [stored, new Set<string>()]));
  /** The ids of the fields of each container that have a record. */
  const made = new Map<StoreContainerDefinition, Map<string, string>>();

  /** This function adds a line for a field with a share. */
  const addShare = (container: StoreContainerDefinition, holder: string, field: string, { path, seen, types }: StoreField): void => {
    if (seen === undefined || container.documents === undefined) return;
    inferred.push({ field, container: holder, name: pathWords(path), seen, documents: container.documents, share: container.documents === 0 ? 0 : seen / container.documents, types: types ?? {} });
  };

  /** This function adds a table with its columns. The links come later, when each table has its columns. */
  const addTable = (container: StoreContainerDefinition): string => {
    const { stored } = container;
    const table = idOf("tbl", stored);
    const own = taken.get(stored)!;
    const ids = new Map<string, string>();
    tables.push({ id: table, name: freeName(names, stored), title: stored, kind: "table", stored });
    container.fields.forEach((field, order) => {
      const column = field.path[0]!;
      const id = idOf("col", stored, column);
      const link = container.links.find((one) => one.field === column && targets.has(folded(one.table)));
      ids.set(pathKey(field.path), id);
      columns.push({
        id,
        table,
        name: freeName(own, column),
        stored: column,
        type: link === undefined ? field.type! : REF_TYPE,
        order,
        ...(field.required === true ? { required: true } : {}),
        ...(link === undefined ? {} : { link: idOf("lnk", stored, column), side: "left" as const }),
      });
      addShare(container, table, id, field);
    });
    made.set(container, ids);
    return table;
  };

  /** This function adds the links of a table. */
  const addLinks = (container: StoreContainerDefinition): void => {
    const { stored } = container;
    for (const { field, table, onDelete } of container.links) {
      const target = targets.get(folded(table));
      if (target === undefined) {
        notes.push({ container: stored, note: `The column ${field} points to the table ${table}, and the import has no such table. The column is not a link` });
        continue;
      }
      const isOne = container.keys.some((key) => pathsKey(key.fields) === pathsKey([[field]]));
      links.push({
        id: idOf("lnk", stored, field),
        cardinality: isOne ? "one-to-one" : "one-to-many",
        left: { table: idOf("tbl", target), name: freeName(taken.get(target)!, stored) },
        right: { table: idOf("tbl", stored) },
        onDelete,
      });
    }
  };

  /** This function adds a container of documents with its fields. */
  const addDocuments = (container: StoreContainerDefinition): string => {
    const { stored } = container;
    const id = idOf("ctr", stored);
    const ids = new Map<string, string>();
    const types = new Map(container.fields.map(({ path, value }) => [pathKey(path), value]));
    containers.push({ id, shape: "document", name: freeName(names, stored), title: stored, stored });
    container.fields.forEach((field, order) => {
      const name = field.path.at(-1)!;
      const above = field.path.slice(0, -1);
      const parent = ids.get(pathKey(above));
      if (above.length > 0 && (parent === undefined || itemOf(types.get(pathKey(above))!).type !== "object")) {
        notes.push({ container: stored, note: `The field ${pathWords(field.path)} is in a field that is not an object in each document. The catalog does not have it` });
        return;
      }
      const own = idOf("fld", stored, ...field.path);
      ids.set(pathKey(field.path), own);
      fields.push({ id: own, container: id, ...(parent === undefined ? {} : { parent }), kind: "field", name, stored: name, value: field.value, order, ...(field.required === true ? { required: true } : {}) });
      addShare(container, id, own, field);
    });
    made.set(container, ids);
    return id;
  };

  /** This function adds the keys and the indexes of a container. */
  const addParts = (container: StoreContainerDefinition, holder: string): void => {
    const { stored } = container;
    const ids = made.get(container)!;
    const recordsOf = (paths: readonly FieldPath[], name: string): string[] | undefined => {
      const found = paths.map((path) => ids.get(pathKey(path)));
      if (found.every((one) => one !== undefined) && new Set(found).size === found.length) return found;
      notes.push({ container: stored, note: `${name} reads a field that the catalog does not have` });
      return undefined;
    };
    const keyNames = new Set<string>();
    for (const { name, fields: paths, primary } of container.keys) {
      const own = recordsOf(paths, `The key ${name}`);
      if (own !== undefined) keys.push({ id: idOf("key", stored, name, pathsKey(paths)), container: holder, name: freeName(keyNames, name), fields: own, ...(primary === true ? { primary } : {}) });
    }
    const indexNames = new Set<string>();
    for (const { name, fields: paths, kind } of container.indexes) {
      const own = recordsOf(paths, `The index ${name}`);
      if (own !== undefined) indexes.push({ id: idOf("idx", stored, name), container: holder, name: freeName(indexNames, name), fields: own, kind });
    }
  };

  const holders = fresh.map((container) => ({ container, holder: container.shape === "table" ? addTable(container) : addDocuments(container) }));
  for (const { container, holder } of holders) {
    if (container.shape === "table") addLinks(container);
    addParts(container, holder);
    notes.push(...(container.notes ?? []).map((note) => ({ container: container.stored, note })));
  }
  const added = { tables, columns, links, containers, fields, keys, indexes };
  return { catalog: withRecords(base, added), changes: fresh.length === 0 ? [] : [{ op: "set-records", ...onlyFilled(added) }], inferred, notes };
}

/** The new records of an import. */
type Added = Required<Pick<Catalog, "tables" | "columns" | "links" | "containers" | "fields" | "keys" | "indexes">>;

/** This function gives the collections that have a record. */
const onlyFilled = (added: Added): Partial<Added> => Object.fromEntries(Object.entries(added).filter(([, records]) => records.length > 0));

/** This function gives a catalog with new records. A collection with no record stays absent. */
function withRecords(base: Catalog, added: Added): Catalog {
  const lists = Object.entries(onlyFilled(added)).map(([collection, records]) => [collection, [...recordsIn(base, collection as keyof Added), ...records]]);
  return { ...base, ...Object.fromEntries(lists) };
}
