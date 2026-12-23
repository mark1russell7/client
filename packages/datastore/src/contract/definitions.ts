/**
 * The capabilities that a change of a catalog needs. The function compares the records of two catalogs, so it knows no
 * kind of a typed change. A proposal, an undo and a full record all give the same answer.
 */

import { canonicalHash, canonicalJson } from "@mark1russell7/rigor-generators";
import { isLive, type Catalog, type CatalogRecord } from "../catalog/records.js";
import { catalogRows } from "../catalog/self.js";
import { COLLECTION_NAMES, containersOf, recordsIn, type CollectionName, type ContainerRecord, type FeatureRecord, type RelationSide, type Shape } from "../catalog/shapes.js";
import { documentFormProblems, documentHistoryProblems } from "../document/form.js";
import { graphFormProblems, graphHistoryProblems } from "../graph/form.js";
import type { CapabilityId } from "./capabilities.js";

/** The capability for a new record of each collection. */
const NEW: Readonly<Record<CollectionName, CapabilityId>> = {
  tables: "define-container",
  columns: "define-field",
  links: "define-link",
  namespaces: "define-namespace",
  containers: "define-container",
  fields: "define-field",
  keys: "define-key",
  indexes: "define-index",
  rules: "define-rule",
  relations: "define-relation",
  // `featureNeeds` gives the capability of the kind of a feature.
  features: "feature-table",
};

/** The fields whose change has its own capability. */
const FIELDS: Readonly<Record<string, CapabilityId>> = {
  name: "define-rename",
  type: "define-type",
  value: "define-type",
  of: "define-type",
  required: "define-type",
  namespace: "define-move",
  parent: "define-move",
  // The table of a side does not change, so a changed side of a link has a new name.
  left: "define-rename",
  right: "define-rename",
};

/** The fields that change no definition: the store and the core do not read them. */
const WORDS: ReadonlySet<string> = new Set(["title", "description", "order", "by", "at", "changed", "dropped", "query", "program", "result"]);

/** The capabilities of the settings of a container of the shapes with their own data. */
const SETTINGS: Readonly<Partial<Record<Shape, readonly (readonly [field: keyof ContainerRecord, capability: CapabilityId])[]>>> = {
  key: [["timeLimit", "key-expiry"]],
  file: [["timeLimit", "file-expiry"], ["versions", "file-versions"]],
  document: [["timeLimit", "document-expiry"], ["sizeLimit", "document-size"], ["timeField", "document-time"]],
};

/** The capability that a container of each shape needs for its data. A table has no such line, because each store has tables. */
const DATA: Readonly<Partial<Record<Shape, CapabilityId>>> = { key: "key-value", file: "file-value", document: "document-value", graph: "graph-value" };

/** The fields of a record as data. */
type Fields = CatalogRecord & Readonly<Record<string, unknown>>;

/** This function gives the capability of a new record. The columns of a new table are a part of the table. A key and an index of a container of documents or of a graph have their own capability. */
function newOf(collection: CollectionName, record: Fields, known: ReadonlySet<string>, shapes: ReadonlyMap<unknown, Shape>): CapabilityId {
  const shape = shapes.get(record["container"]);
  if (shape === "document" || shape === "graph") {
    if (collection === "keys") return `${shape}-key`;
    if (collection === "indexes") return shape === "document" && record["kind"] === "text" ? "document-search" : `${shape}-index`;
  }
  // A relation of a graph tells which nodes a kind of edges joins, so it is a part of the kind.
  if (collection === "relations" && shapes.get((record["right"] as RelationSide).container) === "graph") return "graph-value";
  if (collection !== "tables" && collection !== "columns" && collection !== "fields") return NEW[collection];
  // A table and a column of a link come and go with the link.
  if (record["link"] !== undefined) return "define-link";
  const holder = record["table"] ?? record["container"];
  return typeof holder === "string" && !known.has(holder) ? "define-container" : NEW[collection];
}

/** This function gives the capabilities for one record that is not the same as before. */
function needsOf(own: CapabilityId, before: Fields | undefined, after: Fields): CapabilityId[] {
  if (before === undefined) return isLive(after) ? [own] : [];
  if (isLive(before) !== isLive(after)) return ["define-drop"];
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((field) => !WORDS.has(field) && canonicalJson(before[field] ?? null) !== canonicalJson(after[field] ?? null));
  return changed.map((field) => FIELDS[field] ?? own);
}

/** This function gives the capabilities of a live feature: the one of its kind, and the one of its condition. */
const featureNeeds = ({ kind, where }: FeatureRecord): CapabilityId[] => (where === undefined ? [`feature-${kind}`] : [`feature-${kind}`, "feature-partial-index"]);

