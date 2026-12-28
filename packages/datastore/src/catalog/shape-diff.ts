/** The difference of two records of the shapes as typed changes, and the words of these changes for a person. */

import type { EditCollection, ShapeChange } from "./change.js";
import { EDIT_FIELDS } from "./change.js";
import type { Catalog, CatalogRecord, Stamp } from "./records.js";
import { recordsIn, SHAPE_COLLECTIONS, type ContainerRecord, type FieldRecord, type ShapeCollection, type ShapeRecords } from "./shapes.js";
import { isShapeCollection } from "./shape-changes.js";
import { collectionOf } from "./step.js";

type AnyRecord = ShapeRecords[ShapeCollection];
/** The fields that can differ between two records of a shape. */
type AnyFields = Readonly<Record<string, unknown>> & Pick<Partial<ContainerRecord & FieldRecord>, "namespace" | "parent" | "order">;

const stamped = (stamp: Stamp | undefined): { readonly stamp?: Stamp } => (stamp === undefined ? {} : { stamp });

/** This function gives the change that adds a live record. Its first name is its stored name, so the store gives it the same one. */
export function shapeAdd(collection: ShapeCollection, record: AnyRecord): ShapeChange {
  const { stored, by, at, changed: _changed, dropped: _dropped, ...fields } = record as AnyRecord & { readonly stored?: string };
  const name = stored === undefined || stored === record.id ? record.name : stored;
  return { op: "add-record", collection, record: { ...fields, name }, ...stamped(by === undefined || at === undefined ? undefined : { by, at }) } as ShapeChange;
}

/** This function gives the changes of one live record of a shape. */
export function* shapeEdits(collection: ShapeCollection, old: AnyRecord, record: AnyRecord, same: (a: unknown, b: unknown) => boolean): Generator<ShapeChange> {
  const stamp = stamped(record.changed);
  const { id, name } = record;
  if (old.name !== name) yield { op: "rename-record", record: id, name, ...stamp };
  const [from, to] = [old, record] as unknown as [AnyFields, AnyFields];
  const place = (fields: AnyFields): string | null => fields.namespace ?? fields.parent ?? null;
  const move = { ...(place(from) === place(to) ? {} : { to: place(to) }), ...(from.order === to.order ? {} : { order: to.order }) };
  if (Object.keys(move).length > 0) yield { op: "move-record", record: id, ...move, ...stamp };
  if (!Object.hasOwn(EDIT_FIELDS, collection)) return;
  const set = EDIT_FIELDS[collection as EditCollection].filter((field) => !same(from[field] ?? null, to[field] ?? null)).map((field) => [field, to[field] ?? null]);
  if (set.length > 0) yield { op: "edit-record", collection, record: id, set: Object.fromEntries(set), ...stamp } as ShapeChange;
}

/** The words of the fields that a person changes. */
const FIELD_WORDS: Readonly<Record<string, string>> = {
  title: "the title",
  timeLimit: "the time limit",
  sizeLimit: "the size limit",
  timeField: "the field of the time",
  keyPattern: "the pattern of the keys",
  valueType: "the type of the values",
  types: "the permitted types",
  maxBytes: "the largest size",
  versions: "the number of versions",
  summarySteps: "the steps of the summaries",
  value: "the type",
  of: "the type",
  operation: "the kind of the operation",
  required: "required or not",
  fields: "the list of fields",
  primary: "primary or not",
  kind: "the kind",
  model: "the model of the vectors",
  field: "the field",
  schema: "the schema",
  via: "the field or the edge",
  cardinality: "the cardinality",
  text: "the text",
  head: "the first words",
  options: "the last words",
  type: "the type",
  kept: "kept or not",
  unique: "unique or not",
  where: "the condition",
  event: "the event",
  sequence: "the numbers",
  routine: "function or procedure",
  arguments: "the arguments",
  position: "the place",
};

/** This function gives the word and the name of a record of any collection, for example `the key "email" of "people"`. */
export function recordText(catalog: Catalog, id: string): string {
  const collection = collectionOf(catalog, id);
  if (collection === "tables") return `the table ${containerName(catalog, id)}`;
  if (!isShapeCollection(collection)) return `the record "${id}"`;
  const record = (recordsIn(catalog, collection) as readonly AnyRecord[]).find((one) => one.id === id)!;
  return `the ${SHAPE_COLLECTIONS[collection]} "${record.name}"${"container" in record && record.container !== undefined ? ` of ${containerName(catalog, record.container)}` : ""}`;
}

/** This function gives the name of a container, of a table or of a feature with rows. */
const containerName = (catalog: Catalog, id: string): string => `"${[...catalog.tables, ...recordsIn(catalog, "containers"), ...recordsIn(catalog, "features")].find((record: CatalogRecord) => record.id === id)?.name ?? id}"`;

/** This function gives the words of one change of the shapes. */
export function shapeChangeText(change: ShapeChange, before: Catalog): string {
  switch (change.op) {
    case "add-record": {
      const { collection, record } = change;
      const place = collection === "containers" ? ` of the shape ${record.shape}` : "container" in record && record.container !== undefined ? ` to ${containerName(before, record.container)}` : "";
      return `Add the ${SHAPE_COLLECTIONS[collection]} "${record.name}"${place}`;
    }
    case "rename-record":
      return `Rename ${recordText(before, change.record)} to "${change.name}"`;
    case "edit-record":
      return `Change ${recordText(before, change.record)}: ${Object.keys(change.set).map((field) => FIELD_WORDS[field]).join(", ") || "nothing"}`;
    case "move-record": {
      const { record, to, order } = change;
      const places = [to === undefined ? "" : to === null ? "the first level" : recordText(before, to), order === undefined ? "" : `the place ${order}`].filter((place) => place !== "");
      return `Move ${recordText(before, record)} to ${places.join(", ") || "the same place"}`;
    }
    case "drop-record":
      return `Drop ${recordText(before, change.record)}`;
  }
}
