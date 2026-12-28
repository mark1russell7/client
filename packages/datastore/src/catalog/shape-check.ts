/**
 * The checks S1 to S6 of the records of the shapes, as plain functions. They read what each shape permits from
 * `SHAPE_FORMS`, so a new shape needs no new check.
 */

import { isErr } from "@mark1russell7/optional";
import { schemaChecker } from "@mark1russell7/optional/schema";
import { folded, groupsOf, liveMap, liveOf, place, repeated, type Found, type NameUse, type Placed } from "./placed.js";
import { FORMULA_TYPE, type Catalog, type CatalogRecord, type ColumnRecord, type TableRecord } from "./records.js";
import { namespaceOf, refsOf, type ShapeRef } from "./shape-refs.js";
import { CONTAINER_SETTINGS, FEATURE_FORMS, FEATURE_PARTS, featurePlace, FEATURES_WITH_ROWS, holdsFields, recordsIn, SHAPE_COLLECTION_NAMES, SHAPE_COLLECTIONS, SHAPE_FORMS, type ContainerRecord, type FieldRecord, type ShapeCollection, type ShapeRecords, type Shape } from "./shapes.js";

/** The rules of the records of the shapes: the text tells what each rule holds. */
export const SHAPE_RULES = {
  S1: "A shape permits each record, each setting and each part of its container.",
  S2: "A live name is in its place one time.",
  S3: "A live stored name is in its place one time.",
  S4: "Each reference names a live record of the correct kind.",
  S5: "A nested field is in a field that can hold it, with no loop.",
  S6: "A key and an index have different fields with a value, an index of vectors has a model, a rule and a pattern are readable, and a feature has its texts.",
} as const;

/** The live records of the shapes, as the checks read them. */
interface ShapeIndex {
  readonly live: { readonly [K in ShapeCollection]: readonly Placed<ShapeRecords[K]>[] };
  readonly tables: readonly Placed<TableRecord>[];
  readonly liveTables: ReadonlyMap<string, TableRecord>;
  readonly columns: ReadonlyMap<string, ColumnRecord>;
  readonly namespaces: ReadonlySet<string>;
  readonly containers: ReadonlyMap<string, ContainerRecord>;
  readonly fields: ReadonlyMap<string, FieldRecord>;
  /** The ids of the features with rows. */
  readonly rows: ReadonlySet<string>;
}

function indexOf(catalog: Catalog): ShapeIndex {
  const live = Object.fromEntries(SHAPE_COLLECTION_NAMES.map((collection) => [collection, liveOf(place(collection, recordsIn(catalog, collection)))])) as unknown as ShapeIndex["live"];
  const tables = place("tables", catalog.tables);
  return {
    live,
    tables,
    liveTables: liveMap(tables),
    columns: liveMap(place("columns", catalog.columns)),
    namespaces: new Set(live.namespaces.map(({ record }) => record.id)),
    containers: liveMap(live.containers),
    fields: liveMap(live.fields),
    rows: new Set(live.features.filter(({ record }) => FEATURES_WITH_ROWS.includes(record.kind)).map(({ record }) => record.id)),
  };
}

/** This function gives the shape of a live container, or nothing. */
const shapeOf = ({ containers, liveTables }: ShapeIndex, id: string): Shape | undefined => containers.get(id)?.shape ?? (liveTables.has(id) ? "table" : undefined);

/**
 * A container with a size limit or a field of the time keeps its records in blocks. A block has the order of the writes or
 * of the time. Thus the two settings do not go together, and some parts have no place in the blocks.
 */
function* blocks({ containers, keys, indexes }: ShapeIndex["live"]): Generator<Found> {
  const timed = new Set<string>();
  for (const { record, path } of containers) {
    const { id, sizeLimit, timeField, timeLimit } = record;
    if (timeField !== undefined) timed.add(id);
    if (sizeLimit !== undefined && (timeLimit !== undefined || timeField !== undefined)) yield { record: id, path: [...path, "sizeLimit"], message: "A container has a size limit or a time setting, but not the two." };
    if (timeField !== undefined && timeLimit !== undefined && timeLimit.field !== timeField) yield { record: id, path: [...path, "timeLimit", "field"], message: "The time limit of a container with a field of the time starts at this field." };
  }
  for (const { record, path } of keys) if (timed.has(record.container)) yield { record: record.id, path: [...path, "container"], message: "A container with a field of the time has no key." };
  for (const { record, path } of indexes) if (timed.has(record.container) && record.kind === "text") yield { record: record.id, path: [...path, "kind"], message: "A container with a field of the time has no index of the words." };
}

