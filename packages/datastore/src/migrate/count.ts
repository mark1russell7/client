/** The counts of a plan: the rows of a container, and the values of a field that a step loses. A count changes nothing. */

import type { SchemaChange } from "../catalog/change.js";
import { FORMULA_TYPE, isLive, type Catalog, type ColumnRecord } from "../catalog/records.js";
import { containersOf, recordsIn, type ContainerView } from "../catalog/shapes.js";
import type { Datastore } from "../contract/datastore.js";
import { PAGE_LIMIT, type PageOptions } from "../contract/key-space.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { graphForms } from "../graph/form.js";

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

/** This function counts the names of the records of a container, page after page. */
async function countNames(page: (options: PageOptions) => Promise<readonly string[]>): Promise<number> {
  let total = 0;
  for (let after: string | undefined; ; ) {
    const names = await page({ limit: PAGE_LIMIT, ...(after === undefined ? {} : { after }) });
    total += names.length;
    if (names.length < PAGE_LIMIT) return total;
    after = names.at(-1);
  }
}

/** The counts of the data of a store. Each count is done one time for a plan. */
export interface Counts {
  /** This function gives the count of the records of a container. */
  readonly records: (container: ContainerView) => Promise<number | null>;
  /** This function gives the count of the values of a column. An empty cell is not a value. */
  readonly values: (container: ContainerView, column: ColumnRecord) => Promise<number | null>;
}

/** This function gives the counts of an open store. A container and a column that the store does not have at this time have no data. */
export function countsOf(store: Datastore<SchemaChange>): Counts {
  const now = store.catalog;
  const live = new Map(containersOf(now).map((container) => [container.id, container]));
  const columns = new Map(now.columns.map((column) => [column.id, column]));
  const known = new Map<string, Promise<number | null>>();
  const once = (id: string, count: () => Promise<number>): Promise<number | null> => {
    const found = known.get(id) ?? orUnknown(count);
    known.set(id, found);
    return found;
  };
  return {
    records: ({ id, shape }) =>
      once(id, async () => {
        if (!live.has(id)) {
          // A dropped container keeps its data, and a restore can come before the step. No call reads a dropped container.
          if ([...now.tables, ...recordsIn(now, "containers")].some((record) => record.id === id)) throw new DatastoreRefusal("NO_TABLE", `The container ${id} is dropped`);
          return 0;
        }
        if (shape === "table") return store.collection(id).size();
        if (shape === "key") return countNames((page) => store.keySpace(id).keys(page));
        if (shape === "file") return countNames(async (page) => (await store.bucket(id).list(page)).map(({ name }) => name));
        if (shape === "document") return countNames(async (page) => (await store.documents(id).list(page)).map((entry) => entry.id));
        if (shape === "graph") {
          const data = store.graph(id);
          let total = 0;
          for (const { id: own, kind } of graphForms(now).get(id)!.kinds) total += await countNames(async (page) => (await (kind === "node" ? data.nodes(own) : data.edges(own)).list(page)).map((entry) => entry.id));
          return total;
        }
        throw new DatastoreRefusal("NO_CAPABILITY", `The datastore keeps no data of the shape ${shape}`);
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
