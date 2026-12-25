/**
 * Random valid catalogs with the records of each shape, and the breaks of the rules S1 to S6. As for the tables, fast-check
 * draws a plan and `withShapes` makes the records from it.
 */

import fc from "fast-check";
import { CONTAINER_SHAPES, FEATURE_FORMS, FEATURE_KINDS, FEATURES_WITH_ROWS, holdsFields, isLive, recordsIn, SHAPE_FORMS, type Catalog, type CatalogRecords, type CollectionName, type ContainerRecord, type FeatureKind, type FeatureRecord, type FieldKind, type FieldRecord, type ShapeCollection, type ShapeRecords, type ValueType } from "../src/catalog/index.js";
import { fullCatalogs, catalogs, type Break, type Broken } from "./arbitraries.js";

interface FieldPlan {
  readonly parent: number;
  readonly value: number;
  readonly kind: number;
  readonly dropped: boolean;
  readonly renamed: boolean;
}
interface ContainerPlan {
  readonly shape: ContainerRecord["shape"];
  readonly namespace: number;
  readonly settings: boolean;
  readonly dropped: boolean;
  readonly fields: readonly FieldPlan[];
}
interface PartPlan {
  readonly collection: "keys" | "indexes" | "rules";
  readonly container: number;
  readonly fields: readonly number[];
  readonly flag: boolean;
  readonly dropped: boolean;
}
interface RelationPlan {
  readonly left: number;
  readonly right: number;
  readonly dropped: boolean;
}
interface FeaturePlan {
  readonly kind: number;
  readonly container: number;
  readonly dropped: boolean;
}
interface ShapePlan {
  readonly namespaces: readonly { readonly dropped: boolean }[];
  readonly containers: readonly ContainerPlan[];
  readonly parts: readonly PartPlan[];
  readonly relations: readonly RelationPlan[];
  readonly features: readonly FeaturePlan[];
}

const fieldPlans: fc.Arbitrary<FieldPlan> = fc.record({ parent: fc.nat(9), value: fc.nat(9), kind: fc.nat(9), dropped: fc.boolean(), renamed: fc.boolean() });
const containerPlans: fc.Arbitrary<ContainerPlan> = fc.record({ shape: fc.constantFrom(...CONTAINER_SHAPES), namespace: fc.nat(3), settings: fc.boolean(), dropped: fc.boolean(), fields: fc.array(fieldPlans, { maxLength: 6 }) });
const partPlans: fc.Arbitrary<PartPlan> = fc.record({ collection: fc.constantFrom("keys", "indexes", "rules"), container: fc.nat(9), fields: fc.array(fc.nat(9), { minLength: 1, maxLength: 3 }), flag: fc.boolean(), dropped: fc.boolean() });
const relationPlans: fc.Arbitrary<RelationPlan> = fc.record({ left: fc.nat(9), right: fc.nat(9), dropped: fc.boolean() });
const featurePlans: fc.Arbitrary<FeaturePlan> = fc.record({ kind: fc.nat(9), container: fc.nat(9), dropped: fc.boolean() });
const shapePlans: fc.Arbitrary<ShapePlan> = fc.record({
  namespaces: fc.array(fc.record({ dropped: fc.boolean() }), { maxLength: 2 }),
  containers: fc.array(containerPlans, { maxLength: 4 }),
  parts: fc.array(partPlans, { maxLength: 5 }),
  relations: fc.array(relationPlans, { maxLength: 3 }),
  features: fc.array(featurePlans, { maxLength: 4 }),
});

const VALUES: readonly (ValueType | undefined)[] = [{ type: "object" }, undefined, { type: "string", format: "date" }, { type: "array", items: { type: "object" } }, { type: "number" }, { type: "array", items: { type: "array", items: { type: "string" } } }];
const SETTINGS: Readonly<Record<ContainerRecord["shape"], Partial<ContainerRecord>>> = {
  document: { timeLimit: { seconds: 60 } },
  key: { timeLimit: { seconds: 5 }, keyPattern: "^user:", valueType: { type: "object" } },
  file: { types: ["image/*"], maxBytes: 1000, versions: 3, timeLimit: { seconds: 5 } },
  graph: {},
  graphql: {},
  event: { timeLimit: { seconds: 60 } },
  time: { timeLimit: { seconds: 60 }, summarySteps: [{ seconds: 3600, keptSeconds: 86_400 }, { seconds: 86_400 }] },
};