/** S1: the shape of a container permits its settings, its parts and the fields of each record. */
function* permitted(index: ShapeIndex): Generator<Found> {
  const { live, liveTables, tables } = index;
  for (const { record, path } of liveOf(tables)) {
    if (record.namespace !== undefined && record.kind !== "table" && record.kind !== "join") yield { record: record.id, path: [...path, "namespace"], message: "A view has no namespace." };
  }
  for (const { record, path } of live.containers) {
    for (const setting of CONTAINER_SETTINGS) {
      if (record[setting] !== undefined && !SHAPE_FORMS[record.shape].settings.includes(setting)) yield { record: record.id, path: [...path, setting], message: `The shape "${record.shape}" has no setting ${setting}.` };
    }
  }
  yield* blocks(live);
  for (const { record, path } of live.containers) {
    const steps = record.summarySteps ?? [];
    const at = steps.findIndex(({ seconds }, n) => n > 0 && seconds <= steps[n - 1]!.seconds);
    if (at > 0) yield { record: record.id, path: [...path, "summarySteps", at, "seconds"], message: "Each step of the summaries covers more time than the step before it." };
  }
  for (const { record, path } of live.fields) {
    if (record.operation !== undefined && record.kind !== "operation") yield { record: record.id, path: [...path, "operation"], message: "Only an operation is a query, a mutation or a subscription." };
    if (record.operation === undefined && record.kind === "operation") yield { record: record.id, path, message: "An operation is a query, a mutation or a subscription." };
  }
  for (const part of ["keys", "indexes", "rules"] as const) {
    for (const { record, path } of live[part]) {
      const shape = shapeOf(index, record.container);
      const kind = liveTables.get(record.container)?.kind ?? "table";
      const what = SHAPE_COLLECTIONS[part];
      if (shape !== undefined && !SHAPE_FORMS[shape].parts.includes(part)) yield { record: record.id, path: [...path, "container"], message: `The shape "${shape}" has no ${what}.` };
      else if (kind !== "table") yield { record: record.id, path: [...path, "container"], message: `A table of the kind "${kind}" has no ${what} record.` };
    }
  }
  for (const { record, path } of live.features) {
    const { owner, parts } = FEATURE_FORMS[record.kind];
    if ((owner === "needs") !== (record.container !== undefined)) yield { record: record.id, path: [...path, "container"], message: `A feature of the kind "${record.kind}" ${owner === "needs" ? "is a part of a table" : "is not a part of a table"}.` };
    for (const part of FEATURE_PARTS) if (record[part] !== undefined && !parts.includes(part)) yield { record: record.id, path: [...path, part], message: `A feature of the kind "${record.kind}" has no field ${part}.` };
  }
  for (const { record, path } of live.relations) {
    const { id, left, right } = record;
    const shape = shapeOf(index, right.container);
    if (shape === undefined) continue;
    if (!SHAPE_FORMS[shape].relations) yield { record: id, path: [...path, "right", "container"], message: `A container of the shape "${shape}" holds no relation.` };
    if (shape === "table" && shapeOf(index, left.container) === "table") yield { record: id, path: [...path, "right", "container"], message: "A relation between two tables is a link." };
    if (shape !== "graph") continue;
    if (left.container !== right.container) yield { record: id, path: [...path, "left", "container"], message: "The two sides of a relation of a graph are in the same graph." };
    for (const side of ["left", "right"] as const) if (record[side].part === undefined) yield { record: id, path: [...path, side], message: "A relation of a graph names a kind of nodes on each side." };
  }
}

/** The place of the names of a container with no namespace. The names of all tables are in it, because a query finds a table with no namespace. */
const FIRST = "";

/** This function gives a problem for each container with the name of a container or a table in the same namespace. The rules C2 and C3 compare two tables. */
function* repeatedContainers({ live }: ShapeIndex, tables: readonly Placed<TableRecord>[], field: "name" | "stored", words: string): Generator<Found> {
  const useOf = ({ record, path }: Placed<TableRecord | ContainerRecord>): NameUse => ({ record: record.id, path: [...path, field], name: record[field] });
  const places = groupsOf(live.containers, ({ record }) => record.namespace ?? FIRST);
  for (const [namespace, containers] of places) {
    const found = repeated([...tables.filter(({ record }) => namespace === FIRST || record.namespace === namespace), ...containers].map(useOf), (name) => `Two containers of one namespace have the ${words} "${name}".`);
    for (const problem of found) if (problem.path[0] === "containers") yield problem;
  }
}

/** This function gives a key for the place of a field: its parent, or its container. */
const placeOfField = ({ container, parent }: FieldRecord): string => parent ?? container;

/** The names of fields are keys of documents, so a capital letter makes a difference. */
const exact = (name: string): string => name;

