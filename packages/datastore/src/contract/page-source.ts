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
}

/** This function gives the rows of a narrowed read, one more than `maxRows` at most. Then the caller knows that there are more. */
export async function selectRows(source: PageSource, { collection, where, maxRows }: StoreRead): Promise<readonly DatastoreRow[]> {
  const taken = where.filter((condition) => source.takes?.(collection, condition) === true);
  const rows: DatastoreRow[] = [];
  for await (const page of source.pages(collection, taken)) {
    rows.push(...page);
    if (rows.length > maxRows) return rows.slice(0, maxRows + 1);
  }
  return rows;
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
    for await (const page of source.pages(collection, [])) {
      const found = page.find((row) => row.id === id);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  return {
    get,
    getAll: () => all(),
    getBatch: async (ids) => {
      const wanted = new Set(ids);
      return new Map((await all(({ id }) => wanted.has(id))).map((row) => [row.id, row]));
    },
    find: (predicate) => all(predicate),
    has: async (id) => (await get(id)) !== undefined,
    size: async () => (await all()).length,
  };
}
