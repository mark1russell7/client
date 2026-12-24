/** The counts of a plan: the rows of a container, and the values of a field that a step loses. A count changes nothing. */

import type { SchemaChange } from "../catalog/change.js";
import { FORMULA_TYPE, isLive, type Catalog, type ColumnRecord } from "../catalog/records.js";
import { containersOf, recordsIn, type ContainerView } from "../catalog/shapes.js";
import type { FileMetadata } from "../contract/bucket.js";
import type { Datastore } from "../contract/datastore.js";
import { valuesAt } from "../document/check.js";
import { addPaths, documentForms, type DocumentField, type DocumentPath } from "../document/form.js";
import { PAGE_LIMIT, type PageOptions } from "../contract/key-space.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { graphForms, type GraphKind } from "../graph/form.js";

/** The data that a step takes from the people: the values of one field, or the records of a full container. */
export interface StepLoss {
  /** The id and the name of the container. */
  readonly container: string;
  readonly name: string;
  /** The id and the name of the field. A loss of a full container has no field. */
  readonly field?: string;
  readonly fieldName?: string;
  /** The count of the values that go, or of the records of the container. `null` tells that no program of the store can count them. */
  readonly values: number | null;
}

/** The rows of one container that the store or the core reads or writes for a step. */
export interface StepRows {
  readonly container: string;
  readonly name: string;
  readonly rows: number | null;
}

/** A part of a catalog that a step takes from the people. */
export interface LostPart {
  readonly container: ContainerView;
  readonly column?: ColumnRecord;
  readonly field?: { readonly id: string; readonly name: string };
}

/** This function tells if the store has values for a column. A formula has none. */
const hasValues = (column: ColumnRecord): boolean => isLive(column) && column.type !== FORMULA_TYPE;

/** This function gives the parts that are in the first catalog and not in the next one: full containers, and fields of the other containers. */
export function lostParts(before: Catalog, after: Catalog): LostPart[] {
  const left = new Set(containersOf(after).map(({ id }) => id));
  const columns = new Map(after.columns.map((column) => [column.id, column]));
  const fields = new Map(recordsIn(after, "fields").map((field) => [field.id, field]));
  return containersOf(before).flatMap((container): LostPart[] => {
    // A view has no rows of its own.
    if ("kind" in container.record && container.record.kind === "view") return [];
    if (!left.has(container.id)) return [{ container }];
    return [
      ...before.columns.filter((column) => column.table === container.id && hasValues(column) && !hasValues(columns.get(column.id)!)).map((column) => ({ container, column })),
      ...recordsIn(before, "fields")
        .filter((field) => field.container === container.id && isLive(field) && !isLive(fields.get(field.id)!))
        .map((field) => ({ container, field })),
    ];
  });
}

/** This function gives `null` for a count that no program of the store can do, for example a list of the keys. */
async function orUnknown(count: () => Promise<number>): Promise<number | null> {
  try {
    return await count();
  } catch (error) {
    if (error instanceof DatastoreRefusal) return null;
    throw error;
  }
}

/** One record of a page: its name, and the count that it adds. */
type Counted = readonly [name: string, count: number];

/** This function adds the counts of the records of a container, page after page. */
async function addPages(page: (options: PageOptions) => Promise<readonly Counted[]>): Promise<number> {
  let total = 0;
  for (let after: string | undefined; ; ) {
    const records = await page({ limit: PAGE_LIMIT, ...(after === undefined ? {} : { after }) });
    for (const [, count] of records) total += count;
    if (records.length < PAGE_LIMIT) return total;
    after = records.at(-1)![0];
  }
}

/** This function gives the place of a field in the documents of a level, or nothing. */
function placeIn(level: readonly DocumentField[], field: string): DocumentPath | undefined {
  const paths = new Map<string, DocumentPath>();
  addPaths(paths, level, [], 0);
  return paths.get(field);
}

/** The counts of the data of a store. Each count is done one time for a plan. */
export interface Counts {
  /** This function gives the count of the records of a container. */
  readonly records: (container: ContainerView) => Promise<number | null>;
  /** This function gives the count of the values of a column. An empty cell is not a value. */
  readonly values: (container: ContainerView, column: ColumnRecord) => Promise<number | null>;
  /**
   * This function gives the count of the values of a field of documents, nodes, edges or files. A field in the items of a list
   * has a value for each item, and a list is one value. A dropped kind of nodes or edges has the count of its entries.
   */
  readonly fields: (container: ContainerView, field: string) => Promise<number | null>;
}

