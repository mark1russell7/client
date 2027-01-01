import type { Db } from "mongodb";

/** The pool size of the driver when the client does not tell its size (the default of `maxPoolSize`). */
export const DEFAULT_POOL_SIZE = 100;

/**
 * The part of the pool for the change reads of one client: one twelfth, so 8 reads at the default pool.
 * A burst of change reads waits on round trips over a network. So a share of the pool, not a fixed count, sets the limit.
 *
 * The objective: in a burst, the p95 of other queries of the pool stays within 1.5 round trips.
 * The share of the pool controls that p95 only when the connections wait on the network.
 * So the suite `read-bound` of `stream-cost.yml` gates the objective at a delay of 20 ms.
 * There, 8 reads at one time gave 1.01 to 1.44 round trips (run 42105731536). 16 reads gave up to 1.86, and 4 reads gave a burst twice as long.
 *
 * At a short round trip, the work of the server sets the p95 of each client of the server. At 5 ms, the
 * limit helps another client too, and not only its own pool: each of 6 jobs agrees in each case. At 0.5 ms and 1.6 ms each job
 * agrees also, but 3 jobs are too few for a verdict. The p95 of a query with no limit, over its p95 with 8 reads
 * (the medians of the cases):
 *
 * | Round trip | Same pool | Another client | Burst time | Run |
 * | --- | --- | --- | --- | --- |
 * | 0.5 ms | 2.0 to 7.8 | 2.5 to 4.1 | 1.06 to 1.14 | 42042004506, 3 jobs |
 * | 1.6 ms | 2.5 to 9.0 | 2.8 to 4.4 | 1.05 to 1.12 | 42064156945, 3 jobs |
 * | 5 ms | 3.9 to 8.9 | 2.2 to 5.4 | 0.47 to 0.90 | 42152997654, 6 jobs |
 *
 * The limit does not bring each client near its quiet time. With 8 reads, the p95 of another client over its quiet p95
 * was 6.3 to 10.1 at 0.5 ms, 3.3 to 7.5 at 1.6 ms and 1.1 to 2.3 at 5 ms. At these delays the suite only reports these ratios.
 */
export const CHANGE_READ_DIVISOR = 12;

/**
 * This function gives the limit of operations of one kind at one time on a pool: the pool size over `divisor`,
 * from 1 to `most`. Each operation uses one connection at a time. So the other operations of the process find a free
 * connection in a burst, and a larger pool gives a larger limit.
 */
export function poolShare(db: Db, divisor: number, most: number = Number.POSITIVE_INFINITY): number {
  // A fake database of a test has no client. A pool size of 0 has no limit in the driver: the share then uses the default size
  const pool = (db.client as Db["client"] | undefined)?.options.maxPoolSize || DEFAULT_POOL_SIZE;
  return Math.max(1, Math.min(most, Math.floor(pool / divisor)));
}
