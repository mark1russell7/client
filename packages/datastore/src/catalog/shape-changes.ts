/**
 * The steps of the typed changes of the shapes, and the undo of each one. One change of each kind works for each
 * collection, so a new collection of records needs no new change.
 */

import { ok } from "@mark1russell7/optional";
import type { AddRecord, ShapeChange } from "./change.js";
import type { Catalog, Stamp, TableRecord } from "./records.js";
import { featurePlace, recordsIn, SHAPE_COLLECTIONS, type CatalogRecords, type ContainerRecord, type FeatureRecord, type FieldRecord, type ShapeCollection, type ShapeRecords } from "./shapes.js";
import { collectionOf, compact, edited, isReserved, liveOf, made, noRecord, refuse, reserved, storedInNamespace, storedName, withOne, withRecords, type Step } from "./step.js";

type ShapeChangeOf<O extends ShapeChange["op"]> = Extract<ShapeChange, { readonly op: O }>;
type AnyRecord = ShapeRecords[ShapeCollection];

/** This function tells if a collection has records of the shapes. */
export const isShapeCollection = (collection: string | undefined): collection is ShapeCollection => collection !== undefined && Object.hasOwn(SHAPE_COLLECTIONS, collection);

/** This function gives a live record of the shapes with its collection, or nothing. */
export function shapeRecord(catalog: Catalog, id: string): { readonly collection: ShapeCollection; readonly record: AnyRecord } | undefined {
  const collection = collectionOf(catalog, id);
  if (!isShapeCollection(collection)) return undefined;
  const record = liveOf<AnyRecord>(recordsIn(catalog, collection), id);
  return record === undefined ? undefined : { collection, record };
}

/** This function writes one changed record in its collection. */
const write = (catalog: Catalog, collection: ShapeCollection, record: AnyRecord): Catalog => withRecords(catalog, collection, withOne<AnyRecord>(recordsIn(catalog, collection), record) as readonly CatalogRecords[typeof collection][]);

/** This function gives the features whose stored names are different from the stored name of a feature. */
const featuresBeside = (catalog: Catalog, feature: Parameters<typeof featurePlace>[0]): FeatureRecord[] => recordsIn(catalog, "features").filter((one) => featurePlace(one) === featurePlace(feature));

/** This function gives the fields that a new record gets from the catalog: its stored name, and the place of a field. */
function placed(catalog: Catalog, { collection, record }: AddRecord): { readonly stored?: string; readonly order?: number } {
  const { id, name } = record;
  switch (collection) {
    case "namespaces":
      return { stored: storedName(recordsIn(catalog, "namespaces"), name, id) };
    case "containers":
      return { stored: storedName(storedInNamespace(catalog, record.namespace), name, id) };
    case "fields": {
      const beside = recordsIn(catalog, "fields").filter(({ container, parent }) => container === record.container && parent === record.parent);
      return { stored: storedName(beside, name, id), order: record.order ?? beside.reduce((last, { order }) => Math.max(last, order), -1) + 1 };
    }
    case "features":
      return { stored: storedName(featuresBeside(catalog, record), name, id) };
    default:
      return {};
  }
}

/** This function adds one record. Its references get their check from the rules. */
export function addRecord(catalog: Catalog, change: AddRecord): Step {
  const { collection, record, stamp } = change;
  if (collection === "containers" && isReserved(record.name)) return reserved(record.id);
  const next = made({ ...record, ...placed(catalog, change) } as AnyRecord, stamp);
  return ok(withRecords(catalog, collection, [...recordsIn(catalog, collection), next] as readonly CatalogRecords[typeof collection][]));
}

/** This function gives a record a new name. It writes one record. */
export function renameRecord(catalog: Catalog, { record: id, name, stamp }: ShapeChangeOf<"rename-record">): Step {
  const found = shapeRecord(catalog, id);
  if (found === undefined) return noRecord("record of a shape", id);
  if (found.collection === "containers" && isReserved(name)) return reserved(id);
  return ok(write(catalog, found.collection, edited({ ...found.record, name }, stamp)));
}

/** This function writes the new values of a record. The value `null` removes a field. */
export function editRecord(catalog: Catalog, { collection, record: id, set, stamp }: ShapeChangeOf<"edit-record">): Step {
  const record = liveOf<AnyRecord>(recordsIn(catalog, collection), id);
  if (record === undefined) return noRecord(SHAPE_COLLECTIONS[collection], id);
  const values = Object.fromEntries(Object.entries(compact(set)).map(([field, value]) => [field, value ?? undefined]));
  return ok(write(catalog, collection, edited(compact({ ...record, ...values }) as AnyRecord, stamp)));
}

/** This function moves a table or a container to a namespace, or a field to a parent and a place. */
export function moveRecord(catalog: Catalog, { record: id, to, order, stamp }: ShapeChangeOf<"move-record">): Step {
  const table = liveOf(catalog.tables, id);
  const found = shapeRecord(catalog, id);
  if (table === undefined && found === undefined) return noRecord("table, container or field", id);
  const isContainer = found?.collection !== "fields";
  if (isContainer && order !== undefined) return refuse("BAD_CHANGE", "A container has no place in an order. Give the namespace only.", { record: id });
  if (found === undefined) return ok({ ...catalog, tables: withOne(catalog.tables, edited(compact({ ...table!, ...(to === undefined ? {} : { namespace: to ?? undefined }) }) as TableRecord, stamp)) });
  const place = to === undefined ? {} : { [isContainer ? "namespace" : "parent"]: to ?? undefined };
  return ok(write(catalog, found.collection, edited(compact({ ...found.record, ...place, ...(order === undefined ? {} : { order }) }), stamp)));
}

/** This function gives the undo of a change of the shapes that is not a drop. The restore of a drop is the same for each collection. */
export function undoShape(before: Catalog, change: Exclude<ShapeChange, { readonly op: "drop-record" }>, stamp: Stamp | undefined): ShapeChange {
  const by = stamp === undefined ? {} : { stamp };
  if (change.op === "add-record") return { op: "drop-record", record: change.record.id, ...by };
  const record = shapeRecord(before, change.record)?.record ?? before.tables.find(({ id }) => id === change.record)!;
  switch (change.op) {
    case "rename-record":
      return { op: "rename-record", record: record.id, name: record.name, ...by };
    case "edit-record":
      return { op: "edit-record", collection: change.collection, record: record.id, set: Object.fromEntries(Object.keys(compact(change.set)).map((field) => [field, record[field as keyof AnyRecord] ?? null])), ...by } as ShapeChange;
    case "move-record": {
      const { namespace, parent, order } = record as Partial<ContainerRecord & FieldRecord>;
      return compact({ op: "move-record" as const, record: record.id, to: change.to === undefined ? undefined : (namespace ?? parent ?? null), order: change.order === undefined ? undefined : order, ...by });
    }
  }
}