/** S2: the names of the live records of one place are different. */
function* uniqueNames(index: ShapeIndex): Generator<Found> {
  const { live, tables } = index;
  const useOf = ({ record, path }: Placed<ShapeRecords[ShapeCollection]>): NameUse => ({ record: record.id, path: [...path, "name"], name: record.name });
  yield* repeated(live.namespaces.map(useOf), (name) => `Two live namespaces have the name "${name}".`);
  yield* repeatedContainers(index, liveOf(tables), "name", "name");
  for (const fields of groupsOf(live.fields, ({ record }) => placeOfField(record)).values()) yield* repeated(fields.map(useOf), (name) => `Two live fields of one place have the name "${name}".`, exact);
  for (const part of ["keys", "indexes", "rules"] as const) {
    const places = groupsOf<Placed<ShapeRecords[typeof part]>>(live[part], ({ record }) => record.container);
    for (const [container, own] of places) yield* repeated(own.map(useOf), (name) => `Two live ${part} of the container ${container} have the name "${name}".`);
  }
  yield* repeated(live.relations.map(useOf), (name) => `Two live relations have the name "${name}".`);
  for (const own of groupsOf(live.features, ({ record }) => featurePlace(record)).values()) yield* repeated(own.map(useOf), (name) => `Two live features of one kind and one place have the name "${name}".`);
}

/** S3: the stored names of the live records of one place are different. A dropped table keeps its stored name too. */
function* uniqueStoredNames(index: ShapeIndex): Generator<Found> {
  const { live, tables } = index;
  const useOf = ({ record, path }: Placed<ShapeRecords["namespaces" | "fields" | "features"]>): NameUse => ({ record: record.id, path: [...path, "stored"], name: record.stored });
  yield* repeated(live.namespaces.map(useOf), (name) => `Two live namespaces have the stored name "${name}".`, folded);
  yield* repeatedContainers(index, tables, "stored", "stored name");
  for (const fields of groupsOf(live.fields, ({ record }) => placeOfField(record)).values()) yield* repeated(fields.map(useOf), (name) => `Two live fields of one place have the stored name "${name}".`, exact);
  for (const own of groupsOf(live.features, ({ record }) => featurePlace(record)).values()) yield* repeated(own.map(useOf), (name) => `Two live features of one kind and one place have the stored name "${name}".`, exact);
}

/** This function gives the words of the problem of a reference, or nothing. */
function refProblem({ namespaces, containers, liveTables, columns, fields, rows }: ShapeIndex, ref: ShapeRef): string | undefined {
  switch (ref.want) {
    case "namespace":
      return namespaces.has(ref.id) ? undefined : `No live namespace has the id "${ref.id}".`;
    case "container":
      return containers.has(ref.id) ? undefined : `No live container has the id "${ref.id}".`;
    case "any container":
      return containers.has(ref.id) || liveTables.has(ref.id) ? undefined : `No live container or table has the id "${ref.id}".`;
    case "rows":
      return liveTables.has(ref.id) || rows.has(ref.id) ? undefined : `No live table and no live feature with rows has the id "${ref.id}".`;
    case "field": {
      const field = fields.get(ref.id);
      const container = field?.container ?? columns.get(ref.id)?.table;
      if (container !== ref.container) return `No live field or column of the container ${ref.container} has the id "${ref.id}".`;
      const kind = field?.kind ?? "field";
      return ref.kinds.includes(kind) ? undefined : `The record ${ref.id} is of the kind "${kind}", and this place needs the kind ${ref.kinds.join(" or ")}.`;
    }
  }
}

/** S4: each reference of a live record names a live record of the correct kind. */
function* liveRefs(index: ShapeIndex): Generator<Found> {
  const named = function* ({ record, path }: Placed<CatalogRecord>, refs: readonly ShapeRef[]): Generator<Found> {
    for (const ref of refs) {
      const message = refProblem(index, ref);
      if (message !== undefined) yield { record: record.id, path: [...path, ...ref.path], message };
    }
  };
  for (const table of liveOf(index.tables)) yield* named(table, namespaceOf(table.record));
  for (const collection of SHAPE_COLLECTION_NAMES) for (const one of index.live[collection]) yield* named(one, refsOf(collection, one.record as never));
  // A graph has edges for its relations, and each other shape has fields.
  for (const { record, path } of index.live.relations) {
    const via = index.fields.get(record.via)?.kind ?? "field";
    const isGraph = shapeOf(index, record.right.container) === "graph";
    if (index.fields.get(record.via)?.container === record.right.container && (via === "edge") !== isGraph) yield { record: record.id, path: [...path, "via"], message: isGraph ? "A relation of a graph goes over a kind of edges." : "A relation goes over a field." };
  }
}

