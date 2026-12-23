/**
 * Random typed changes. fast-check draws the steps, and `changeOf` makes a change from a step and the catalog at that
 * time. Thus most changes fit, and a smaller list of steps gives a smaller walk.
 */

import fc from "fast-check";
import { applyChanges, COLLECTION_NAMES, CONTAINER_SHAPES, FORMULA_TYPE, isLive, recordsIn, REF_TYPE, SHAPE_COLLECTION_NAMES, SHAPE_FORMS, type AddRecord, type Catalog, type CatalogRecord, type ChangeProblem, type ColumnRecord, type EditCollection, type SchemaChange, type ShapeCollection, type ShapeRecords, type Stamp } from "../src/catalog/index.js";
import { SchemaChangeSchema } from "../src/types.js";
import { featureIn, placeOf, PREFIXES, sidesOf, valuesOf } from "./shapes.js";

/** The kinds of a change. A change of a new kind fails the typecheck until the list has it. */
export const OPS = Object.keys({
  "add-table": 0,
  "rename-table": 0,
  "drop-table": 0,
  "add-view": 0,
  "set-view": 0,
  "add-column": 0,
  "rename-column": 0,
  "set-column": 0,
  "move-column": 0,
  "drop-column": 0,
  "add-link": 0,
  "add-many-link": 0,
  "rename-end": 0,
  "set-link": 0,
  "drop-link": 0,
  "add-record": 0,
  "rename-record": 0,
  "edit-record": 0,
  "move-record": 0,
  "drop-record": 0,
  restore: 0,
  "set-records": 0,
} satisfies Record<SchemaChange["op"], 0>) as SchemaChange["op"][];

/** One step of a walk: the kind of the change, and the numbers that select its records and its fields. */
export interface Step {
  readonly op: SchemaChange["op"];
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly stamped: boolean;
}

/** A step adds or edits a record of a shape more often, because these changes work on many collections. */
export const steps: fc.Arbitrary<readonly Step[]> = fc.array(fc.record({ op: fc.constantFrom(...OPS, "add-record" as const, "add-record" as const, "edit-record" as const), a: fc.nat(99), b: fc.nat(99), c: fc.nat(99), stamped: fc.boolean() }), { maxLength: 14, size: "max" });

const NONE = "none000000";
const NAMES = ["Tasks", "people", "Owner", "due date", "état"];

/** This function gives the ids of the dropped parts of a record of a shape. It does not use the code of the changes. */
function droppedParts(catalog: Catalog, record: string): string[] {
  const all = COLLECTION_NAMES.flatMap((collection): readonly CatalogRecord[] => recordsIn(catalog, collection)).filter((one) => !isLive(one));
  const inside = (one: CatalogRecord & { readonly container?: string; readonly parent?: string }): boolean => {
    if (one.container === record || one.parent === record) return true;
    const parent = one.parent === undefined ? undefined : all.find(({ id }) => id === one.parent);
    return parent !== undefined && inside(parent);
  };
  return all.filter(inside).map(({ id }) => id);
}