/** The mutable lists of the records of the shapes. */
type Lists = { [K in ShapeCollection]: ShapeRecords[K][] };

/** The start of the ids of each collection. */
export const PREFIXES: Readonly<Record<CollectionName, string>> = { tables: "tbl", columns: "col", links: "lnk", namespaces: "nsp", containers: "ctr", fields: "fld", keys: "key", indexes: "idx", rules: "rul", relations: "rel", features: "fea" };

/** This function makes an id of a collection from a number. */
export const shapeId = (collection: CollectionName, n: number): string => `${PREFIXES[collection]}-${String(n).padStart(10, "0")}`;

const itemAt = <T>(items: readonly T[], n: number): T | undefined => (items.length === 0 ? undefined : items[n % items.length]);

/** The ids of the live values of each live container that can have a key. A table has its columns that are not formulas, and a container has its fields of the kind `field`. */
export function valuesOf(catalog: Catalog): Map<string, string[]> {
  const values = new Map<string, string[]>();
  for (const { id } of catalog.tables.filter((table) => isLive(table) && table.kind === "table")) values.set(id, catalog.columns.filter((column) => isLive(column) && column.table === id && column.type !== "formula").map((column) => column.id));
  for (const { id, shape } of recordsIn(catalog, "containers").filter(isLive)) if (SHAPE_FORMS[shape].parts.length > 0) values.set(id, recordsIn(catalog, "fields").filter((field) => isLive(field) && field.container === id && field.kind === "field").map((field) => field.id));
  for (const [id, own] of values) if (own.length === 0) values.delete(id);
  return values;
}

/** This function gives a correct place and a correct kind for a new field of a live container. */
export function placeOf(catalog: Pick<Catalog, "fields">, { id, shape }: Pick<ContainerRecord, "id" | "shape">, n: number, kind: number): Pick<FieldRecord, "parent" | "kind" | "operation"> | undefined {
  const holders = (catalog.fields ?? []).filter((field) => isLive(field) && field.container === id && holdsFields(shape, field));
  const parent = itemAt([undefined, ...holders], n);
  const own = itemAt<FieldKind>(parent === undefined ? SHAPE_FORMS[shape].roots : SHAPE_FORMS[shape].nested[parent.kind]!, kind);
  if (own === undefined) return undefined;
  return { kind: own, ...(parent === undefined ? {} : { parent: parent.id }), ...(own === "operation" ? { operation: "query" as const } : {}) };
}

/** This function gives a correct relation of a live container: the two sides and the field or the edge, or nothing. */
export function sidesOf(catalog: Catalog, a: number, b: number): Pick<ShapeRecords["relations"], "left" | "right" | "via"> | undefined {
  const live = recordsIn(catalog, "containers").filter(isLive);
  const right = itemAt(live.filter(({ shape }) => SHAPE_FORMS[shape].relations), a);
  if (right === undefined) return undefined;
  const fields = recordsIn(catalog, "fields").filter((field) => isLive(field) && field.container === right.id);
  if (right.shape !== "graph") {
    const via = itemAt(fields, b);
    const left = itemAt([...catalog.tables, ...live].filter(isLive), b)!;
    return via === undefined ? undefined : { left: { container: left.id }, right: { container: right.id }, via: via.id };
  }
  const via = itemAt(fields.filter(({ kind }) => kind === "edge"), b);
  const nodes = fields.filter(({ kind }) => kind === "node");
  if (via === undefined || nodes.length === 0) return undefined;
  return { left: { container: right.id, part: itemAt(nodes, a)!.id }, right: { container: right.id, part: itemAt(nodes, b)!.id }, via: via.id };
}