/** This function gives the counts of an open store. A container and a column that the store does not have at this time have no data. */
export function countsOf(store: Datastore<SchemaChange>): Counts {
  const now = store.catalog;
  const live = new Map(containersOf(now).map((container) => [container.id, container]));
  const columns = new Map(now.columns.map((column) => [column.id, column]));
  const fields = new Map(recordsIn(now, "fields").map((field) => [field.id, field]));
  const known = new Map<string, Promise<number | null>>();
  const once = (id: string, count: () => Promise<number>): Promise<number | null> => {
    const found = known.get(id) ?? orUnknown(count);
    known.set(id, found);
    return found;
  };
  /** This function tells if the store has a container at this time. A dropped container keeps its data, and a restore can come before the step. No call reads it. */
  const isOpen = (id: string): boolean => {
    if (live.has(id)) return true;
    if ([...now.tables, ...recordsIn(now, "containers")].some((record) => record.id === id)) throw new DatastoreRefusal("NO_TABLE", `The container ${id} is dropped`);
    return false;
  };
  const inDocuments = (id: string, countOf: (value: unknown) => number): Promise<number> => addPages(async (page) => (await store.documents(id).list(page)).map((entry) => [entry.id, countOf(entry.value)]));
  const inFiles = (id: string, countOf: (metadata: FileMetadata) => number): Promise<number> => addPages(async (page) => (await store.bucket(id).list(page)).map(({ name, metadata = {} }) => [name, countOf(metadata)]));
  const inKind = (id: string, { id: own, kind }: GraphKind, countOf: (value: unknown) => number): Promise<number> =>
    addPages(async (page) => (await (kind === "node" ? store.graph(id).nodes(own) : store.graph(id).edges(own)).list(page)).map((entry) => [entry.id, countOf(entry.value)]));
  const kindsOf = (id: string): readonly GraphKind[] => graphForms(now).get(id)!.kinds;
  const each = (): number => 1;
  /** This function makes the count of the values at a place. */
  const at = ({ path }: DocumentPath) => (value: unknown): number => valuesAt(value, { path, lists: 0 }).length;
  return {
    records: ({ id, shape }) =>
      once(id, async () => {
        if (!isOpen(id)) return 0;
        if (shape === "table") return store.collection(id).size();
        if (shape === "key") return addPages(async (page) => (await store.keySpace(id).keys(page)).map((name) => [name, 1]));
        if (shape === "file") return inFiles(id, each);
        if (shape === "document") return inDocuments(id, each);
        if (shape === "graph") {
          let total = 0;
          for (const kind of kindsOf(id)) total += await inKind(id, kind, each);
          return total;
        }
        throw new DatastoreRefusal("NO_CAPABILITY", `The core counts no records of the shape ${shape}`);
      }),
    fields: ({ id, shape }, field) =>
      once(field, async () => {
        const record = fields.get(field);
        if (!isOpen(id) || record === undefined) return 0;
        if (shape === "file") return inFiles(id, (metadata) => (Object.hasOwn(metadata, record.stored) ? 1 : 0));
        if (shape === "document") return inDocuments(id, at(placeIn(documentForms(now).get(id)!.fields, field)!));
        if (shape === "graph") {
          for (const kind of kindsOf(id)) {
            if (kind.id === field) return inKind(id, kind, each);
            const place = placeIn(kind.form.fields, field);
            if (place !== undefined) return inKind(id, kind, at(place));
          }
        }
        throw new DatastoreRefusal("NO_CAPABILITY", `The core counts no values of the field ${field} of the shape ${shape}`);
      }),
    values: ({ id }, { id: column }) =>
      once(column, async () => {
        const record = columns.get(column);
        if (record === undefined) return 0;
        const table = live.get(id);
        if (table === undefined) throw new DatastoreRefusal("NO_TABLE", `The table ${id} is dropped`);
        // The store counts when it can. Else the core reads the rows one time, and keeps none of them.
        if (store.capabilities.totals.level === "store" && hasValues(record)) {
          const answer = await store.query({ format: "query/1", from: { table: table.name }, group: { totals: [{ as: "values", fn: "count", column: `${table.name}.${record.name}` }] } });
          const total = answer.ok ? answer.rows[0]?.["values"] : undefined;
          if (typeof total === "number") return total;
        }
        let total = 0;
        await store.collection(id).find((row) => {
          if ((row.values[record.stored] ?? null) !== null) total++;
          return false;
        });
        return total;
      }),
  };
}
