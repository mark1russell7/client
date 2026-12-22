/**
 * Idempotency of calls (roadmap R1).
 *
 * The retry middleware gives each call one idempotency key, and each try of the call sends the
 * same key. `ProcedureServer` keeps the result of a keyed call to a procedure that is not
 * repeatable. A second try with the same key gets that result, and the handler does not run
 * again. So a retry cannot do a write two times.
 *
 * The results are in the memory of the process. With the option `store`, they are also in a store
 * that stays after a restart, so a retry to the restarted host gets the first result too.
 */

import type { Method } from "../client/types.js";
import { methodToPath } from "../server/method.js";
import type { AnyProcedure, Effects, ProcedurePath } from "./types.js";
import { optionalMs, type Duration } from "../duration.js";
import { TIMER_DEFAULTS } from "../timers.js";

// This file imports no module of the invocation, so the retry middleware stays small in a browser

/** The metadata key of the idempotency key of a call. Each try of one call sends the same key. */
export const IDEMPOTENCY_KEY_METADATA = "idempotency-key";

/** The longest idempotency key that a server accepts. A longer key is ignored. */
export const MAX_IDEMPOTENCY_KEY_LENGTH = 200;

/**
 * True when a second call with the same input changes nothing more: the procedure is idempotent,
 * or it changes nothing (`writes: []`). Undeclared effects are not repeatable.
 */
export function isRepeatable(effects: Effects | undefined): boolean {
  if (effects === undefined) return false;
  if (effects.idempotent === true) return true;
  return effects.writes !== undefined && effects.writes.length === 0;
}

/**
 * This function gives the `idempotent` option of the retry middleware from the procedures that
 * the client knows: true for a repeatable procedure, false for another one, and undefined for a
 * path that the registry does not have.
 */
export function idempotentIn(registry: { get(path: ProcedurePath): AnyProcedure | undefined }): (method: Method) => boolean | undefined {
  return (method) => {
    const procedure = registry.get(methodToPath(method));
    if (procedure === undefined) return undefined;
    const effects = (procedure.metadata as { effects?: Effects } | undefined)?.effects;
    return isRepeatable(effects !== null && typeof effects === "object" ? effects : undefined);
  };
}

/**
 * This function gives the effects of the procedures that the client knows, by method: the
 * `effects` option of the cache middleware (roadmap R13). A path that the registry does not have
 * gives undefined.
 */
export function effectsIn(registry: { get(path: ProcedurePath): AnyProcedure | undefined }): (method: Method) => Effects | undefined {
  return (method) => {
    const effects = (registry.get(methodToPath(method))?.metadata as { effects?: Effects } | undefined)?.effects;
    return effects !== null && typeof effects === "object" ? effects : undefined;
  };
}

/** This function makes a new idempotency key: a random UUID. */
export function newIdempotencyKey(): string {
  const random = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID;
  if (random) return random.call(globalThis.crypto);
  // An older runtime without randomUUID: 128 random bits from Math.random
  let key = "";
  for (let index = 0; index < 4; index++) key += Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, "0");
  return key;
}

/** The idempotency key of a call, from its metadata, or undefined. */
export function idempotencyKeyOf(metadata: Record<string, unknown> | undefined): string | undefined {
  const key = metadata?.[IDEMPOTENCY_KEY_METADATA];
  return typeof key === "string" && key.length > 0 && key.length <= MAX_IDEMPOTENCY_KEY_LENGTH ? key : undefined;
}

/** What the owner of a cache does with a failure of its store. The call continues. */
export interface IdempotencyFailureReport {
  /** This function writes a log record of the failure. */
  log(message: string, fields: Readonly<Record<string, unknown>>): void;
  /** True when a failure gives a point of the counter of the failures. */
  readonly metrics: boolean;
}

/**
 * The results of keyed calls that stay after a restart. `durableResults` makes them from an
 * `IdempotencyStore`. No function rejects: a failure goes to the report.
 */
export interface IdempotencyResults {
  /** This function gives the result of a key when its call ended later than `after`. */
  read(key: string, after: number, report?: IdempotencyFailureReport): Promise<{ readonly value: unknown; readonly settledAt: number } | undefined>;
  write(key: string, value: unknown, settledAt: number, expiresAt: number, report?: IdempotencyFailureReport): Promise<void>;
  remove(key: string, report?: IdempotencyFailureReport): Promise<void>;
}

/** The options of the idempotency cache of a server. */
export interface IdempotencyOptions {
  /** How long the server keeps a result after the call ends. The default is 10 minutes. */
  readonly ttl?: Duration;
  /** The most results that the server keeps in memory. The oldest finished result goes first. The default is 1000. */
  readonly maxEntries?: number;
  /** The clock of the cache, in milliseconds. The default is `Date.now`. A store needs a clock that continues after a restart. */
  readonly now?: () => number;
  /**
   * The results that stay after a restart: `durableResults(store)`. The default is none: the
   * results are in memory only.
   *
   * A run that a crash, the stop of the server or the end of its caller cuts leaves no result in the
   * store. After a restart, the next call with its key runs again.
   */
  readonly store?: IdempotencyResults | undefined;
}