/** The fields of a correct feature of each kind. */
const FEATURE_FIELDS: Readonly<Record<FeatureKind, Partial<FeatureRecord>>> = {
  "table": { text: "(a INTEGER)" },
  "view": { text: "AS SELECT 1 AS a" },
  "kept-view": { text: "AS SELECT 1 AS a" },
  "check": { text: "1 < 2", position: 1 },
  "generated": { text: "1 + 1", type: "INTEGER", kept: true, options: "NOT NULL" },
  "sequence": { sequence: { start: "5", cycle: true } },
  "index": { text: "((1))", unique: true, where: "1 < 2" },
  "partition": { text: "PARTITION BY HASH (a)" },
  "trigger": { event: "AFTER INSERT", text: "BEGIN SELECT 1; END" },
  "routine": { routine: "function", arguments: "integer", text: "RETURN 1" },
  "type": { text: "AS ENUM ('a')" },
};

/** This function gives a correct kind and a correct place for a new feature, or nothing. */
export function featureIn(catalog: Catalog, kind: number, at: number): (Pick<FeatureRecord, "kind"> & Partial<FeatureRecord>) | undefined {
  const own = FEATURE_KINDS[kind % FEATURE_KINDS.length]!;
  const owners = [...catalog.tables.filter((one) => isLive(one) && one.kind === "table"), ...recordsIn(catalog, "features").filter((one) => isLive(one) && FEATURES_WITH_ROWS.includes(one.kind))];
  const owner = FEATURE_FORMS[own].owner === "needs" ? itemAt(owners, at) : undefined;
  if (FEATURE_FORMS[own].owner === "needs" && owner === undefined) return undefined;
  return { kind: own, ...(owner === undefined ? {} : { container: owner.id }), ...(own === "sequence" ? {} : { dialect: "sqlite" }), ...FEATURE_FIELDS[own] };
}