/** S5: each field is in a field or a container that can hold its kind, and no field is in itself. */
function* nesting(index: ShapeIndex): Generator<Found> {
  const { live, containers, fields } = index;
  for (const { record, path } of live.fields) {
    const { id, container, parent, kind } = record;
    const shape = containers.get(container)?.shape;
    if (shape === undefined) continue;
    const form = SHAPE_FORMS[shape];
    if (parent === undefined) {
      if (!form.roots.includes(kind)) yield { record: id, path: [...path, "kind"], message: `The first level of the shape "${shape}" has no ${kind}.` };
      continue;
    }
    const holder = fields.get(parent);
    if (holder === undefined) continue;
    if (!holdsFields(shape, holder) || form.nested[holder.kind]?.includes(kind) !== true) yield { record: id, path: [...path, "parent"], message: `The ${holder.kind} "${holder.name}" holds no ${kind}.` };
    const seen = new Set<string>();
    let next: FieldRecord | undefined = holder;
    while (next !== undefined && next.id !== id && !seen.has(next.id)) {
      seen.add(next.id);
      next = next.parent === undefined ? undefined : fields.get(next.parent);
    }
    if (next?.id === id) yield { record: id, path: [...path, "parent"], message: "A field is not in itself." };
  }
}

/** This function tells if a text is a regular expression. */
function isPattern(text: string): boolean {
  try {
    return new RegExp(text, "u") instanceof RegExp;
  } catch {
    return false;
  }
}

/** S6: the lists of the keys and the indexes have different fields with a value, and each rule and each pattern is readable. */
function* readableParts(index: ShapeIndex): Generator<Found> {
  const { live, columns } = index;
  for (const part of ["keys", "indexes"] as const) {
    for (const { record, path } of live[part]) {
      if (record.fields.length === 0) yield { record: record.id, path: [...path, "fields"], message: `The ${SHAPE_COLLECTIONS[part]} has one field or more.` };
      for (const [n, id] of record.fields.entries()) {
        if (record.fields.indexOf(id) !== n) yield { record: record.id, path: [...path, "fields", n], message: `The field ${id} is in the list one time.` };
        else if (columns.get(id)?.type === FORMULA_TYPE) yield { record: record.id, path: [...path, "fields", n], message: "A formula has no value in the store." };
      }
    }
  }
  for (const { record, path } of live.indexes) {
    const isVector = record.kind === "vector";
    if (isVector !== (record.model !== undefined)) yield { record: record.id, path: [...path, "model"], message: isVector ? "An index of vectors names the model of its vectors." : "Only an index of vectors has a model." };
    if (isVector && record.fields.length > 1) yield { record: record.id, path: [...path, "fields"], message: "An index of vectors has one field." };
  }
  for (const [, ...more] of groupsOf(live.keys, ({ record }) => (record.primary === true ? record.container : undefined)).values()) {
    for (const { record, path } of more) yield { record: record.id, path: [...path, "primary"], message: "A container has one primary key at most." };
  }
  for (const { record, path } of live.rules) {
    const read = schemaChecker(record.schema);
    if (isErr(read)) for (const { pointer, problem } of read.error) yield { record: record.id, path: [...path, "schema"], message: `The schema has a problem at "${pointer}": ${problem.replace(/\.?$/, ".")}` };
  }
  for (const { record, path } of live.features) {
    for (const part of FEATURE_FORMS[record.kind].needs) if (record[part] === undefined) yield { record: record.id, path, message: `A feature of the kind "${record.kind}" has the field ${part}.` };
    if (record.text !== undefined && record.dialect === undefined) yield { record: record.id, path, message: "A text of a store has the field dialect with the kind of the store." };
  }
  for (const { record, path } of live.containers) {
    if (record.keyPattern !== undefined && !isPattern(record.keyPattern)) yield { record: record.id, path: [...path, "keyPattern"], message: "The pattern is not a regular expression." };
  }
}

const CHECKS = { S1: permitted, S2: uniqueNames, S3: uniqueStoredNames, S4: liveRefs, S5: nesting, S6: readableParts } as const satisfies Record<keyof typeof SHAPE_RULES, (index: ShapeIndex) => Iterable<Found>>;

/** This function gives the problems of the records of the shapes, each with its rule. A catalog of tables with no namespace has no such record and no problem. */
export function* shapeProblems(catalog: Catalog): Generator<Found & { readonly rule: keyof typeof SHAPE_RULES }> {
  if (SHAPE_COLLECTION_NAMES.every((collection) => recordsIn(catalog, collection).length === 0) && catalog.tables.every(({ namespace }) => namespace === undefined)) return;
  const index = indexOf(catalog);
  for (const [rule, check] of Object.entries(CHECKS)) for (const found of check(index)) yield { rule: rule as keyof typeof SHAPE_RULES, ...found };
}
