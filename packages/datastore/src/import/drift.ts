/**
 * The drift check: each difference between a catalog and the definitions of its store. A difference has the value of the
 * catalog and the value of the store, so a person can see which program changed the store.
 *
 * - A dropped record is not a difference, because a drop keeps the data in the store.
 * - A formula, a view and a rule are the work of the core, so the check does not read them.
 * - An inferred field shows only what the documents tell. A field with no document is not a difference.
 */

import { FORMULA_TYPE, isLive, REF_TYPE, type Catalog, type ColumnRecord, type DeleteRule } from "../catalog/records.js";
import { folded, groupsOf } from "../catalog/placed.js";
import { recordsIn, type FieldRecord, type ValueType } from "../catalog/shapes.js";
import type { CapabilityList } from "../contract/capabilities.js";
import { pathKey, pathsKey, pathWords, type FieldPath, type StoreContainerDefinition, type StoreDefinitions, type StoreField } from "./definitions.js";
import { typeWords } from "./infer.js";
import { holdsType } from "./sql-types.js";

/** The kinds of a difference: the store does not have the part, only the store has it, or the two have different values. */
export const DRIFT_KINDS = ["missing", "extra", "different"] as const;

/** The parts of a store that the check compares. */
export const DRIFT_PARTS = ["container", "field", "key", "index", "link"] as const;

/** One difference between a catalog and its store. */
export interface Drift {
  readonly kind: (typeof DRIFT_KINDS)[number];
  readonly part: (typeof DRIFT_PARTS)[number];
  /** The stored name of the container. */
  readonly container: string;
  /** The stored name of the part. For a key and an index, it is the names of the fields. */
  readonly name: string;
  /** The id of the record of the catalog. A part that only the store has has no record. */
  readonly record?: string;
  /** The property that is different: `type`, `required`, `delete rule` or `target`. */
  readonly property?: string;
  /** The value of the catalog in words, or `null` when the catalog does not have the part. */
  readonly catalog: string | null;
  /** The value of the store in words, or `null` when the store does not have the part. */
  readonly store: string | null;
}

/** The options of `driftOf`. */
export interface DriftOptions {
  /** The capability list of the store. With it, a key or a link that the core holds is not missing in the store. */
  readonly capabilities?: Pick<CapabilityList, "unique" | "keys">;
}

/** A field of a catalog with its path in the store. */
interface Known {
  readonly id: string;
  readonly path: FieldPath;
  readonly record: ColumnRecord | FieldRecord;
}

/** The parts of a container of the catalog that the check compares. */
interface Expected {
  readonly id: string;
  readonly shape: "table" | "document";
  readonly stored: string;
  readonly fields: readonly Known[];
  /** The paths of the dropped fields and of the formulas. A store can have them, and that is no difference. */
  readonly silent: ReadonlySet<string>;
}

/** This function gives the containers of a catalog whose shape a reader gives, with the paths of their fields. */
function expectedOf(catalog: Catalog): Expected[] {
  const tables = catalog.tables.filter((table) => isLive(table) && (table.kind === "table" || table.kind === "join"));
  const documents = recordsIn(catalog, "containers").filter((container) => isLive(container) && container.shape === "document");
  const columns = groupsOf(catalog.columns, ({ table }) => table);
  const fields = groupsOf(recordsIn(catalog, "fields"), ({ container }) => container);
  const byId = new Map(recordsIn(catalog, "fields").map((field) => [field.id, field]));
  const pathOf = (field: FieldRecord): FieldPath => [...(field.parent === undefined ? [] : pathOf(byId.get(field.parent)!)), field.stored];
  const isData = ({ record }: Known): boolean => isLive(record) && !("type" in record && record.type === FORMULA_TYPE);
  const split = (all: readonly Known[]) => ({ fields: all.filter(isData), silent: new Set(all.filter((field) => !isData(field)).map(({ path }) => pathKey(path))) });
  return [
    ...tables.map(({ id, stored }) => ({ id, shape: "table" as const, stored, ...split((columns.get(id) ?? []).map((record) => ({ id: record.id, path: [record.stored], record }))) })),
    ...documents.map(({ id, stored }) => ({ id, shape: "document" as const, stored, ...split((fields.get(id) ?? []).map((record) => ({ id: record.id, path: pathOf(record), record }))) })),
  ];
}

/** This function tells if documents can have a value type of a catalog. The format is an annotation. */
function permits(wanted: ValueType, seen: ValueType): boolean {
  if (wanted.type === undefined) return true;
  if (wanted.type === "array") return seen.type === "array" && (wanted.items === undefined || seen.items === undefined || permits(wanted.items, seen.items));
  return wanted.type === seen.type || (wanted.type === "number" && seen.type === "integer") || (wanted.type === "integer" && seen.type === "number");
}