/** This function makes a new record of a shape. In some catalogs, no container can hold the record. */
function newRecord(catalog: Catalog, { a, b, c }: Step, id: (prefix: string) => string, name: string): Pick<AddRecord, "collection" | "record"> {
  const collection = SHAPE_COLLECTION_NAMES[a % SHAPE_COLLECTION_NAMES.length]!;
  const containers = recordsIn(catalog, "containers").filter(isLive);
  const spaces = recordsIn(catalog, "namespaces").filter(isLive);
  const values = [...valuesOf(catalog)];
  const [container, own] = values[b % Math.max(1, values.length)] ?? [`ctr-${NONE}`, [`fld-${NONE}`]];
  const add = <K extends ShapeCollection>(kind: K, record: object): Pick<AddRecord, "collection" | "record"> => ({ collection: kind, record: { name, ...record } }) as Pick<AddRecord, "collection" | "record">;
  switch (collection) {
    case "namespaces":
      return add(collection, { id: id("nsp") });
    case "containers":
      return add(collection, { id: id("ctr"), shape: CONTAINER_SHAPES[b % CONTAINER_SHAPES.length], title: "A new container", ...(c % 2 === 0 && spaces.length > 0 ? { namespace: spaces[c % spaces.length]!.id } : {}) });
    case "fields": {
      const holders = containers.filter(({ shape }) => SHAPE_FORMS[shape].roots.length > 0);
      const holder = holders[b % Math.max(1, holders.length)];
      const place = holder === undefined ? { kind: "field" } : placeOf(catalog, holder, c, b)!;
      return add(collection, { id: id("fld"), container: holder?.id ?? `ctr-${NONE}`, ...place, ...(place.kind === "field" && holder?.shape !== "graphql" ? { value: { type: c % 3 === 0 ? "object" : "string" } } : {}), ...(b % 2 === 0 ? { order: b } : {}) });
    }
    case "keys":
      return add(collection, { id: id("key"), container, fields: own.slice(0, 1 + (c % 2)) });
    case "indexes":
      return add(collection, { id: id("idx"), container, fields: own.slice(0, 1), kind: "value" });
    case "rules":
      return add(collection, { id: id("rul"), container, ...(c % 2 === 0 ? { field: own[0] } : {}), schema: c % 7 === 0 ? { type: "no type" } : { title: name } });
    case "features":
      return add(collection, { id: id("fea"), ...(featureIn(catalog, b, c) ?? { kind: "sequence" }) });
    case "relations":
      return add(collection, { id: id("rel"), cardinality: "one-to-many", ...(sidesOf(catalog, b, c) ?? { left: { container }, right: { container }, via: own[0] }) });
  }
}

/** This function gives new values for a record of a shape. */
function newValues(catalog: Catalog, collection: EditCollection, record: CatalogRecord, n: number, c: number): object {
  const own = valuesOf(catalog).get((record as ShapeRecords["keys"]).container) ?? [];
  switch (collection) {
    case "containers":
      return { title: `Title ${n}`, ...((record as ShapeRecords["containers"]).shape === "file" ? { maxBytes: n + 1, types: null } : { timeLimit: null, keyPattern: null, ...((record as ShapeRecords["containers"]).shape === "time" ? { summarySteps: c % 2 === 0 ? null : [{ seconds: n + 1 }] } : {}) }) };
    case "fields":
      return c % 3 === 0 ? { required: true, value: { type: "number" } } : { required: null };
    case "keys":
      return c % 2 === 0 ? { fields: own.slice(-1) } : { primary: null };
    case "indexes":
      return { kind: "text", fields: own.slice(-2) };
    case "rules":
      return { field: null, schema: { title: `Rule ${n}` } };
    case "features":
      return (record as ShapeRecords["features"]).kind === "sequence" ? { sequence: { start: String(n) } } : { text: `(${n})` };
    case "relations":
      return { cardinality: "one-to-one" };
  }
}

