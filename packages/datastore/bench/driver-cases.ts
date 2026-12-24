/**
 * The cases of the speed gate against the drivers: a read, a write and a page of a list, on SQLite and on MongoDB. The arm `plain` does the
 * work with the driver of the store, and the arm `datastore` does the same work through the datastore. The gate holds the extra time.
 */

/** The stores of the gate. */
export const STORES = ["sqlite", "mongo"] as const;
export type Store = (typeof STORES)[number];

/** The hot paths of the gate. */
export const OPERATIONS = ["read", "write", "page"] as const;
export type Operation = (typeof OPERATIONS)[number];

/** The arms. `again` is a second child of `datastore`, and it shows the noise. `planted` is `datastore` with a delay in each call. */
export const ARMS = ["plain", "datastore", "again", "planted"] as const;
export type StoreArm = (typeof ARMS)[number];

export const STORE_CASES: readonly string[] = STORES.flatMap((store) => OPERATIONS.map((operation) => `${store}-${operation}`));

/**
 * The largest extra time of one call in milliseconds: the time through the datastore minus the time of the driver. Each limit is a
 * claim, and not a measurement. A server has a round trip in each call, so its limits are larger than the limits of a file.
 */
export const LIMIT_MS: Readonly<Record<string, number>> = { "sqlite-read": 0.1, "sqlite-write": 0.2, "sqlite-page": 0.5, "mongo-read": 0.5, "mongo-write": 2, "mongo-page": 2 };

/** The delay of each call of the arm `planted`, as a multiple of the limit. */
export const PLANTED = 2;

/** The rows of the store, and the rows of one page. */
export const ROWS = 1_000;
export const PAGE = 50;

/** The longest time of one child, in milliseconds. */
export const CHILD_LIMIT_MS = 60_000;

/** This function reads the store and the operation from the id of a case. */
export function parseStoreCase(id: string): { readonly store: Store; readonly operation: Operation } {
  if (!STORE_CASES.includes(id)) throw new RangeError(`no case ${id}`);
  const [store, operation] = id.split("-");
  return { store: store as Store, operation: operation as Operation };
}