/** This function adds the records of a plan to a catalog of tables. */
function withShapes(catalog: Catalog, plan: ShapePlan): Catalog {
  let count = 0;
  const next = (): number => (count += 1);
  const lists: Lists = { namespaces: [], containers: [], fields: [], keys: [], indexes: [], rules: [], relations: [], features: [] };
  const drop = (dropped: boolean): { readonly dropped?: true } => (dropped ? { dropped } : {});
  for (const { dropped } of plan.namespaces) {
    const n = next();
    lists.namespaces.push({ id: shapeId("namespaces", n), name: `space${n}`, stored: `space${n}`, ...drop(dropped) });
  }
  for (const { shape, namespace, settings, dropped, fields } of plan.containers) {
    const n = next();
    const id = shapeId("containers", n);
    const home = itemAt([undefined, ...lists.namespaces.filter(isLive)], namespace);
    const at = lists.containers.push({ id, ...(home === undefined ? {} : { namespace: home.id }), shape, name: `store${n}`, title: `Store ${n}`, stored: `store${n}`, ...(settings ? SETTINGS[shape] : {}), ...drop(dropped) }) - 1;
    for (const field of fields) {
      const m = next();
      const place = placeOf(lists, { id, shape }, field.parent, field.kind);
      if (place === undefined) continue;
      const type = shape === "graphql" ? itemAt(lists.fields.filter((one) => isLive(one) && one.container === id && one.kind === "type"), field.value) : undefined;
      const value = itemAt(VALUES, field.value);
      const holder = shape === "graphql" ? (type === undefined ? {} : { of: type.id }) : value === undefined || place.kind !== "field" ? {} : { value };
      lists.fields.push({ id: shapeId("fields", m), container: id, ...place, name: field.renamed ? `Field${m}` : `field${m}`, stored: `field${m}`, ...holder, order: m, ...(field.renamed ? { required: true } : {}), ...drop(dropped || field.dropped) });
    }
    const start = lists.fields.find((field) => isLive(field) && field.container === id && field.kind === "field");
    if (shape !== "document" || !settings || dropped) continue;
    // A document container has a time limit, a size limit, or a field of the time with its time limit.
    const { timeLimit: _limit, ...plain } = lists.containers[at]!;
    if (start === undefined) lists.containers[at] = { ...plain, sizeLimit: { bytes: 4096, records: 5 } };
    else lists.containers[at] = { ...plain, timeLimit: { seconds: 60, field: start.id }, ...(fields[0]!.renamed ? { timeField: start.id } : {}) };
  }
  const values = [...valuesOf({ ...catalog, ...lists })];
  const timed = new Set(lists.containers.filter(({ timeField }) => timeField !== undefined).map(({ id }) => id));
  const primary = new Set<string>();
  for (const { collection, container, fields, flag, dropped } of plan.parts) {
    const [owner, own] = itemAt(values, container) ?? [];
    if (owner === undefined || own === undefined) continue;
    if (timed.has(owner) && (collection === "keys" || (collection === "indexes" && flag))) continue;
    const n = next();
    const common = { id: shapeId(collection, n), container: owner, name: `${collection}${n}`, ...drop(dropped) };
    const list = [...new Set(fields.map((field) => itemAt(own, field)!))];
    const first = flag && !dropped && !primary.has(owner);
    if (collection === "keys") lists.keys.push({ ...common, fields: list, ...(first ? { primary: true } : {}) });
    // An index with one field is an index of vectors for a part of the draws.
    else if (collection === "indexes" && list.length === 1 && n % 2 === 0) lists.indexes.push({ ...common, fields: list, kind: "vector", model: { name: `model-${n}`, dimensions: 2 } });
    else if (collection === "indexes") lists.indexes.push({ ...common, fields: list, kind: flag ? "text" : "value" });
    else lists.rules.push({ ...common, ...(flag ? { field: list[0]! } : {}), schema: flag ? { minLength: 1 } : { required: [list[0]!] } });
    if (collection === "keys" && first) primary.add(owner);
  }
  for (const { left, right, dropped } of plan.relations) {
    const sides = sidesOf({ ...catalog, ...lists }, right, left);
    if (sides === undefined) continue;
    const n = next();
    lists.relations.push({ id: shapeId("relations", n), name: `relation${n}`, ...sides, cardinality: "one-to-many", ...drop(dropped) });
  }
  for (const { kind, container: at, dropped } of plan.features) {
    const n = next();
    const place = featureIn({ ...catalog, ...lists }, kind, at);
    if (place !== undefined) lists.features.push({ id: shapeId("features", n), name: `feature${n}`, stored: `feature${n}`, ...place, ...drop(dropped) });
  }
  // Some tables are in a namespace. A view has none.
  const tables = catalog.tables.map((table, n) => {
    const home = table.kind === "table" || table.kind === "join" ? itemAt([undefined, ...lists.namespaces.filter(isLive)], n) : undefined;
    return home === undefined ? table : { ...table, namespace: home.id };
  });
  return { ...catalog, tables, ...Object.fromEntries(Object.entries(lists).filter(([, records]) => records.length > 0)) };
}

/** Random valid catalogs with records of the shapes. Each part can be empty. */
export const shapeCatalogs: fc.Arbitrary<Catalog> = fc.tuple(catalogs, shapePlans).map(([catalog, plan]) => withShapes(catalog, plan));

const field = (parent: number, kind: number, value = 0): FieldPlan => ({ parent, kind, value, dropped: false, renamed: false });
const container = (shape: ContainerRecord["shape"], fields: readonly FieldPlan[] = [], namespace = 0): ContainerPlan => ({ shape, namespace, settings: true, dropped: false, fields });

/** Random valid catalogs with a live record of each collection and a live container of each shape. */
export const fullShapeCatalogs: fc.Arbitrary<Catalog> = fc.tuple(fullCatalogs, shapePlans).map(([catalog, plan]) => {
  const made = withShapes(catalog, {
    namespaces: [{ dropped: false }, ...plan.namespaces],
    containers: [
      container("document", [field(0, 0), field(1, 0, 1), field(0, 0, 3)], 1),
      container("key"),
      container("file"),
      container("graph", [field(0, 0), field(0, 1), field(1, 0, 1)]),
      container("graphql", [field(0, 0), field(1, 0), field(0, 1), field(2, 0)]),
      container("event", [field(0, 0), field(1, 0, 4)]),
      container("time", [field(0, 0), field(1, 0, 1)]),
      ...plan.containers,
    ],
    parts: [
      ...(["keys", "indexes", "rules"] as const).flatMap((collection) => [2, 3].map((n): PartPlan => ({ collection, container: n, fields: [0, 1], flag: true, dropped: false }))),
      ...plan.parts,
    ],
    relations: [{ left: 0, right: 0, dropped: false }, { left: 0, right: 1, dropped: false }, ...plan.relations],
    features: [...FEATURE_KINDS.map((_kind, kind): FeaturePlan => ({ kind, container: 0, dropped: false })), ...plan.features],
  });
  return made;
});

