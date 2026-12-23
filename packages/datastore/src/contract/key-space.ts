/**
 * The keys of a container of the shape `key`. A store gives the interface `StoreKeySpace`. The core holds the settings of
 * the container: the pattern of its keys, the type of its values and its time limit.
 */

import type { ContainerRecord } from "../catalog/shapes.js";
import type { CapabilityId } from "./capabilities.js";
import { DatastoreRefusal } from "./refusal.js";
import { testOf } from "./schema.js";

/** One value under a key. */
export interface KeyEntry {
  readonly value: unknown;
  /** The version of the value. Each write gives a new one. */
  readonly version: string;
}

/** The options of a write of a key. */
export interface KeyWriteOptions {
  /** The time in seconds after which the store has no such key. The default is the time limit of the container. */
  readonly seconds?: number | undefined;
  /** The version of the current value, or `null` for no value. The write then needs the capability `key-swap`. */
  readonly expectedVersion?: string | null | undefined;
}

/** One page of a list, in the order of the names. */
export interface PageOptions {
  /** The start of each name. The default is each name. */
  readonly prefix?: string | undefined;
  /** The list starts after this name. */
  readonly after?: string | undefined;
  /** The most names of the page. The default is `PAGE_LIMIT`, and it is also the maximum. */
  readonly limit?: number | undefined;
}

/** The most names of one page of a list. */
export const PAGE_LIMIT = 1000;

/** The keys of one container in a store. The core checks each call before the store gets it. */
export interface StoreKeySpace {
  /** This method gives the value of a key, or nothing. */
  get(key: string): Promise<KeyEntry | undefined>;
  /**
   * This method writes a value.
   *
   * @throws VersionConflictError when the current value does not have the expected version. Then nothing changes.
   */
  set(key: string, value: unknown, options: KeyWriteOptions): Promise<void>;
  /** This method removes a key, and tells if it was there. */
  delete(key: string): Promise<boolean>;
  /** This method gives a page of keys, in the order of their UTF-16 code units. A store with the capability `key-scan` has it. */
  keys?(page: PageOptions & { readonly limit: number }): Promise<readonly string[]>;
  /**
   * This method adds to the number of a key in one step, and gives the sum. A key that is not there has the number 0. It
   * gives `undefined`, and changes nothing, for a value that is not a number. A store with the capability `key-count` has it.
   */
  add?(key: string, by: number, options: Pick<KeyWriteOptions, "seconds">): Promise<number | undefined>;
}

/** The keys of one container, as a caller of the datastore uses them. */
export interface KeySpace {
  /** This method gives the value of a key with its version, or nothing. */
  get(key: string): Promise<KeyEntry | undefined>;
  /**
   * This method writes a value.
   *
   * @throws DatastoreRefusal when the key or the value breaks a setting of the container, and VersionConflictError when
   *   the value has a newer version
   */
  set(key: string, value: unknown, options?: KeyWriteOptions): Promise<void>;
  /** This method removes a key, and tells if it was there. */
  delete(key: string): Promise<boolean>;
  /** This method gives a page of keys in their order. */
  keys(page?: PageOptions): Promise<readonly string[]>;
  /** This method adds to the number of a key in one step, and gives the sum. The time limit starts at each write. */
  add(key: string, by: number, options?: Pick<KeyWriteOptions, "seconds">): Promise<number>;
}

/** What a container of the shape `key` or `file` gets from the open datastore. */
export interface ContainerHost<S> {
  /** This function gives the current record of the container. It fails after a drop and after the close. */
  readonly record: () => ContainerRecord;
  /** The container in the store. */
  readonly source: S;
  /** This function refuses a call that needs a capability with the level `none`. */
  readonly need: (id: CapabilityId) => void;
  /** This function observes one read: one call to the store. */
  readonly read: <T>(operation: string, run: () => Promise<T>) => Promise<T>;
  /**
   * This function observes one write: the checks of the core, and then one call to the store. A refusal of a check is in
   * the signals of the write.
   */
  readonly write: <T>(operation: string, check: () => () => Promise<T>) => Promise<T>;
}

/** This function refuses a name or a value that breaks a setting of its container. */
export function refuseEntry(container: string, row: string, problem: string): never {
  throw new DatastoreRefusal("BAD_ROWS", `A record breaks a rule of the catalog: ${problem}`, { problems: [{ capability: "values", table: container, row, problem }] });
}

/** This function gives the time after which a record goes, and refuses a time that is not more than 0. */
export function secondsOf(record: ContainerRecord, name: string, seconds: number | undefined): number | undefined {
  const time = seconds ?? record.timeLimit?.seconds;
  if (time !== undefined && !(Number.isFinite(time) && time > 0)) refuseEntry(record.id, name, "the time in seconds is not a number that is more than 0");
  return time;
}

/** This function gives the page for a store: its limit is from 1 to `PAGE_LIMIT`. */
export function pageOf(page: PageOptions): PageOptions & { readonly limit: number } {
  const limit = page.limit ?? PAGE_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > PAGE_LIMIT) throw new RangeError(`The limit of a page is a whole number from 1 to ${PAGE_LIMIT}`);
  return { ...page, limit };
}

/** This function makes the keys of one container with the checks of the core. */
export function keySpaceOf({ record, source, need, read, write }: ContainerHost<StoreKeySpace>): KeySpace {
  /** This function checks a key and a value against the settings of the container. */
  const checked = (key: string, value: unknown): ContainerRecord => {
    const own = record();
    if (key === "") refuseEntry(own.id, key, "the key is empty");
    if (own.keyPattern !== undefined && !new RegExp(own.keyPattern, "u").test(key)) refuseEntry(own.id, key, "the key does not follow the pattern of its container");
    if (value === undefined) refuseEntry(own.id, key, "the value is missing");
    if (own.valueType !== undefined && !testOf(own.valueType)(value)) refuseEntry(own.id, key, "the value is not of the type of its container");
    return own;
  };
  /** This function gives the option of the time, and refuses it for a store that keeps each key. */
  const limited = (own: ContainerRecord, key: string, seconds: number | undefined): { readonly seconds?: number } => {
    const time = secondsOf(own, key, seconds);
    if (time === undefined) return {};
    need("key-expiry");
    return { seconds: time };
  };
  return {
    get: async (key) => {
      record();
      return read("get", () => source.get(key));
    },
    set: (key, value, { seconds, expectedVersion } = {}) =>
      write("set", () => {
        const own = checked(key, value);
        if (expectedVersion !== undefined) need("key-swap");
        const options = { ...limited(own, key, seconds), ...(expectedVersion === undefined ? {} : { expectedVersion }) };
        return () => source.set(key, value, options);
      }),
    delete: (key) =>
      write("delete", () => {
        record();
        return () => source.delete(key);
      }),
    keys: async (page = {}) => {
      record();
      need("key-scan");
      const own = pageOf(page);
      return read("keys", () => source.keys!(own));
    },
    add: (key, by, { seconds } = {}) =>
      write("add", () => {
        need("key-count");
        const own = checked(key, by);
        if (!Number.isFinite(by)) refuseEntry(own.id, key, "the value is not a number");
        const options = limited(own, key, seconds);
        return async () => (await source.add!(key, by, options)) ?? refuseEntry(own.id, key, "the value of the key is not a number");
      }),
  };
}
