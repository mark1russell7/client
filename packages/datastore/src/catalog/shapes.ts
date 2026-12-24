/**
 * The records of a store of any shape. A store holds namespaces, a namespace holds containers, and each container has
 * one shape. The table is the first shape: its records stay in the collections `tables`, `columns` and `links`.
 *
 * - `SHAPE_FORMS` tells as data which settings, fields and parts each shape permits. The rule S1 reads it.
 * - `containersOf`, `fieldsOf` and `relationsOf` give the records of all shapes in one form. Thus a caller reads a table
 *   as it reads each other container.
 */

import { FILE_TYPE, FORMULA_TYPE, REF_TYPE, VECTOR_TYPE, isLive, type Cardinality, type Catalog, type CatalogRecord, type ColumnRecord, type LinkRecord, type TableRecord } from "./records.js";

/** The shapes of a container. */
export const SHAPES = ["table", "document", "key", "file", "graph", "graphql", "event", "time"] as const;

/** The shape of a container. */
export type Shape = (typeof SHAPES)[number];

/** The shapes of a container record. A container of the shape `table` is a table record. */
export const CONTAINER_SHAPES = ["document", "key", "file", "graph", "graphql", "event", "time"] as const;

/** The shape of a container record. */
export type ContainerShape = (typeof CONTAINER_SHAPES)[number];

/** The types of a JSON Schema. */
export const VALUE_TYPES = ["string", "number", "integer", "boolean", "object", "array", "null"] as const;

/** The type of a value, in the words of JSON Schema. A record with no `type` permits each JSON value. */
export interface ValueType {
  readonly type?: (typeof VALUE_TYPES)[number];
  /** The format of a text, for example `date`. It is an annotation. */
  readonly format?: string;
  /** For the type `array`: the type of each item. */
  readonly items?: ValueType;
}

/** One namespace of a store: a group of containers with their own names, for example a schema or a database. */
export interface NamespaceRecord extends CatalogRecord {
  readonly name: string;
  /** The name in the store. It does not change. */
  readonly stored: string;
}

/** The time that a record stays in its container. */
export interface TimeLimit {
  readonly seconds: number;
  /** The id of the field with the start of the time. Without it, the time starts at the write. */
  readonly field?: string;
}

/** The size of a container that keeps its newest records. The oldest records go when a new one has no place. */
export interface SizeLimit {
  /** The most bytes of the records. A store can count the bytes in its own form. */
  readonly bytes: number;
  /** The most records. */
  readonly records?: number;
}

/** One step of the summaries of a series: the source keeps one value for each part of the time, not each measured value. */
export interface SummaryStep {
  /** The length of the time that one value covers. */
  readonly seconds: number;
  /** The time that the source keeps the values of the step. Without it, they have no end. */
  readonly keptSeconds?: number;
}

/** The settings of a container. The shape of the container tells which ones it permits. */
export interface ContainerSettings {
  readonly timeLimit?: TimeLimit;
  /** For the shape `document`: the container keeps its newest documents. A document is then written one time. */
  readonly sizeLimit?: SizeLimit;
  /** For the shape `document`: the id of the field with the time of a document. The store keeps the documents in the order of it. */
  readonly timeField?: string;
  /** For the shape `key`: the regular expression that each key follows. */
  readonly keyPattern?: string;
  /** For the shape `key`: the type of each value. */
  readonly valueType?: ValueType;
  /** For the shape `file`: the permitted media types, for example `image/png` or `image/*`. */
  readonly types?: readonly string[];
  /** For the shape `file`: the largest size of one file. */
  readonly maxBytes?: number;
  /** For the shape `file`: the number of versions that the store keeps of each file. */
  readonly versions?: number;
  /** For the shape `time`: the steps of the summaries, from the shortest to the longest. */
  readonly summarySteps?: readonly SummaryStep[];
}

/** The names of the settings of a container. */
export const CONTAINER_SETTINGS: readonly (keyof ContainerSettings)[] = ["timeLimit", "sizeLimit", "timeField", "keyPattern", "valueType", "types", "maxBytes", "versions", "summarySteps"];

/** One container of a shape that is not `table`. Examples are a collection, a key space, a bucket and an event log. */
export interface ContainerRecord extends CatalogRecord, ContainerSettings {
  /** The id of the namespace. A container with no namespace is in the first namespace, with the tables. */
  readonly namespace?: string;
  /** The shape does not change. */
  readonly shape: ContainerShape;
  readonly name: string;
  readonly title: string;
  /** The name in the store. It does not change. */
  readonly stored: string;
}