/** This function writes one record of a collection again. */
const edit = <K extends CollectionName>(catalog: Catalog, collection: K, at: number, fields: Partial<CatalogRecords[K]>): Catalog => ({ ...catalog, [collection]: recordsIn(catalog, collection).map((record, index) => (index === at ? { ...record, ...fields } : record)) });
const add = <K extends CollectionName>(catalog: Catalog, collection: K, record: CatalogRecords[K]): Catalog => ({ ...catalog, [collection]: [...recordsIn(catalog, collection), record] });

type Rule = Break["rule"];
/** A break that changes the first live record that a test accepts. */
const edits = <K extends CollectionName>(rule: Rule, name: string, collection: K, test: (record: CatalogRecords[K], catalog: Catalog) => boolean, at: string, fields: (record: CatalogRecords[K], catalog: Catalog) => Partial<CatalogRecords[K]>): Break => ({
  rule,
  name,
  change: (catalog, pick) => {
    const records = recordsIn(catalog, collection);
    const place = pick(records.flatMap((record, index) => (isLive(record) && test(record, catalog) ? [index] : [])));
    return { catalog: edit(catalog, collection, place, fields(records[place]!, catalog)), pointer: `/${collection}/${place}${at}` };
  },
});
/** A break that adds one record. */
const adds = <K extends CollectionName>(rule: Rule, name: string, collection: K, at: string, record: (catalog: Catalog) => CatalogRecords[K]): Break => ({
  rule,
  name,
  change: (catalog): Broken => ({ catalog: add(catalog, collection, record(catalog)), pointer: `/${collection}/${recordsIn(catalog, collection).length}${at}` }),
});

const live = <K extends CollectionName>(catalog: Catalog, collection: K, test: (record: CatalogRecords[K]) => boolean = () => true): CatalogRecords[K] => recordsIn(catalog, collection).find((record) => isLive(record) && test(record))!;
const ofShape = (shape: ContainerRecord["shape"]) => (record: ContainerRecord): boolean => record.shape === shape;
const store = (catalog: Catalog, shape: ContainerRecord["shape"]): string => live(catalog, "containers", ofShape(shape)).id;
const inShape = (shape: ContainerRecord["shape"], kind?: FieldKind) => (record: FieldRecord, catalog: Catalog): boolean => catalog.containers!.find(({ id }) => id === record.container)!.shape === shape && (kind === undefined || record.kind === kind);
const freshField = (catalog: Catalog, shape: ContainerRecord["shape"], fields: Partial<FieldRecord>): FieldRecord => ({ id: "fld-fresh00000", container: store(catalog, shape), kind: "field", name: "fresh", stored: "fresh", order: 0, ...fields });
const freshContainer = (fields: Partial<ContainerRecord>): ContainerRecord => ({ id: "ctr-fresh00000", shape: "document", name: "fresh", title: "Fresh", stored: "fresh", ...fields });
const plainTable = (catalog: Catalog): string => live(catalog, "tables", ({ kind }) => kind === "table").id;
const always = (): boolean => true;
/** This function gives the first field of a document, or the first column of a table, that a record can name. */
const valueIn = (catalog: Catalog, owner: string): string => valuesOf(catalog).get(owner)![0]!;

/** A break that adds a container with a field of the time, and one part that the container cannot have. */
const timed = <K extends "keys" | "indexes">(name: string, collection: K, at: string, record: (container: string, field: string) => CatalogRecords[K]): Break => ({
  rule: "S1",
  name,
  change: (catalog) => {
    const field: FieldRecord = { id: "fld-fresh00000", container: "ctr-fresh00000", kind: "field", name: "fresh", stored: "fresh", order: 0 };
    const own = add(add(catalog, "containers", freshContainer({ timeField: field.id })), "fields", field);
    return { catalog: add(own, collection, record(field.container, field.id)), pointer: `/${collection}/${recordsIn(own, collection).length}${at}` };
  },
});

