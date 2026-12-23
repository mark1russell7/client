/**
 * The keys of a container of the shape `key`. A store gives the interface `StoreKeySpace`. The core holds the settings of
 * the container: the pattern of its keys, the type of its values and its time limit.
 */

import { VersionConflictError } from "@procedures/client/query";
import type { ContainerRecord } from "../catalog/shapes.js";
import type { CapabilityId, CapabilityLevel } from "./capabilities.js";
import { keyParts } from "./key-parts.js";
import { isBroken } from "./order.js";
import { DatastoreRefusal } from "./refusal.js";
import { testOf } from "./schema.js";

/** One value under a key. */
export interface KeyEntry {
  readonly value: unknown;
  /** The version of the value. A write of a different value gives a new one. */
  readonly version: string;
}

/** One value with its key. */
export interface NamedKeyEntry extends KeyEntry {
  readonly key: string;
}

/** The precondition of a write of a key or a file. */
export interface ExpectedOptions {
  /** The version of the current record, or `null` for no record. The write then needs `key-swap` or `file-swap`. */
  readonly expectedVersion?: string | null | undefined;
}

/** The options of a write of a key. */
export interface KeyWriteOptions extends ExpectedOptions {
  /** The time in seconds after which the store has no such key. The default is the time limit of the container. */
  readonly seconds?: number | undefined;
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

/** A page for a store: the core gives it a limit. */
export type StorePage = PageOptions & { readonly limit: number };

/** The most names of one page of a list. */
export const PAGE_LIMIT = 1000;

/** One change of a key or a file. It has the name only, and a listener reads the record. A name that ends at its time can have no change. */
export interface EntryChange {
  readonly type: "set" | "delete";
  readonly name: string;
}

/** A listener of the changes of a container. */
export type EntryListener = (change: EntryChange) => void;

/** This function ends a feed. A second call does nothing. */
export type StopFeed = () => void;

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
  /**
   * This method removes a key, and tells if it was there.
   *
   * @throws VersionConflictError when the current value does not have the expected version. Then nothing changes.
   */
  delete(key: string, options: ExpectedOptions): Promise<boolean>;
  /** This method gives a page of keys, in the order of `compareNames`. A store with the capability `key-scan` has it. */
  keys?(page: StorePage): Promise<readonly string[]>;
  /** This method gives a page of keys with their values, in the same order. A store with the capability `key-scan` has it. */
  entries?(page: StorePage): Promise<readonly NamedKeyEntry[]>;
  /**
   * This method adds to the number of a key in one step, and gives the sum. A key that is not there has the number 0. It
   * gives `undefined`, and changes nothing, for a value that is not a number. A store with the capability `key-count` has it.
   */
  add?(key: string, by: number, options: Pick<KeyWriteOptions, "seconds">): Promise<number | undefined>;
  /** This method tells each change to a listener, after its promise. A store with the capability `key-feed` has it. */
  observe?(listener: EntryListener): Promise<StopFeed>;
}

/** One value with its key and the named parts of the key. */
export interface KeySpaceEntry extends NamedKeyEntry {
  /** The text of each named group of the key pattern. A group with no text in this key has no part. */
  readonly parts: Readonly<Record<string, string>>;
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
  delete(key: string, options?: ExpectedOptions): Promise<boolean>;
  /** This method gives a page of keys in their order. */
  keys(page?: PageOptions): Promise<readonly string[]>;
  /** This method gives a page of keys with their values and their named parts. */
  entries(page?: PageOptions): Promise<readonly KeySpaceEntry[]>;
  /** This method adds to the number of a key in one step, and gives the sum. The time limit starts at each write. */
  add(key: string, by: number, options?: Pick<KeyWriteOptions, "seconds">): Promise<number>;
  /** This method tells each change of a key to a listener, after its promise. */
  observe(listener: EntryListener): Promise<StopFeed>;
}