/** This function gives the words of a type of a store: its own words, or the inferred types with their counts. */
function storeType({ declared, types, value }: StoreField): string {
  if (declared !== undefined) return declared === "" ? "no type" : declared;
  const counts = Object.entries(types ?? {}).filter(([words]) => words !== "null");
  return counts.length > 1 ? counts.map(([words, count]) => `${words} (${count})`).join(", ") : typeWords(value);
}

/** This function tells if the documents of an inferred field show no value. */
const hasNoValue = ({ types }: StoreField): boolean => types !== undefined && Object.keys(types).every((words) => words === "null");

/** This function gives the words of the part of the documents that have a field. */
const shareWords = (seen: number, documents: number): string => `in ${seen} of ${documents} documents`;

/**
 * This function gives each difference between a catalog and the definitions of its store. An empty list tells that the
 * two agree.
 */
export function driftOf(catalog: Catalog, definitions: StoreDefinitions, { capabilities }: DriftOptions = {}): Drift[] {
  const expected = expectedOf(catalog);
  const all = [...catalog.tables.filter(({ kind }) => kind === "table" || kind === "join").map(({ stored }) => `table ${stored}`), ...recordsIn(catalog, "containers").map(({ shape, stored }) => `${shape} ${stored}`)];
  const known = new Set(all);
  const inStore = new Map(definitions.containers.map((container) => [`${container.shape} ${container.stored}`, container]));
  const tableNames = new Map(catalog.tables.map(({ id, stored }) => [id, stored]));
  return [
    ...expected.flatMap((container) => {
      const found = inStore.get(`${container.shape} ${container.stored}`);
      if (found !== undefined) return containerDrift(catalog, container, found, tableNames, capabilities);
      // A store with no schema makes a container at its first write.
      return definitions.declared ? [{ kind: "missing" as const, part: "container" as const, container: container.stored, name: container.stored, record: container.id, catalog: container.shape, store: null }] : [];
    }),
    ...definitions.containers.filter(({ shape, stored }) => !known.has(`${shape} ${stored}`)).map(({ shape, stored }) => ({ kind: "extra" as const, part: "container" as const, container: stored, name: stored, catalog: null, store: shape })),
  ];
}