interface Entry<T> {
  done: Promise<T>;
  /** The end time of the call, or undefined while it runs. */
  settledAt: number | undefined;
  /** True when the result came from the store. */
  restored: boolean;
}

/** One call of `IdempotencyCache.run()`. */
export interface KeyedRun<T> {
  readonly result: Promise<T>;
  /** True for the first call with the key in this process. */
  readonly first: boolean;
  /** This function tells if the result came from the store, so `run` did not start. Read it after `result`. */
  restored(): boolean;
}

/**
 * The results of keyed calls. The first call with a key runs. A call with the same key while the
 * first runs waits for it. A later call gets the same result until the time to live ends. With a
 * store, the first call with a key in this process reads the store before it runs.
 */
export class IdempotencyCache<T> {
  private readonly entries = new Map<string, Entry<T>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;
  private readonly store: IdempotencyResults | undefined;
  private readonly report: IdempotencyFailureReport | undefined;

  /** `report` gets the failures of the store. */
  constructor(options: IdempotencyOptions = {}, report?: IdempotencyFailureReport) {
    this.report = report;
    this.ttlMs = optionalMs(options.ttl, "ttl") ?? TIMER_DEFAULTS.idempotency.ttlMs;
    this.maxEntries = options.maxEntries ?? 1000;
    this.now = options.now ?? Date.now;
    this.store = options.store;
  }

  /** The number of results and calls that the cache holds in memory. */
  get size(): number {
    return this.entries.size;
  }

  /**
   * The result of the call with this key. `run` starts only for the first call. `keep` tells if
   * the cache keeps a result: a result that is not kept lets the next call with the key run again.
   * `"memory"` keeps the result out of the store.
   */
  run(key: string, run: () => Promise<T>, keep: (result: T) => boolean | "memory"): KeyedRun<T> {
    this.evict();
    const existing = this.entries.get(key);
    const entry = existing ?? this.start(key, run, keep);
    return { result: entry.done, first: !existing, restored: () => entry.restored };
  }

  private start(key: string, run: () => Promise<T>, keep: (result: T) => boolean | "memory"): Entry<T> {
    const entry = { settledAt: undefined, restored: false } as Omit<Entry<T>, "done"> as Entry<T>;
    this.entries.set(key, entry);
    const work = async (): Promise<T> => {
      try {
        const kept = await this.store?.read(key, this.now() - this.ttlMs, this.report);
        if (kept) {
          // The time to live starts at the end of the first run, not at the read of the store
          entry.settledAt = kept.settledAt;
          entry.restored = true;
          return kept.value as T;
        }
        const result = await run();
        const kind = keep(result);
        if (kind) {
          entry.settledAt = this.now();
          if (kind === true) await this.write(key, result, entry.settledAt);
        }
        return result;
      } finally {
        // No end time: the run threw, or its result is not kept
        if (entry.settledAt === undefined && this.entries.get(key) === entry) this.entries.delete(key);
      }
    };
    entry.done = work();
    return entry;
  }

  /**
   * This method removes the result of a key, so the next call with the key runs again. It removes
   * the entry only when `result` is its result: an entry of a newer call with the key stays. With a
   * store, wait for the promise: then the store does not have the result.
   */
  forget(key: string, result: Promise<T>): void | Promise<void> {
    if (this.entries.get(key)?.done !== result) return undefined;
    this.entries.delete(key);
    return this.store?.remove(key, this.report);
  }

  /**
   * This method keeps `value` in the store as the result of a key, from now. Use it for a result
   * that has its text only later, for example at the end of a stream. It does nothing without a
   * store, or when `result` is not the result of the key.
   */
  async settle(key: string, result: Promise<T>, value: T): Promise<void> {
    if (this.entries.get(key)?.done === result) await this.write(key, value, this.now());
  }

  private write(key: string, value: T, settledAt: number): Promise<void> | undefined {
    return this.store?.write(key, value, settledAt, settledAt + this.ttlMs, this.report);
  }

  /** This function removes the expired results, and the oldest finished results above the limit. */
  private evict(): void {
    const now = this.now();
    for (const [key, entry] of this.entries) {
      if (entry.settledAt !== undefined && now - entry.settledAt >= this.ttlMs) this.entries.delete(key);
    }
    if (this.entries.size < this.maxEntries) return;
    // A Map keeps the order of insertion, so the first finished entries are the oldest
    for (const [key, entry] of this.entries) {
      if (this.entries.size < this.maxEntries) break;
      if (entry.settledAt !== undefined) this.entries.delete(key);
    }
  }
}