/** What a container of the shape `key` or `file` gets from the open datastore. */
export interface ContainerHost<S> {
  /** This function gives the current record of the container. It fails after a drop and after the close. */
  readonly record: () => ContainerRecord;
  /** The container in the store. */
  readonly source: S;
  /** This function refuses a call that needs a capability with the level `none`. */
  readonly need: (id: CapabilityId) => void;
  /** This function gives the level of a capability. */
  readonly level: (id: CapabilityId) => CapabilityLevel;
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

/** This function makes the error of a write whose record does not have the expected version. */
export function conflictOf(id: string, expected: string | null, current: { readonly value: unknown; readonly version: string } | undefined): VersionConflictError {
  return new VersionConflictError([current === undefined ? { id, expected, found: false, version: null } : { id, expected, found: true, value: current.value, version: current.version }]);
}

/** This function refuses a name that has no UTF-8 form. A store reads it as a different name. */
export function checkName(record: ContainerRecord, name: string): ContainerRecord {
  if (isBroken(name)) refuseEntry(record.id, name, "the name has a half of a character");
  return record;
}

/** This function gives the time after which a record goes, and refuses a time that is not more than 0. */
export function secondsOf(record: ContainerRecord, name: string, seconds: number | undefined): number | undefined {
  const time = seconds ?? record.timeLimit?.seconds;
  if (time !== undefined && !(Number.isFinite(time) && time > 0)) refuseEntry(record.id, name, "the time in seconds is not a number that is more than 0");
  return time;
}

/** This function gives the page for a store: its limit is from 1 to `PAGE_LIMIT`. */
export function pageOf(page: PageOptions): StorePage {
  const limit = page.limit ?? PAGE_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > PAGE_LIMIT) throw new RangeError(`The limit of a page is a whole number from 1 to ${PAGE_LIMIT}`);
  return { ...page, limit };
}

/** This function makes the keys of one container with the checks of the core. */
export function keySpaceOf({ record, source, need, read, write }: ContainerHost<StoreKeySpace>): KeySpace {
  /** This function checks a key and a value against the settings of the container. */
  const checked = (key: string, value: unknown): ContainerRecord => {
    const own = checkName(record(), key);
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
  /** This function gives the option of the version, and refuses it for a store that does not compare versions. */
  const expected = (expectedVersion: string | null | undefined): ExpectedOptions => {
    if (expectedVersion === undefined) return {};
    need("key-swap");
    return { expectedVersion };
  };
  return {
    get: async (key) => {
      checkName(record(), key);
      return read("get", () => source.get(key));
    },
    set: (key, value, { seconds, expectedVersion } = {}) =>
      write("set", () => {
        const own = checked(key, value);
        const options = { ...limited(own, key, seconds), ...expected(expectedVersion) };
        return () => source.set(key, value, options);
      }),
    delete: (key, { expectedVersion } = {}) =>
      write("delete", () => {
        checkName(record(), key);
        const options = expected(expectedVersion);
        return () => source.delete(key, options);
      }),
    keys: async (page = {}) => {
      record();
      need("key-scan");
      const own = pageOf(page);
      return read("keys", () => source.keys!(own));
    },
    entries: async (page = {}) => {
      const { keyPattern } = record();
      need("key-scan");
      const own = pageOf(page);
      const entries = await read("entries", () => source.entries!(own));
      return entries.map((entry) => ({ ...entry, parts: keyParts(keyPattern, entry.key) }));
    },
    add: (key, by, { seconds } = {}) =>
      write("add", () => {
        need("key-count");
        const own = checked(key, by);
        if (!Number.isFinite(by)) refuseEntry(own.id, key, "the value is not a number");
        const options = limited(own, key, seconds);
        return async () => (await source.add!(key, by, options)) ?? refuseEntry(own.id, key, "the value of the key is not a number");
      }),
    observe: async (listener) => {
      record();
      need("key-feed");
      return read("observe", () => source.observe!(listener));
    },
  };
}