/**
 * The kinds of a field record.
 *
 * - A document has the kind `field`, and a graph has nodes and edges with fields.
 * - A GraphQL schema has types with fields, operations, and the arguments of both.
 * - An event log has types of events with the fields of their data.
 * - A group of series has the kind `type` for each series, with its labels as fields.
 * - A bucket has a field for each key of the metadata of its files.
 */
export const FIELD_KINDS = ["field", "node", "edge", "type", "operation", "argument"] as const;

/** The kind of a field record. */
export type FieldKind = (typeof FIELD_KINDS)[number];

/** The kinds of a GraphQL operation. */
export const OPERATIONS = ["query", "mutation", "subscription"] as const;

/** One field of a container. A field with a parent is a nested field. */
export interface FieldRecord extends CatalogRecord {
  readonly container: string;
  /** The id of the field that holds this field. */
  readonly parent?: string;
  readonly kind: FieldKind;
  readonly name: string;
  /** The key of the value in the store. It does not change. */
  readonly stored: string;
  /** The type of the value. A list of objects holds the nested fields of its items. */
  readonly value?: ValueType;
  /** For a GraphQL field or argument: the id of its type. */
  readonly of?: string;
  /** For the kind `operation`: a query, a mutation or a subscription. */
  readonly operation?: (typeof OPERATIONS)[number];
  /** The place of the field in its parent. */
  readonly order: number;
  /** This field is `true` when the value cannot be absent. */
  readonly required?: boolean;
}

/** One key: a list of columns or fields whose values are in the container one time. */
export interface KeyRecord extends CatalogRecord {
  /** The id of a table or of a container. */
  readonly container: string;
  readonly name: string;
  /** The ids of the columns or of the fields. */
  readonly fields: readonly string[];
  /** This field is `true` for the first key of the container. A container has one at most. */
  readonly primary?: boolean;
}

/** The kinds of an index: the order of the values, the words of a text, or the nearest vectors. */
export const INDEX_KINDS = ["value", "text", "vector"] as const;

/** The model that made the vectors of an index. Two models give vectors that nobody can compare. */
export interface VectorModel {
  readonly name: string;
  /** The count of the numbers of each vector. */
  readonly dimensions: number;
}

/** One index. It makes a read fast, and it refuses no value: a key does that. */
export interface IndexRecord extends CatalogRecord {
  readonly container: string;
  readonly name: string;
  readonly fields: readonly string[];
  readonly kind: (typeof INDEX_KINDS)[number];
  /** For the kind `vector`: the model of the vectors. A search with a vector of a different model is refused. */
  readonly model?: VectorModel;
}

/** One rule that each record of a container follows, as a JSON Schema. */
export interface RuleRecord extends CatalogRecord {
  readonly container: string;
  readonly name: string;
  /** The id of the column or of the field that the rule checks. Without it, the rule checks the full record, with its ids as keys. */
  readonly field?: string;
  readonly schema: Readonly<Record<string, unknown>>;
}

/** One side of a relation. */
export interface RelationSide {
  /** The id of a table or of a container. */
  readonly container: string;
  /** The id of a part of the container, for example a kind of nodes. */
  readonly part?: string;
}

/**
 * One relation between two containers, or between two kinds of nodes. As in a link, the left side of a relation from one
 * to many has the one record. A relation between two tables is a link record.
 */
export interface RelationRecord extends CatalogRecord {
  readonly name: string;
  readonly left: RelationSide;
  readonly right: RelationSide;
  /** The id of the field on the right side with the id of the left record, or the id of the kind of edge. */
  readonly via: string;
  readonly cardinality: Cardinality;
}

/** The kinds of a feature: the definitions that an SQL store has next to its plain tables. */
export const FEATURE_KINDS = ["table", "view", "kept-view", "check", "generated", "sequence", "index", "partition", "trigger", "routine", "type"] as const;

/** The kind of a feature. */
export type FeatureKind = (typeof FEATURE_KINDS)[number];

