/**
 * The rows of a system that gives them in pages: a bucket, an event log, a sink of metrics or a GraphQL service. This file
 * makes the reads of a collection from the pages, so an adapter of such a system has only its own calls.
 */

import type { DatastoreRow, StoreCollection, StoreCondition, StoreRead } from "./adapter.js";

/** The pages of a system, by the stored name of a table. */
export interface PageSource {
  /**
   * This method gives the pages of the rows of a table. It can use the conditions to give fewer rows. It gives each row
   * that follows them, and it can give more rows: the core evaluates the query again.
   */
  pages(collection: string, where: readonly StoreCondition[]): AsyncIterable<readonly DatastoreRow[]>;
  /** This method tells if the system filters with a condition: `true`, or the reason why the core does it. */
  takes?(collection: string, condition: StoreCondition): true | string;
  /** This method gives one row. Without it, the source reads the pages. */
  get?(collection: string, id: string): Promise<DatastoreRow | undefined>;
  /** This method tells if `get` reads one row of a table, and not the pages. Without it, each `get` does. */
  hasGet?(collection: string): boolean;
}

/** The most ids that a source reads one by one. For more ids, it reads the pages. */
const ID_READS = 20;

/** This function tells if a source reads one row of a table. */
const readsOne = (source: PageSource, collection: string): boolean => source.get !== undefined && (source.hasGet?.(collection) ?? true);

/** This function gives the id of a condition on the id of the row, or nothing. */
const idOf = ({ column, operator, value }: StoreCondition): string | undefined => (column === "_id" && operator === "$eq" && typeof value === "string" ? value : undefined);

/** This function tells if a source filters with a condition: `true`, or the reason why the core does it. */
export function takesCondition(source: PageSource, collection: string, condition: StoreCondition): true | string {
  if (idOf(condition) !== undefined && readsOne(source, collection)) return true;
  return source.takes?.(collection, condition) ?? "The store gives each row.";
}

/** This function gives the rows of a narrowed read, one more than `maxRows` at most. Then the caller knows that there are more. */
export async function selectRows(source: PageSource, { collection, where, maxRows }: StoreRead): Promise<readonly DatastoreRow[]> {
  const id = readsOne(source, collection) ? where.map(idOf).find((one) => one !== undefined) : undefined;
  if (id !== undefined) {
    const row = await source.get!(collection, id);
    return row === undefined ? [] : [row];
  }
  const taken = where.filter((condition) => source.takes?.(collection, condition) === true);
  const rows: DatastoreRow[] = [];
  for await (const page of source.pages(collection, taken)) {
    rows.push(...page);
    if (rows.length > maxRows) return rows.slice(0, maxRows + 1);
  }
  return rows;
}

/** This function gives the row with an id from some pages, and it reads no page after it. */
export async function rowInPages(pages: AsyncIterable<readonly DatastoreRow[]>, id: string): Promise<DatastoreRow | undefined> {
  for await (const page of pages) {
    const found = page.find((row) => row.id === id);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** This function makes the reads of one collection from its pages. */
export function pagedCollection(source: PageSource, collection: string): StoreCollection {
  const all = async (test: (row: DatastoreRow) => boolean = () => true): Promise<DatastoreRow[]> => {
    const rows: DatastoreRow[] = [];
    for await (const page of source.pages(collection, [])) rows.push(...page.filter(test));
    return rows;
  };
  const get = async (id: string): Promise<DatastoreRow | undefined> => {
    if (source.get !== undefined) return source.get(collection, id);
    return rowInPages(source.pages(collection, []), id);
  };
  return {
    get,
    getAll: () => all(),
    getBatch: async (ids) => {
      const wanted = new Set(ids);
      if (wanted.size <= ID_READS && readsOne(source, collection)) {
        const rows = await Promise.all([...wanted].map(get));
        return new Map(rows.flatMap((row) => (row === undefined ? [] : [[row.id, row]])));
      }
      return new Map((await all(({ id }) => wanted.has(id))).map((row) => [row.id, row]));
    },
    find: (predicate) => all(predicate),
    has: async (id) => (await get(id)) !== undefined,
    size: async () => (await all()).length,
  };
}