/** This function gives the differences of one container that the two have. */
function containerDrift(catalog: Catalog, expected: Expected, found: StoreContainerDefinition, tableNames: ReadonlyMap<string, string>, capabilities: DriftOptions["capabilities"]): Drift[] {
  const container = expected.stored;
  const drift: Drift[] = [];
  const store = new Map(found.fields.map((field) => [pathKey(field.path), field]));
  const own = new Map(expected.fields.map((field) => [pathKey(field.path), field]));
  const linkOf = new Map(found.links.map((link) => [link.field, link]));
  const pathOf = new Map(expected.fields.map(({ id, path }) => [id, path]));

  for (const { id, path, record } of expected.fields) {
    const field = store.get(pathKey(path));
    const at = { container, name: pathWords(path), record: id };
    const wanted = "table" in record ? record.type : typeWords(record.value ?? {});
    if (field === undefined) {
      if (found.declared) drift.push({ kind: "missing", part: "field", ...at, catalog: wanted, store: null });
      else if (record.required === true && found.shape === "document" && found.documents! > 0) drift.push({ kind: "different", part: "field", ...at, property: "required", catalog: "required", store: shareWords(0, found.documents!) });
      continue;
    }
    // A link of the store tells that the column holds the key of a row, whatever its type.
    const isRef = "table" in record && record.type === REF_TYPE && linkOf.has(record.stored);
    const fits = isRef || hasNoValue(field) || ("table" in record ? holdsType(field, record.type) : permits(record.value ?? {}, field.value));
    if (!fits) drift.push({ kind: "different", part: "field", ...at, property: "type", catalog: wanted, store: storeType(field) });
    const isRequired = record.required === true;
    if (field.required !== undefined && field.required !== isRequired) {
      drift.push({ kind: "different", part: "field", ...at, property: "required", catalog: isRequired ? "required" : "optional", store: field.required ? "required" : "optional" });
    } else if (isRequired && found.shape === "document" && field.seen !== undefined && field.seen < found.documents!) {
      drift.push({ kind: "different", part: "field", ...at, property: "required", catalog: "required", store: shareWords(field.seen, found.documents!) });
    }
  }
  for (const [key, field] of store) {
    const isSilent = field.path.some((_part, index) => expected.silent.has(pathKey(field.path.slice(0, index + 1))));
    if (own.has(key) || isSilent) continue;
    const share = field.seen === undefined ? "" : `, ${shareWords(field.seen, found.documents!)}`;
    drift.push({ kind: "extra", part: "field", container, name: pathWords(field.path), catalog: null, store: `${storeType(field)}${share}` });
  }

  const links = new Map(catalog.links.filter(isLive).map((link) => [link.id, link]));
  const refs = expected.fields.flatMap(({ id, path, record }) => {
    const link = "table" in record && record.type === REF_TYPE ? links.get(record.link!) : undefined;
    return link === undefined ? [] : [{ id, path, link, target: tableNames.get(link[(record as ColumnRecord).side!].table)! }];
  });
  if (found.shape === "table" && found.declared) drift.push(...linkDrift(container, catalog, expected, refs, found, capabilities));

  /** This function compares the lists of fields of the keys or of the indexes. The name of such a part has no meaning for the data. */
  const compare = (part: "key" | "index", records: readonly { readonly id: string; readonly paths: readonly FieldPath[]; readonly words: string }[], there: readonly { readonly name: string; readonly fields: readonly FieldPath[]; readonly words: string }[], implied: ReadonlySet<string>, isHeld: boolean): void => {
    const has = new Set(there.map(({ fields }) => pathsKey(fields)));
    const want = new Set(records.map(({ paths }) => pathsKey(paths)));
    const nameOf = (paths: readonly FieldPath[]): string => paths.map(pathWords).join(", ");
    if (!isHeld) for (const { id, paths, words } of records) if (!has.has(pathsKey(paths))) drift.push({ kind: "missing", part, container, name: nameOf(paths), record: id, catalog: words, store: null });
    for (const { name, fields, words } of there) if (!want.has(pathsKey(fields)) && !implied.has(pathsKey(fields))) drift.push({ kind: "extra", part, container, name: nameOf(fields), catalog: null, store: `${words} ${name}` });
  };
  const partsOf = <T extends { readonly id: string; readonly fields: readonly string[] }>(records: readonly T[], words: (record: T) => string) => records.map((record) => ({ id: record.id, paths: record.fields.map((field) => pathOf.get(field)!), words: words(record) }));
  const ofContainer = <T extends { readonly container: string; readonly dropped?: true }>(records: readonly T[]): T[] => records.filter((record) => isLive(record as never) && record.container === expected.id);
  const isJoin = catalog.tables.some(({ id, kind }) => id === expected.id && kind === "join");
  const sets = [...refs.filter(({ link }) => link.cardinality === "one-to-one").map(({ id, path }) => ({ id, paths: [path], words: "a link from one to one" })), ...(isJoin ? [{ id: expected.id, paths: refs.map(({ path }) => path), words: "the pair of a join table" }] : [])];
  const keyRecords = partsOf(ofContainer(recordsIn(catalog, "keys")), ({ primary }) => (primary === true ? "a primary key" : "a key"));
  const wantedKeys = [...keyRecords, ...sets.filter(({ paths }) => !keyRecords.some((key) => pathsKey(key.paths) === pathsKey(paths)))];
  compare("key", wantedKeys, found.keys.map((key) => ({ ...key, words: key.primary === true ? "the primary key" : "the key" })), new Set(), capabilities?.unique.level === "core");
  // The adapters index each column of a link, and the catalog has no record for that.
  compare("index", partsOf(ofContainer(recordsIn(catalog, "indexes")), ({ kind }) => `an index of the ${kind === "text" ? "words" : "values"}`), found.indexes.map((index) => ({ ...index, words: "the index" })), new Set(refs.map(({ path }) => pathsKey([path]))), false);
  return drift;
}

/** This function gives the differences of the links of a table. */
function linkDrift(container: string, catalog: Catalog, expected: Expected, refs: readonly { readonly id: string; readonly path: FieldPath; readonly link: { readonly id: string; readonly onDelete: DeleteRule }; readonly target: string }[], found: StoreContainerDefinition, capabilities: DriftOptions["capabilities"]): Drift[] {
  const drift: Drift[] = [];
  const isJoin = catalog.tables.some(({ id, kind }) => id === expected.id && kind === "join");
  const byField = new Map(found.links.map((link) => [link.field, link]));
  for (const { path, link, target } of refs) {
    const own = byField.get(path[0]!);
    const at = { part: "link" as const, container, name: pathWords(path), record: link.id };
    // The pair of a join table goes when one of its rows goes.
    const rule = isJoin && link.onDelete === "clear" ? "cascade" : link.onDelete;
    if (own === undefined) {
      if (capabilities?.keys.level !== "core") drift.push({ kind: "missing", ...at, catalog: `to ${target}, ${link.onDelete}`, store: null });
      continue;
    }
    if (folded(own.table) !== folded(target)) drift.push({ kind: "different", ...at, property: "target", catalog: target, store: own.table });
    if (own.onDelete !== rule) drift.push({ kind: "different", ...at, property: "delete rule", catalog: link.onDelete, store: own.onDelete });
  }
  const known = new Set(refs.map(({ path }) => path[0]));
  for (const { field, table, onDelete } of found.links) if (!known.has(field)) drift.push({ kind: "extra", part: "link", container, name: field, catalog: null, store: `to ${table}, ${onDelete}` });
  return drift;
}