/** The numbers of a sequence. Each one is a text of digits, because a store counts to larger numbers than JSON has. */
export interface SequenceNumbers {
  readonly start?: string;
  readonly step?: string;
  readonly least?: string;
  readonly most?: string;
  /** The count of the numbers that a session takes at one time. */
  readonly cache?: string;
  /** This field is `true` when the sequence starts again after its last number. */
  readonly cycle?: boolean;
}

/** The fields of a feature that only some kinds have. `FEATURE_FORMS` tells which kind permits each one. */
export interface FeatureParts {
  /** The words between `CREATE` and the word of the kind, for example `VIRTUAL`. */
  readonly head?: string;
  /** The words after the readable parts, for example `NOT ENFORCED` of a check. */
  readonly options?: string;
  /** The type of a generated column or of a sequence, in the words of the store. */
  readonly type?: string;
  /** For a generated column: `true` when the store keeps the value, and `false` when a read calculates it. */
  readonly kept?: boolean;
  /** For an index: `true` when it holds each value one time. */
  readonly unique?: boolean;
  /** For an index: the condition of its rows. An index with a condition is a partial index. */
  readonly where?: string;
  /** For a trigger: the words between its name and its table, for example `AFTER INSERT`. */
  readonly event?: string;
  /** For a sequence: its numbers. */
  readonly sequence?: SequenceNumbers;
  /** For a routine: a function or a procedure. */
  readonly routine?: "function" | "procedure";
  /** For a routine: the types of its arguments. Two routines can have one name and different arguments. */
  readonly arguments?: string;
  /** For a check and a generated column: the place in the list of its table. */
  readonly position?: number;
}

/**
 * One feature of an SQL store: a view, a check, a trigger or a different definition. The core reads the fields of
 * `FeatureParts`. A part that the core cannot read stays in `text`, in the words of the store that `dialect` names.
 */
export interface FeatureRecord extends CatalogRecord, FeatureParts {
  readonly kind: FeatureKind;
  /** The id of the table record, or of the feature with the rows, that the feature is a part of. */
  readonly container?: string;
  readonly name: string;
  /** The name in the store. It does not change. */
  readonly stored: string;
  /** The kind of the store that reads the texts, for example `sqlite`. A feature with no text does not need it. */
  readonly dialect?: string;
  /** The words after the name and the readable parts. For a check and a generated column, it is the expression. */
  readonly text?: string;
}

/** What one kind of a feature permits. */
export interface FeatureForm {
  /** `needs`: the feature is a part of a table or a view. `none`: it is on its own. */
  readonly owner: "needs" | "none";
  /** The fields of `FeatureParts` that the kind permits. */
  readonly parts: readonly (keyof FeatureParts)[];
  /** The fields that a record of the kind has. */
  readonly needs: readonly ("text" | keyof FeatureParts)[];
}

/** What each kind of a feature permits. A new kind is a new line. */
export const FEATURE_FORMS: Readonly<Record<FeatureKind, FeatureForm>> = {
  "table": { owner: "none", parts: ["head"], needs: ["text"] },
  "view": { owner: "none", parts: ["head"], needs: ["text"] },
  "kept-view": { owner: "none", parts: ["head"], needs: ["text"] },
  "check": { owner: "needs", parts: ["options", "position"], needs: ["text"] },
  "generated": { owner: "needs", parts: ["type", "kept", "options", "position"], needs: ["text"] },
  "sequence": { owner: "none", parts: ["type", "sequence"], needs: [] },
  "index": { owner: "needs", parts: ["head", "unique", "where"], needs: ["text"] },
  "partition": { owner: "needs", parts: [], needs: ["text"] },
  "trigger": { owner: "needs", parts: ["head", "event"], needs: ["event", "text"] },
  "routine": { owner: "none", parts: ["head", "routine", "arguments"], needs: ["routine", "text"] },
  "type": { owner: "none", parts: [], needs: ["text"] },
};

/** The names of the fields that only some kinds of a feature have. */
export const FEATURE_PARTS: readonly (keyof FeatureParts)[] = ["head", "options", "type", "kept", "unique", "where", "event", "sequence", "routine", "arguments", "position"];

/** The kinds of a feature with rows. A check, an index, a trigger or a partition can be a part of one. */
export const FEATURES_WITH_ROWS: readonly FeatureKind[] = ["table", "view", "kept-view", "partition"];

/**
 * This function gives a key for the place of the name of a feature. The key has its kind, its owner and the arguments of a routine.
 * So a check of one table has no problem with a check of a different table.
 */