/** This function gives the capabilities for one record, with the name of its collection. */
function recordNeeds(collection: CollectionName, own: CapabilityId, before: Fields | undefined, after: Fields): CapabilityId[] {
  if (collection !== "features") return after["kind"] === "view" && before === undefined ? [] : needsOf(own, before, after);
  const kinds = featureNeeds(after as unknown as FeatureRecord);
  const needs = needsOf(own, before, after).flatMap((need) => (need === "define-rename" || need === "define-drop" ? [need] : kinds));
  // A restore makes the definition in the store again.
  return needs.includes("define-drop") && isLive(after) ? [...needs, ...kinds] : needs;
}

/** One record that is not the same in two catalogs, with the capabilities that its change needs. */
export interface ChangedRecord {
  readonly collection: CollectionName;
  readonly before?: CatalogRecord | undefined;
  readonly after: CatalogRecord;
  readonly needs: readonly CapabilityId[];
}

/** This function gives each record that a change from one catalog to the next one makes or changes. */
export function changedRecords(before: Catalog, after: Catalog): ChangedRecord[] {
  // A dropped container is in the list, because it is not new.
  const holders = new Set([...recordsIn(before, "tables"), ...recordsIn(before, "containers")].map(({ id }) => id));
  const shapes = new Map<unknown, Shape>(recordsIn(after, "containers").map(({ id, shape }) => [id, shape]));
  return COLLECTION_NAMES.flatMap((collection) => {
    const known = new Map((recordsIn(before, collection) as readonly CatalogRecord[]).map((record) => [record.id, record]));
    return (recordsIn(after, collection) as readonly CatalogRecord[]).flatMap((record): ChangedRecord[] => {
      const old = known.get(record.id);
      return old === record ? [] : [{ collection, before: old, after: record, needs: recordNeeds(collection, newOf(collection, record as Fields, holders, shapes), old as Fields | undefined, record as Fields) }];
    });
  });
}

/** This function gives the capabilities that a change from one catalog to the next one needs, each one time. */
export function definitionNeeds(before: Catalog, after: Catalog): readonly CapabilityId[] {
  const needs = changedRecords(before, after).flatMap((record) => record.needs);
  const known = new Map(recordsIn(before, "containers").map((record) => [record.id, record]));
  for (const record of recordsIn(after, "containers").filter(isLive)) {
    const old = known.get(record.id);
    const data = DATA[record.shape];
    if (data !== undefined && old === undefined) needs.push(data);
    // A container with an old setting keeps it, so a move of the container does not need the capability again.
    for (const [field, capability] of SETTINGS[record.shape] ?? []) if (record[field] !== undefined && canonicalJson(record[field]) !== canonicalJson(old?.[field] ?? null)) needs.push(capability);
  }
  return [...new Set(needs)];
}

/** This function gives each capability that an open datastore needs for a change of its catalog. The records of a change are one commit. */
export const changeNeeds = (before: Catalog, after: Catalog): readonly CapabilityId[] => ["commit", ...definitionNeeds(before, after)];

/** This function gives the hash of a catalog. The order of its records is not a part of it. */
export function catalogHash(catalog: Catalog): string {
  const rows = Object.entries(catalogRows(catalog)).map(([name, records]) => [name, [...records].sort((a, b) => (a.id < b.id ? -1 : 1))]);
  return canonicalHash({ workspace: catalog.workspace, records: Object.fromEntries(rows) });
}

/**
 * This function gives the problems that the forms of the documents and of the graphs have with a change of a catalog. The rules
 * of a catalog do not find them. The records of the two catalogs give the answer, so the function reads no store.
 */
export const formProblems = (before: Catalog, after: Catalog): string[] => [
  ...documentFormProblems(after),
  ...documentHistoryProblems(before, after),
  ...graphFormProblems(after),
  ...graphHistoryProblems(before, after),
];

/** The shapes of the containers whose data an open datastore gives. */
export const DATA_SHAPES: readonly Shape[] = ["table", "key", "file", "document", "graph"];

/** This function gives the new live containers whose shape has no data in an open datastore, for example a GraphQL schema. */
export const shapesWithNoData = (before: Catalog, after: Catalog): readonly Shape[] => {
  const known = new Set(containersOf(before).map(({ id }) => id));
  return [...new Set(containersOf(after).flatMap(({ id, shape }) => (known.has(id) || DATA_SHAPES.includes(shape) ? [] : [shape])))];
};
