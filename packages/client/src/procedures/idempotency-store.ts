/**
 * The results of keyed calls in a store that stays after a restart (roadmap R1).
 *
 * `durableResults(store)` gives the option `idempotency.store` of a `ProcedureServer`. This code is
 * apart from the cache: a host without a store, for example a worker of a browser, does not load it.
 */

import { context } from "@opentelemetry/api";
import { errorMessage } from "@mark1russell7/text";
import { recordIdempotencyStoreFailure } from "../tracing/call-metrics.js";
import type { IdempotencyFailureReport, IdempotencyResults } from "./idempotency.js";

/** A result in an `IdempotencyStore`: its text and the time at which its call ended. */
export interface KeptResult {
  readonly text: string;
  /** The end time of the call, in milliseconds, on the clock of the cache. */
  readonly settledAt: number;
}

/**
 * A store of the results of keyed calls that stays after a restart. Its functions can be
 * synchronous. `@procedures/sqlite/idempotency` has a store on SQLite.
 *
 * A store is not a lock: two hosts that run at the same time can each run a call with one key. The
 * text of a result is the output of the procedure, so give the store the protection of that data.
 */
export interface IdempotencyStore {
  /** This function gives the result of a key. An expired result is permitted: `durableResults` examines the time. */
  get(key: string): KeptResult | undefined | Promise<KeptResult | undefined>;
  /** This function keeps the result of a key in the place of an older one. After `expiresAt`, the store can remove it. */
  set(key: string, result: KeptResult, expiresAt: number): void | Promise<void>;
  /** This function removes the result of a key. */
  delete(key: string): void | Promise<void>;
}

/** The operations of an `IdempotencyStore`. */
export type IdempotencyStoreOperation = "get" | "set" | "delete";

/**
 * This function gives the results of a store to the option `idempotency.store` of a server.
 *
 * - The store keeps the JSON text of a result. A result without JSON text stays in memory only.
 * - A store that fails does not fail the call. The call operates as without a store, and the server
 *   gets a log record and a point of the counter `procedures.server.idempotency.store_failures`.
 */
export function durableResults(store: IdempotencyStore): IdempotencyResults {
  /** This function does an operation of the store. An error goes to the report, and the call continues. */
  const guarded = async <R>(operation: IdempotencyStoreOperation, report: IdempotencyFailureReport | undefined, work: () => R | Promise<R>): Promise<R | undefined> => {
    try {
      return await work();
    } catch (error) {
      report?.log(`The idempotency store failed at ${operation}: ${errorMessage(error)}`, { operation });
      if (report?.metrics) recordIdempotencyStoreFailure(operation, context.active());
      return undefined;
    }
  };
  return {
    read: (key, after, report) =>
      guarded("get", report, async () => {
        const kept = await store.get(key);
        return kept && kept.settledAt > after ? { value: JSON.parse(kept.text) as unknown, settledAt: kept.settledAt } : undefined;
      }),
    write: (key, value, settledAt, expiresAt, report) =>
      guarded("set", report, async () => {
        const text = JSON.stringify(value) as string | undefined;
        if (text !== undefined) await store.set(key, { text, settledAt }, expiresAt);
      }),
    remove: (key, report) => guarded("delete", report, () => store.delete(key)),
  };
}