/** This function makes a change for a catalog. `n` is the number of the step, so the ids and most names of new records are new. */
export function changeOf(catalog: Catalog, { op, a, b, c, stamped }: Step, n: number): SchemaChange {
  const stamp: { stamp?: Stamp } = stamped ? { stamp: { by: "carol", at: `2026-05-01T00:00:${String(n % 60).padStart(2, "0")}Z` } } : {};
  const id = (prefix: string, part = 0): string => `${prefix}-new${String(n).padStart(5, "0")}${String(part).padStart(2, "0")}`;
  // One name in five is short and can come two times, so that some changes break the rule C2.
  const name = c % 5 === 0 ? NAMES[b % NAMES.length]! : `new ${n} ${b}`;
  const pick = <T extends CatalogRecord>(records: readonly T[], at: number, prefix: string): string => (records.length === 0 ? `${prefix}-${NONE}` : records[at % records.length]!.id);
  const tables = catalog.tables.filter((table) => isLive(table) && table.kind === "table");
  const views = catalog.tables.filter((table) => isLive(table) && table.query !== undefined);
  const columns = catalog.columns.filter((column) => isLive(column));
  const plain = columns.filter(({ type }) => type !== REF_TYPE);
  const links = catalog.links.filter(isLive);
  const dropped = COLLECTION_NAMES.flatMap((collection): readonly CatalogRecord[] => recordsIn(catalog, collection)).filter((record) => !isLive(record));
  /** The live records of the shapes, with their collections. The number `a` first selects a collection, so each one has the same chance. */
  const filled = SHAPE_COLLECTION_NAMES.map((collection) => [collection, recordsIn(catalog, collection).filter((record) => isLive(record)) as readonly CatalogRecord[]] as const).filter(([, records]) => records.length > 0);
  const [shapeCollection, shapeRecords] = filled[a % Math.max(1, filled.length)] ?? ["containers", []];
  const table = pick(tables, a, "tbl");
  const other = pick(tables, b, "tbl");
  const onDelete = (["refuse", "clear", "cascade"] as const)[c % 3]!;
  const cardinality = b % 2 === 0 ? ("one-to-one" as const) : ("one-to-many" as const);
  const query = (of: string) => ({ from: { table: of, as: "a" }, select: columns.filter((column) => column.table === of).slice(0, b % 3).map((column) => ({ column: `a.${column.id}`, as: column.id })) });
  /** A formula that reads one column of its table, or no column. */
  const formula = (of: string, self?: string) => {
    const read: ColumnRecord | undefined = plain.filter((column) => column.table === of && column.id !== self)[0];
    return { result: "number", program: { tag: "call", op: "sum", args: read === undefined ? [] : [{ tag: "ref", path: [read.id] }] } };
  };
  switch (op) {
    case "add-table":
      return { op, id: id("tbl"), name, title: "A new table", ...stamp };
    case "rename-table":
      return { op, table: pick([...tables, ...catalog.tables.filter(isLive)], a, "tbl"), name, ...(b % 2 === 0 ? { title: `Title ${n}` } : {}), ...stamp };
    case "drop-table":
      return { op, table: pick(c % 2 === 0 ? tables : catalog.tables.filter(isLive), a, "tbl"), ...stamp };
    case "add-view":
      return { op, id: id("tbl"), name, title: "A new view", query: query(table), ...(c % 2 === 0 ? { kept: true } : {}), ...stamp };
    case "set-view":
      return { op, view: pick(views, a, "tbl"), ...(b % 2 === 0 ? { query: query(table) } : {}), ...(c % 2 === 0 ? { kept: b % 3 === 0 } : {}), ...stamp };
    case "add-column":
      return { op, id: id("col"), table, name, ...(a % 4 === 0 ? { type: FORMULA_TYPE, ...formula(table) } : { type: "text" }), ...(b % 2 === 0 ? { required: true } : {}), ...(c % 2 === 0 ? { order: c } : {}), ...stamp };
    case "rename-column":
      return { op, column: pick(columns, a, "col"), name, ...stamp };
    case "set-column": {
      const column = plain[a % Math.max(1, plain.length)];
      const type = column === undefined || b % 3 === 0 ? {} : b % 3 === 1 ? { type: "number" } : { type: FORMULA_TYPE, ...formula(column.table, column.id) };
      return { op, column: column?.id ?? `col-${NONE}`, ...type, ...(c % 3 === 0 ? {} : { required: c % 3 === 1 }), ...stamp };
    }
    case "move-column":
      return { op, column: pick(columns, a, "col"), order: b - c / 2, ...stamp };
    case "drop-column":
      return { op, column: pick(c % 8 === 0 ? columns : plain, a, "col"), ...stamp };
    case "add-link":
      return { op, id: id("lnk"), cardinality, left: { table, name }, right: { table: other, column: { id: id("col"), name: `back ${n}` } }, onDelete, ...stamp };
    case "add-many-link":
      return {
        op,
        id: id("lnk"),
        join: { id: id("tbl"), name: `join ${n}` },
        left: { table, name, column: { id: id("col", 1), name: "one" } },
        right: { table: other, name: `back ${n}`, column: { id: id("col", 2), name: "two" } },
        onDelete: onDelete === "cascade" ? "clear" : onDelete,
        ...stamp,
      };
    case "rename-end":
      return { op, link: pick(links, a, "lnk"), side: b % 4 === 0 ? "right" : "left", name, ...stamp };
    case "set-link":
      return { op, link: pick(links, a, "lnk"), ...(b % 3 === 0 ? {} : { cardinality }), ...(c % 4 === 0 ? {} : { onDelete }), ...stamp };
    case "drop-link":
      return { op, link: pick(links, a, "lnk"), ...stamp };
    case "add-record":
      return { op, ...newRecord(catalog, { op, a, b, c, stamped }, id, name), ...stamp } as SchemaChange;
    case "rename-record":
      return { op, record: pick(shapeRecords, b, "ctr"), name, ...stamp };
    case "edit-record": {
      const collection = shapeCollection === "namespaces" ? "containers" : shapeCollection;
      const record = recordsIn(catalog, collection).filter((one) => isLive(one))[b % Math.max(1, recordsIn(catalog, collection).filter((one) => isLive(one)).length)];
      return { op, collection, record: record?.id ?? `${PREFIXES[collection]}-${NONE}`, set: record === undefined ? {} : newValues(catalog, collection, record, n, c), ...stamp } as SchemaChange;
    }
    case "move-record": {
      const spaces = recordsIn(catalog, "namespaces").filter(isLive);
      if (a % 2 === 0) return { op, record: pick(recordsIn(catalog, "containers").filter(isLive), b, "ctr"), to: c % 2 === 0 ? null : pick(spaces, c, "nsp"), ...stamp };
      const fields = recordsIn(catalog, "fields").filter(isLive);
      const field = fields[b % Math.max(1, fields.length)];
      const beside = fields.filter(({ container, kind }) => container === field?.container && kind === "field");
      return { op, record: field?.id ?? `fld-${NONE}`, ...(c % 3 === 0 ? {} : { to: c % 3 === 1 ? null : pick(beside, c, "fld") }), ...(c % 3 === 2 ? {} : { order: b / 2 }), ...stamp };
    }
    case "drop-record":
      return { op, record: pick(shapeRecords, b, "ctr"), ...stamp };
    case "restore": {
      const record = pick(dropped, a, "tbl");
      // A container comes back with each part, or with no part.
      if (/^(nsp|ctr|fld|key|idx|rul|rel)-/.test(record)) return { op, record, parts: b % 3 === 0 ? [] : droppedParts(catalog, record), ...stamp };
      const joins = catalog.tables.filter((one) => one.dropped && one.link === record).map((one) => one.id);
      const parts = catalog.columns.filter((column) => column.dropped && column.id !== record && (column.link === record || column.table === record || joins.includes(column.table)));
      // A link comes back with each part. A table comes back with some of its plain columns.
      return { op, record, parts: record.startsWith("lnk") ? [...joins, ...parts.map((part) => part.id)] : parts.filter((part, at) => part.type !== REF_TYPE && at % 3 !== b % 3).map((part) => part.id), ...stamp };
    }
    case "set-records": {
      const column = plain[a % Math.max(1, plain.length)];
      const fresh: ColumnRecord = { id: id("col"), table, name: `whole ${n}`, stored: `whole ${n}`, type: "text", order: b, ...(c % 2 === 0 ? { required: false } : {}) };
      const fields = recordsIn(catalog, "fields").filter(isLive);
      const field = fields[b % Math.max(1, fields.length)];
      return { op, ...(field === undefined ? {} : { fields: [{ ...field, order: c, required: b % 2 === 0 }] }), columns: [...(column === undefined ? [] : [{ ...column, order: c, ...(b % 2 === 0 ? { required: false } : {}) }]), ...(c % 3 === 0 ? [] : [fresh])] };
    }
  }
}

/** A walk over a catalog: the changes that fit, the catalog after each one, and the problems of the others. */
export interface Walk {
  readonly changes: readonly SchemaChange[];
  readonly catalogs: readonly Catalog[];
  readonly after: Catalog;
  readonly refused: readonly { readonly change: SchemaChange; readonly problems: readonly ChangeProblem[] }[];
}

/** This function does the steps that fit. Each change has the correct form, so a refusal comes from a rule. */
export function walk(before: Catalog, list: readonly Step[], first = 0): Walk {
  const changes: SchemaChange[] = [];
  const catalogs: Catalog[] = [];
  const refused: { change: SchemaChange; problems: readonly ChangeProblem[] }[] = [];
  let after = before;
  for (const [n, step] of list.entries()) {
    const change = SchemaChangeSchema.parse(changeOf(after, step, first + n));
    const applied = applyChanges(after, [change]);
    if (applied.tag === "err") refused.push({ change, problems: applied.error });
    else {
      changes.push(change);
      after = applied.value;
      catalogs.push(after);
    }
  }
  return { changes, catalogs, after, refused };
}
