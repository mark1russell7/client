/** The form of a typed change of a catalog. The schema of it is `SchemaChangeSchema`, and `applyChanges` applies it. */

import type { CatalogRecord, ColumnRecord, DeleteRule, LinkRecord, ONE_CARDINALITIES, ShapeLists, Side, Stamp, TableRecord } from "./records.js";
import { CONTAINER_SETTINGS, FEATURE_PARTS, type ContainerSettings, type FeatureParts, type ShapeCollection, type ShapeRecords } from "./shapes.js";

/** A change with the person and the time of it. A new record keeps the stamp in `by` and `at`, and a changed record in `changed`. */
export interface Stamped {
  readonly stamp?: Stamp | undefined;
}

/** The program of a formula with the type of its result. A change with a program replaces the two. */
export interface Formula {
  readonly result?: string | undefined;
  readonly program?: Readonly<Record<string, unknown>> | undefined;
}

/** The id and the name of a new `ref` column. */
export interface NewRefColumn {
  readonly id: string;
  readonly name: string;
}

/** One side of a new link from many to many: its table, its name, and its column in the join table. */
export interface NewManySide {
  readonly table: string;
  readonly name: string;
  readonly column: NewRefColumn;
}

/** The names of the fields that `edit-record` can write, for each collection that has one. */
interface EditFields {
  readonly containers: "title" | keyof ContainerSettings;
  readonly fields: "value" | "of" | "operation" | "required";
  readonly keys: "fields" | "primary";
  readonly indexes: "fields" | "kind" | "model";
  readonly rules: "field" | "schema";
  readonly relations: "via" | "cardinality";
  readonly features: "text" | keyof FeatureParts;
}

/** A collection whose records have a field that `edit-record` can write. */
export type EditCollection = keyof EditFields;

/** A field that `edit-record` can write. */
export type EditField<K extends EditCollection> = Extract<EditFields[K], keyof ShapeRecords[K]>;

/** The fields that `edit-record` can write, for each collection. A name, a place and a reference to the container have their own change or stay. */
export const EDIT_FIELDS: { readonly [K in EditCollection]: readonly EditField<K>[] } = {
  containers: ["title", ...CONTAINER_SETTINGS],
  fields: ["value", "of", "operation", "required"],
  keys: ["fields", "primary"],
  indexes: ["fields", "kind", "model"],
  rules: ["field", "schema"],
  relations: ["via", "cardinality"],
  features: ["text", ...FEATURE_PARTS],
};

/** A new record of a collection. The change gives it its stored name and its stamps. A field with no `order` is the last one of its parent. */
export type NewShapeRecord<K extends ShapeCollection> = K extends "fields" ? Omit<ShapeRecords[K], NewFields | "order"> & { readonly order?: number | undefined } : Omit<ShapeRecords[K], NewFields>;
type NewFields = Exclude<keyof CatalogRecord, "id"> | "stored";

/** The change that adds one record of a shape. */
export type AddRecord = { [K in ShapeCollection]: { readonly op: "add-record"; readonly collection: K; readonly record: NewShapeRecord<K> } & Stamped }[ShapeCollection];

/** The change that writes fields of one record of a shape. The value `null` removes the field. */
export type EditRecord = {
  [K in EditCollection]: { readonly op: "edit-record"; readonly collection: K; readonly record: string; readonly set: { readonly [F in EditField<K>]?: ShapeRecords[K][F] | null | undefined } } & Stamped;
}[EditCollection];

/** One typed change of the records of a shape that is not `table`, and of the keys, indexes and rules of each shape. */
export type ShapeChange =
  | AddRecord
  | ({ readonly op: "rename-record"; readonly record: string; readonly name: string } & Stamped)
  | EditRecord
  /** This change moves a table or a container to a namespace, or a field to a parent. The value `null` of `to` is the first level. */
  | ({ readonly op: "move-record"; readonly record: string; readonly to?: string | null | undefined; readonly order?: number | undefined } & Stamped)
  | ({ readonly op: "drop-record"; readonly record: string } & Stamped);

/** One typed change of a catalog. `set-records` is for a catalog from a different source and for an undo that no other change can say. */
export type SchemaChange =
  | ({ readonly op: "add-table"; readonly id: string; readonly name: string; readonly title: string; readonly namespace?: string | undefined } & Stamped)
  | ({ readonly op: "rename-table"; readonly table: string; readonly name: string; readonly title?: string | undefined } & Stamped)
  | ({ readonly op: "drop-table"; readonly table: string } & Stamped)
  | ({ readonly op: "add-view"; readonly id: string; readonly name: string; readonly title: string; readonly query: Readonly<Record<string, unknown>>; readonly kept?: boolean | undefined } & Stamped)
  | ({ readonly op: "set-view"; readonly view: string; readonly query?: Readonly<Record<string, unknown>> | undefined; readonly kept?: boolean | undefined } & Stamped)
  | ({ readonly op: "add-column"; readonly id: string; readonly table: string; readonly name: string; readonly type: string; readonly required?: boolean | undefined; readonly order?: number | undefined } & Formula & Stamped)
  | ({ readonly op: "rename-column"; readonly column: string; readonly name: string } & Stamped)
  | ({ readonly op: "set-column"; readonly column: string; readonly type?: string | undefined; readonly required?: boolean | undefined } & Formula & Stamped)
  | ({ readonly op: "move-column"; readonly column: string; readonly order: number } & Stamped)
  | ({ readonly op: "drop-column"; readonly column: string } & Stamped)
  | ({
      readonly op: "add-link";
      readonly id: string;
      readonly cardinality: (typeof ONE_CARDINALITIES)[number];
      readonly left: { readonly table: string; readonly name: string };
      readonly right: { readonly table: string; readonly column: NewRefColumn };
      readonly onDelete: DeleteRule;
    } & Stamped)
  | ({
      readonly op: "add-many-link";
      readonly id: string;
      readonly join: { readonly id: string; readonly name: string; readonly title?: string | undefined };
      readonly left: NewManySide;
      readonly right: NewManySide;
      readonly onDelete: DeleteRule;
    } & Stamped)
  | ({ readonly op: "rename-end"; readonly link: string; readonly side: Side; readonly name: string } & Stamped)
  | ({ readonly op: "set-link"; readonly link: string; readonly cardinality?: (typeof ONE_CARDINALITIES)[number] | undefined; readonly onDelete?: DeleteRule | undefined } & Stamped)
  | ({ readonly op: "drop-link"; readonly link: string } & Stamped)
  | ({ readonly op: "restore"; readonly record: string; readonly parts: readonly string[] } & Stamped)
  | ShapeChange
  | ({ readonly op: "set-records" } & Partial<ShapeLists> & { readonly tables?: readonly TableRecord[] | undefined; readonly columns?: readonly ColumnRecord[] | undefined; readonly links?: readonly LinkRecord[] | undefined });