export const featurePlace = ({ kind, container, arguments: types }: Pick<FeatureRecord, "kind" | "container" | "arguments">): string => JSON.stringify([kind, container ?? "", types ?? ""]);

/** The record of each collection of the shapes. */
export interface ShapeRecords {
  readonly namespaces: NamespaceRecord;
  readonly containers: ContainerRecord;
  readonly fields: FieldRecord;
  readonly keys: KeyRecord;
  readonly indexes: IndexRecord;
  readonly rules: RuleRecord;
  readonly relations: RelationRecord;
  readonly features: FeatureRecord;
}

/** A collection of the shapes. */
export type ShapeCollection = keyof ShapeRecords;

/** The collections of the shapes, each with the word for one record. A catalog without one of them has no record of it. */
export const SHAPE_COLLECTIONS: Readonly<Record<ShapeCollection, string>> = {
  namespaces: "namespace",
  containers: "container",
  fields: "field",
  keys: "key",
  indexes: "index",
  rules: "rule",
  relations: "relation",
  features: "feature",
};

/** The names of the collections of the shapes, in the order of a catalog. */
export const SHAPE_COLLECTION_NAMES = /* @__PURE__ */ Object.keys(SHAPE_COLLECTIONS) as readonly ShapeCollection[];

/** The record of each collection of a catalog. */
export interface CatalogRecords extends ShapeRecords {
  readonly tables: TableRecord;
  readonly columns: ColumnRecord;
  readonly links: LinkRecord;
}

/** A collection of a catalog. */
export type CollectionName = keyof CatalogRecords;

/** The names of all collections of a catalog, in their order. */
export const COLLECTION_NAMES: readonly CollectionName[] = ["tables", "columns", "links", "namespaces", "containers", "fields", "keys", "indexes", "rules", "relations", "features"];

/** This function gives the records of one collection. A collection that the catalog does not have is empty. */
export function recordsIn<K extends CollectionName>(catalog: Catalog, collection: K): readonly CatalogRecords[K][] {
  return (catalog[collection] ?? []) as readonly CatalogRecords[K][];
}

/** What one shape permits. */
export interface ShapeForm {
  readonly settings: readonly (typeof CONTAINER_SETTINGS)[number][];
  /** The kinds of a field with no parent. */
  readonly roots: readonly FieldKind[];
  /** The kinds that a field of each kind can hold. */
  readonly nested: Readonly<Partial<Record<FieldKind, readonly FieldKind[]>>>;
  /** The collections of the other parts of a container. */
  readonly parts: readonly ("keys" | "indexes" | "rules")[];
  /** This field is `true` when a field of the shape can hold a relation. */
  readonly relations: boolean;
}

/** What each shape permits. A new shape is a new line. */
export const SHAPE_FORMS: Readonly<Record<Shape, ShapeForm>> = {
  table: { settings: [], roots: [], nested: {}, parts: ["keys", "indexes", "rules"], relations: true },
  document: { settings: ["timeLimit", "sizeLimit", "timeField"], roots: ["field"], nested: { field: ["field"] }, parts: ["keys", "indexes", "rules"], relations: true },
  key: { settings: ["timeLimit", "keyPattern", "valueType"], roots: [], nested: {}, parts: [], relations: false },
  file: { settings: ["timeLimit", "types", "maxBytes", "versions"], roots: ["field"], nested: {}, parts: [], relations: false },
  graph: { settings: [], roots: ["node", "edge"], nested: { node: ["field"], edge: ["field"], field: ["field"] }, parts: ["keys", "indexes", "rules"], relations: true },
  graphql: { settings: [], roots: ["type", "operation"], nested: { type: ["field"], field: ["argument"], operation: ["argument"] }, parts: [], relations: false },
  event: { settings: ["timeLimit"], roots: ["type"], nested: { type: ["field"] }, parts: [], relations: false },
  time: { settings: ["timeLimit", "summarySteps"], roots: ["type"], nested: { type: ["field"] }, parts: [], relations: false },
};

/** This function gives the type of the items of a list at each depth, or the type itself. */
function innermost(value: ValueType | undefined): ValueType | undefined {
  let type = value;
  while (type?.type === "array") type = type.items;
  return type;
}

