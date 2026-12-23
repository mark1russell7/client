/** The keys and the files of the memory adapter. A record goes at its end time: each call first compares the time. */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { VersionConflictError, versionConflicts } from "@procedures/client/query";
import type { FileContent, FileInfo, StoreBucket } from "../contract/bucket.js";
import type { KeyEntry, PageOptions, StoreKeySpace } from "../contract/key-space.js";
import { copyOf } from "../copy.js";

/** The clock of the adapter: the time in milliseconds. */
export type Clock = () => number;

/** The records of one container by name, each with its end time. */
class Timed<T> {
  private readonly records = new Map<string, { readonly value: T; readonly ends: number }>();
  private readonly clock: Clock;
  private count = 0;

  constructor(clock: Clock) {
    this.clock = clock;
  }

  get(name: string): T | undefined {
    const found = this.records.get(name);
    if (found === undefined || found.ends > this.clock()) return found?.value;
    this.records.delete(name);
    return undefined;
  }

  set(name: string, value: T, seconds: number | undefined): void {
    this.records.set(name, { value, ends: seconds === undefined ? Number.POSITIVE_INFINITY : this.clock() + seconds * 1000 });
  }

  delete(name: string): boolean {
    const had = this.get(name) !== undefined;
    this.records.delete(name);
    return had;
  }

  /** This method gives a page of the names whose time did not end. */
  names({ prefix = "", after, limit }: PageOptions & { readonly limit: number }): string[] {
    const own = [...this.records.keys()].filter((name) => name.startsWith(prefix) && (after === undefined || name > after) && this.get(name) !== undefined);
    return own.sort((a, b) => (a < b ? -1 : 1)).slice(0, limit);
  }

  /** This method gives a version that no record of the container had. Two equal values have different versions. */
  version(value: unknown): string {
    this.count += 1;
    return `${this.count}-${canonicalHash(value).slice(0, 8)}`;
  }
}

/** This function makes the empty keys of a container. No method waits before its last step, so each call is one step. */
export function memoryKeySpace(clock: Clock): StoreKeySpace {
  const records = new Timed<KeyEntry>(clock);
  const write = (key: string, value: unknown, seconds: number | undefined): void => records.set(key, { value, version: records.version(value) }, seconds);
  return {
    get: async (key) => {
      const entry = records.get(key);
      return entry && copyOf(entry);
    },
    set: async (key, value, { seconds, expectedVersion }) => {
      const current = records.get(key);
      const conflicts = versionConflicts(expectedVersion === undefined ? [] : [[key, expectedVersion]], () => (current === undefined ? { found: false } : { found: true, value: current }), (entry) => entry.version);
      if (conflicts.length > 0) throw new VersionConflictError(conflicts);
      write(key, copyOf(value), seconds);
    },
    delete: async (key) => records.delete(key),
    keys: async (page) => records.names(page),
    add: async (key, by, { seconds }) => {
      const value = records.get(key)?.value ?? 0;
      if (typeof value !== "number") return undefined;
      write(key, value + by, seconds);
      return value + by;
    },
  };
}

/** This function makes the empty files of a container. */
export function memoryBucket(clock: Clock): StoreBucket {
  // Each file has its versions, the last one first.
  const files = new Timed<readonly FileContent[]>(clock);
  return {
    metadata: true,
    get: async (name, { range, version }) => {
      const found = files.get(name)?.find(({ info }) => version === undefined || info.version === version);
      return found && { info: found.info, bytes: range === undefined ? found.bytes.slice() : found.bytes.slice(range.start, range.end) };
    },
    put: async (name, bytes, { type, keep, seconds, metadata }) => {
      const info: FileInfo = { name, type, size: bytes.byteLength, version: files.version([name, type]), time: new Date(clock()).toISOString(), ...(metadata === undefined ? {} : { metadata: { ...metadata } }) };
      files.set(name, [{ info, bytes: bytes.slice() }, ...(files.get(name) ?? [])].slice(0, keep), seconds);
      return info;
    },
    delete: async (name) => files.delete(name),
    list: async (page) => files.names(page).map((name) => files.get(name)![0]!.info),
    versions: async (name) => (files.get(name) ?? []).map(({ info }) => info),
  };
}
