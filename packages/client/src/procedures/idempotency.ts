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
  /** This function gives the result of a key. An expired result is permitted: the cache examines the time. */
  get(key: string): KeptResult | undefined | Promise<KeptResult | undefined>;
  /** This function keeps the result of a key in the place of an older one. After `expiresAt`, the store can remove it. */
  set(key: string, result: KeptResult, expiresAt: number): void | Promise<void>;
  /** This function removes the result of a key. */
  delete(key: string): void | Promise<void>;
}

/** The operations of an `IdempotencyStore`. */
export type IdempotencyStoreOperation = "get" | "set" | "delete";

/** The options of the idempotency cache of a server. */
export interface IdempotencyOptions {
  /** How long the server keeps a result after the call ends. The default is 10 minutes. */
  readonly ttl?: Duration;
  /** The most results that the server keeps in memory. The oldest finished result goes first. The default is 1000. */
  readonly maxEntries?: number;
  /** The clock of the cache, in milliseconds. The default is `Date.now`. A store needs a clock that continues after a restart. */
  readonly now?: () => number;
  /**
   * The store of the results that stays after a restart. The default is none: the results are in
   * memory only.
   *
   * - The store keeps the JSON text of a result. A result without JSON text stays in memory only.
   * - A run that a crash, the stop of the server or the end of its caller cuts leaves no result in the store.
   *   After a restart, the next call with its key runs again.
   * - A store that fails does not fail the call. The call operates as without a store.
   */
  readonly store?: IdempotencyStore | undefined;
}

/** How a cache with a store writes and reads its results. */
export interface IdempotencyForm<T> {
  /** This function gives the text of a result, or undefined for a result that stays in memory only. */
  toText(result: T): string | undefined;
  fromText(text: string): T;
  /** This function gets each error of the store and of the two functions above. The call continues. */
  onStoreFailure?: ((operation: IdempotencyStoreOperation, error: unknown) => void) | undefined;
}

const JSON_FORM: IdempotencyForm<never> = {
  toText: (result) => JSON.stringify(result) as string | undefined,
  fromText: (text) => JSON.parse(text) as never,
};

interface Entry<T> {
  readonly done: Promise<T>;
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
  private readonly store: IdempotencyStore | undefined;
  private readonly form: IdempotencyForm<T>;

  constructor(options: IdempotencyOptions = {}, form: IdempotencyForm<T> = JSON_FORM as unknown as IdempotencyForm<T>) {
    this.form = form;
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
   */
  run(key: string, run: () => Promise<T>, keep: (result: T) => boolean): KeyedRun<T> {
    this.evict();
    const existing = this.entries.get(key);
    if (existing) return { result: existing.done, first: false, restored: () => existing.restored };
    const started = this.store === undefined ? run() : this.restore(this.store, key).then((kept) => {
      if (kept === undefined) return run();
      // The time to live starts at the end of the first run, not at the read of the store
      entry.settledAt = kept.settledAt;
      entry.restored = true;
      return kept.value;
    });
    const entry: Entry<T> = {
      done: started.then(
        async (result) => {
          if (entry.restored) return result;
          if (keep(result)) {
            entry.settledAt = this.now();
            if (this.store !== undefined) await this.save(this.store, key, result, entry.settledAt);
          } else if (this.entries.get(key) === entry) this.entries.delete(key);
          return result;
        },
        (error: unknown) => {
          if (this.entries.get(key) === entry) this.entries.delete(key);
          throw error;
        },
      ),
      settledAt: undefined,
      restored: false,
    };
    this.entries.set(key, entry);
    return { result: entry.done, first: true, restored: () => entry.restored };
  }

  /**
   * This method removes the result of a key, so the next call with the key runs again. It removes
   * the entry only when `result` is its result: an entry of a newer call with the key stays. With a
   * store, wait for the promise: then the store does not have the result.
   */
  forget(key: string, result: Promise<T>): void | Promise<void> {
    if (this.entries.get(key)?.done !== result) return undefined;
    this.entries.delete(key);
    const { store } = this;
    return store === undefined ? undefined : this.guarded("delete", () => store.delete(key));
  }

  /**
   * This method keeps `value` in the store as the result of a key, from now. Use it for a result
   * that has its text only later, for example at the end of a stream. It does nothing without a
   * store, or when `result` is not the result of the key.
   */
  async settle(key: string, result: Promise<T>, value: T): Promise<void> {
    if (this.store !== undefined && this.entries.get(key)?.done === result) await this.save(this.store, key, value, this.now());
  }

  /** The result of a key in the store, or undefined. An error of the store gives undefined too. */
  private restore(store: IdempotencyStore, key: string): Promise<{ readonly value: T; readonly settledAt: number } | undefined> {
    return this.guarded("get", async () => {
      const kept = await store.get(key);
      if (kept === undefined || this.now() - kept.settledAt >= this.ttlMs) return undefined;
      return { value: this.form.fromText(kept.text), settledAt: kept.settledAt };
    });
  }

  private save(store: IdempotencyStore, key: string, result: T, settledAt: number): Promise<void> {
    return this.guarded("set", async () => {
      const text = this.form.toText(result);
      if (text !== undefined) await store.set(key, { text, settledAt }, settledAt + this.ttlMs);
    });
  }

  /** This function does an operation of the store. An error goes to `onStoreFailure`, and the call continues. */
  private async guarded<R>(operation: IdempotencyStoreOperation, work: () => R | Promise<R>): Promise<R | undefined> {
    try {
      return await work();
    } catch (error) {
      this.form.onStoreFailure?.(operation, error);
      return undefined;
    }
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