/** This function tells if a field can hold nested fields. A document field holds them when its value is an object or a list of objects. */
export function holdsFields(shape: Shape, field: FieldRecord): boolean {
  if (SHAPE_FORMS[shape].nested[field.kind] === undefined) return false;
  return field.kind !== "field" || shape === "graphql" || innermost(field.value)?.type === "object";
}

/** The type of the value of each type of a column. A column of a different type can have each JSON value. */
const COLUMN_VALUES: Readonly<Record<string, ValueType>> = {
  "text": { type: "string" },
  "link": { type: "string", format: "uri-reference" },
  [REF_TYPE]: { type: "string" },
  "number": { type: "number" },
  "yes-no": { type: "boolean" },
  "date": { type: "string", format: "date" },
  [FILE_TYPE]: { type: "array", items: { type: "string" } },
  [VECTOR_TYPE]: { type: "array", items: { type: "number" } },
};

/** This function gives the type of the values of a column. A formula has the type of its result. */
export function valueOfColumn({ type, result }: Pick<ColumnRecord, "type" | "result">): ValueType {
  const name = type === FORMULA_TYPE ? (result ?? "") : type;
  return Object.hasOwn(COLUMN_VALUES, name) ? COLUMN_VALUES[name]! : {};
}

/** One container of a store, of any shape. */
export interface ContainerView {
  readonly id: string;
  readonly shape: Shape;
  readonly name: string;
  readonly title: string;
  readonly stored: string;
  readonly namespace?: string;
  /** The record of the container: a table record for the shape `table`. */
  readonly record: TableRecord | ContainerRecord;
}

/** One field of a container of any shape. */
export interface FieldView {
  readonly id: string;
  readonly container: string;
  readonly parent?: string;
  readonly kind: FieldKind;
  readonly name: string;
  readonly stored: string;
  readonly value: ValueType;
  readonly order: number;
  readonly required: boolean;
  /** The record of the field: a column record for the shape `table`. */
  readonly record: ColumnRecord | FieldRecord;
}

/** One relation of a store: a link between two tables, or a relation record. */
export interface RelationView {
  readonly id: string;
  readonly name: string;
  readonly left: RelationSide;
  readonly right: RelationSide;
  readonly cardinality: Cardinality;
  readonly record: LinkRecord | RelationRecord;
}

/** This function gives the live containers of a catalog: the tables and the views first, and then each other shape. */
export function containersOf(catalog: Catalog): ContainerView[] {
  const viewOf = (record: TableRecord | ContainerRecord, shape: Shape): ContainerView => ({ id: record.id, shape, name: record.name, title: record.title, stored: record.stored, record });
  return [
    ...catalog.tables.filter(isLive).map((record) => viewOf(record, "table")),
    ...recordsIn(catalog, "containers").filter(isLive).map((record) => ({ ...viewOf(record, record.shape), ...(record.namespace === undefined ? {} : { namespace: record.namespace }) })),
  ];
}

/** This function gives the live fields of a container in their order: the columns of a table, or the fields of each other shape. */
export function fieldsOf(catalog: Catalog, container: string): FieldView[] {
  const columns = catalog.columns.filter((column) => isLive(column) && column.table === container);
  const fields = recordsIn(catalog, "fields").filter((field) => isLive(field) && field.container === container);
  const views = [
    ...columns.map((record): FieldView => ({ id: record.id, container, kind: "field", name: record.name, stored: record.stored, value: valueOfColumn(record), order: record.order, required: record.required === true, record })),
    ...fields.map((record): FieldView => ({
      id: record.id,
      container,
      ...(record.parent === undefined ? {} : { parent: record.parent }),
      kind: record.kind,
      name: record.name,
      stored: record.stored,
      value: record.value ?? {},
      order: record.order,
      required: record.required === true,
      record,
    })),
  ];
  return views.sort((a, b) => a.order - b.order);
}

/** This function gives the live relations of a catalog: the links between the tables first, and then the relation records. */
export function relationsOf(catalog: Catalog): RelationView[] {
  return [
    ...catalog.links.filter(isLive).map((record): RelationView => ({ id: record.id, name: record.left.name ?? record.id, left: { container: record.left.table }, right: { container: record.right.table }, cardinality: record.cardinality, record })),
    ...recordsIn(catalog, "relations").filter(isLive).map((record): RelationView => ({ id: record.id, name: record.name, left: record.left, right: record.right, cardinality: record.cardinality, record })),
  ];
}