/** The breaks of the rules of the shapes. Each break gives a catalog that breaks its rule and no other rule. */
export const SHAPE_BREAKS: readonly Break[] = [
  adds("C1", "a container has the id of a container", "containers", "/id", (catalog) => freshContainer({ id: store(catalog, "key"), dropped: true })),
  edits("S1", "a file container has a pattern of keys", "containers", ofShape("file"), "/keyPattern", () => ({ keyPattern: "^a" })),
  edits("S1", "a graph has a time limit", "containers", ofShape("graph"), "/timeLimit", () => ({ timeLimit: { seconds: 1 } })),
  edits("S1", "a key container has steps of summaries", "containers", ofShape("key"), "/summarySteps", () => ({ summarySteps: [{ seconds: 60 }] })),
  edits("S1", "a step of the summaries is not longer than the step before it", "containers", ofShape("time"), "/summarySteps/1/seconds", () => ({ summarySteps: [{ seconds: 60 }, { seconds: 60, keptSeconds: 5 }] })),
  adds("S1", "a container has a size limit and a time limit", "containers", "/sizeLimit", () => freshContainer({ sizeLimit: { bytes: 1 }, timeLimit: { seconds: 1 } })),
  {
    rule: "S1",
    name: "the time limit starts at a different field",
    change: (catalog) => ({
      catalog: add(add(catalog, "containers", freshContainer({ timeField: "fld-fresh00000", timeLimit: { seconds: 1 } })), "fields", { id: "fld-fresh00000", container: "ctr-fresh00000", kind: "field", name: "fresh", stored: "fresh", order: 0 }),
      pointer: `/containers/${recordsIn(catalog, "containers").length}/timeLimit/field`,
    }),
  },
  timed("a container with a field of the time has a key", "keys", "/container", (container, id) => ({ id: "key-fresh00000", container, name: "fresh", fields: [id] })),
  timed("a container with a field of the time has an index of the words", "indexes", "/kind", (container, id) => ({ id: "idx-fresh00000", container, name: "fresh", fields: [id], kind: "text" })),
  edits("S1", "a field is a query", "fields", inShape("document"), "/operation", () => ({ operation: "query" }) as const),
  edits("S1", "an operation has no kind", "fields", inShape("graphql", "operation"), "", () => ({ operation: undefined }) as object),
  adds("S1", "a key container has a rule", "rules", "/container", (catalog) => ({ id: "rul-fresh00000", container: store(catalog, "key"), name: "fresh", schema: {} })),
  edits("S1", "a view has a namespace", "tables", ({ kind }) => kind === "view" || kind === "kept-view", "/namespace", (_view, catalog) => ({ namespace: live(catalog, "namespaces").id })),
  adds("S1", "a view has a rule", "rules", "/container", (catalog) => ({ id: "rul-fresh00000", container: live(catalog, "tables", ({ kind }) => kind === "view" || kind === "kept-view").id, name: "fresh", schema: {} })),
  adds("S1", "a relation is between two tables", "relations", "/right/container", (catalog) => ({ id: "rel-fresh00000", name: "fresh", left: { container: plainTable(catalog) }, right: { container: valuesOf(catalog).keys().next().value! }, via: valueIn(catalog, valuesOf(catalog).keys().next().value!), cardinality: "one-to-many" })),
  {
    rule: "S1",
    name: "a GraphQL schema holds a relation",
    change: (catalog) => {
      const via = recordsIn(catalog, "fields").find((one) => isLive(one) && inShape("graphql", "field")(one, catalog))!;
      return { catalog: add(catalog, "relations", { id: "rel-fresh00000", name: "fresh", left: { container: plainTable(catalog) }, right: { container: via.container }, via: via.id, cardinality: "one-to-many" }), pointer: `/relations/${catalog.relations!.length}/right/container` };
    },
  },
  edits("S1", "a relation of a graph starts in a table", "relations", ({ left }) => left.part !== undefined, "/left/container", (_relation, catalog) => ({ left: { container: plainTable(catalog), part: undefined } as never })),
  edits("S1", "a relation of a graph names no kind of nodes", "relations", ({ right }) => right.part !== undefined, "/right", ({ right }) => ({ right: { container: right.container } })),
  adds("S2", "two namespaces have one name", "namespaces", "/name", (catalog) => ({ id: "nsp-fresh00000", name: live(catalog, "namespaces").name.toUpperCase(), stored: "fresh" })),
  adds("S2", "a container has the name of a table", "containers", "/name", (catalog) => freshContainer({ name: live(catalog, "tables").name })),
  {
    rule: "S2",
    name: "a container has the name of a table of its namespace",
    change: (catalog) => {
      const at = catalog.tables.findIndex((table) => isLive(table) && table.kind === "table");
      const namespace = live(catalog, "namespaces").id;
      return { catalog: add(edit(catalog, "tables", at, { namespace }), "containers", freshContainer({ name: catalog.tables[at]!.name, namespace })), pointer: `/containers/${recordsIn(catalog, "containers").length}/name` };
    },
  },
  adds("S2", "two containers of one namespace have one name", "containers", "/name", (catalog) => freshContainer({ name: live(catalog, "containers", ({ namespace }) => namespace !== undefined).name, namespace: live(catalog, "containers", ({ namespace }) => namespace !== undefined).namespace! })),
  adds("S2", "two fields of one place have one name", "fields", "/name", (catalog) => freshField(catalog, "document", { name: live(catalog, "fields", (one) => one.container === store(catalog, "document") && one.parent === undefined).name })),
  adds("S2", "two keys of one container have one name", "keys", "/name", (catalog) => ({ ...live(catalog, "keys"), id: "key-fresh00000", primary: false })),
  adds("S2", "two relations have one name", "relations", "/name", (catalog) => ({ ...live(catalog, "relations"), id: "rel-fresh00000" })),
  adds("S3", "two namespaces have one stored name", "namespaces", "/stored", (catalog) => ({ id: "nsp-fresh00000", name: "fresh", stored: live(catalog, "namespaces").stored })),
  adds("S3", "a container has the stored name of a table", "containers", "/stored", (catalog) => freshContainer({ stored: catalog.tables[0]!.stored })),
  adds("S3", "two fields of one place have one stored name", "fields", "/stored", (catalog) => freshField(catalog, "graph", { kind: "node", stored: live(catalog, "fields", (one) => one.container === store(catalog, "graph") && one.parent === undefined).stored })),
  adds("S4", "a container names a namespace that is not live", "containers", "/namespace", () => freshContainer({ namespace: "nsp-none000000" })),
  edits("S4", "a table names a namespace that is not live", "tables", ({ kind }) => kind === "table", "/namespace", () => ({ namespace: "nsp-none000000" })),
  adds("S4", "a field names a table", "fields", "/container", (catalog) => freshField(catalog, "document", { container: plainTable(catalog) })),
  adds("S4", "a rule names a container that is not live", "rules", "/container", () => ({ id: "rul-fresh00000", container: "ctr-none000000", name: "fresh", schema: {} })),
  edits("S4", "a field of a document names a type", "fields", inShape("document"), "/of", (_field, catalog) => ({ of: live(catalog, "fields", ({ kind }) => kind === "type").id })),
  edits("S4", "a key names a field of a different container", "keys", always, "/fields/0", (key, catalog) => ({ fields: [valueIn(catalog, [...valuesOf(catalog).keys()].find((id) => id !== key.container)!)] })),
  edits("S4", "a field names a type that is a field", "fields", inShape("graphql", "field"), "/of", ({ id }) => ({ of: id })),
  edits("S4", "a relation of a document goes over a field that is not live", "relations", ({ left }) => left.part === undefined, "/via", () => ({ via: "fld-none000000" })),
  {
    rule: "S4",
    name: "a relation of a graph goes over a field",
    change: (catalog) => {
      const graph = store(catalog, "graph");
      const at = recordsIn(catalog, "relations").findIndex((one) => isLive(one) && one.right.container === graph);
      return { catalog: edit(catalog, "relations", at, { via: valueIn(catalog, graph) }), pointer: `/relations/${at}/via` };
    },
  },
  adds("S5", "a document holds a node", "fields", "/kind", (catalog) => freshField(catalog, "document", { kind: "node" })),
  adds("S5", "a text holds a field", "fields", "/parent", (catalog) => freshField(catalog, "graph", { parent: live(catalog, "fields", (one) => one.container === store(catalog, "graph") && one.kind === "field").id })),
  edits("S5", "a field is in itself", "fields", (one, catalog) => inShape("document")(one, catalog) && one.value?.type === "object", "/parent", ({ id }) => ({ parent: id })),
  edits("S6", "a key has no field", "keys", always, "/fields", () => ({ fields: [] })),
  edits("S6", "a key has one field two times", "keys", always, "/fields/1", ({ fields }) => ({ fields: [fields[0]!, fields[0]!] })),
  adds("S6", "a key of a table reads a formula", "keys", "/fields/0", (catalog) => {
    const formula = live(catalog, "columns", ({ type, table }) => type === "formula" && live(catalog, "tables", ({ id }) => id === table).kind === "table");
    return { id: "key-fresh00000", container: formula.table, name: "fresh", fields: [formula.id] };
  }),
  adds("S6", "a container has two primary keys", "keys", "/primary", (catalog) => ({ ...live(catalog, "keys", ({ primary }) => primary === true), id: "key-fresh00000", name: "fresh" })),
  edits("S6", "a rule has a schema that no checker reads", "rules", always, "/schema", () => ({ schema: { type: 5 } })),
  adds("S1", "a check is on its own", "features", "/container", () => ({ id: "fea-fresh00000", kind: "check", name: "fresh", stored: "fresh", dialect: "sqlite", text: "1" })),
  adds("S1", "a view is a part of a table", "features", "/container", (catalog) => ({ id: "fea-fresh00000", kind: "view", container: plainTable(catalog), name: "fresh", stored: "fresh", dialect: "sqlite", text: "AS SELECT 1" })),
  edits("S1", "a view has an event", "features", ({ kind }) => kind === "view", "/event", () => ({ event: "AFTER INSERT" })),
  adds("S2", "two features of one kind have one name", "features", "/name", (catalog) => ({ ...live(catalog, "features"), id: "fea-fresh00000", stored: "fresh" })),
  adds("S3", "two features of one kind have one stored name", "features", "/stored", (catalog) => ({ ...live(catalog, "features"), id: "fea-fresh00000", name: "fresh" })),
  edits("S4", "an index is a part of a sequence", "features", ({ kind }) => kind === "index", "/container", (_index, catalog) => ({ container: live(catalog, "features", ({ kind }) => kind === "sequence").id })),
  adds("S6", "a view has no text", "features", "", () => ({ id: "fea-fresh00000", kind: "view", name: "fresh", stored: "fresh" })),
  adds("S6", "a text of a store names no store", "features", "", () => ({ id: "fea-fresh00000", kind: "view", name: "fresh", stored: "fresh", text: "AS SELECT 1" })),
  edits("S6", "an index of vectors has no model", "indexes", always, "/model", ({ fields }) => ({ kind: "vector" as const, fields: fields.slice(0, 1), model: undefined as never })),
  adds("S6", "an index of vectors has two fields", "indexes", "/fields", (catalog) => {
    const [container, own] = [...valuesOf(catalog)].find(([, fields]) => fields.length > 1)!;
    return { id: "idx-fresh00000", container, name: "fresh", fields: own.slice(0, 2), kind: "vector", model: { name: "small-1", dimensions: 2 } };
  }),
  edits("S6", "an index of texts has a model", "indexes", always, "/model", () => ({ kind: "text" as const, model: { name: "small-1", dimensions: 2 } })),
  edits("S6", "a pattern is not a regular expression", "containers", ofShape("key"), "/keyPattern", () => ({ keyPattern: "(" })),
];
