/**
 * The family of the file stores. A file is one small record of text in `KeyRecords`, with its versions, and its bytes are
 * in `FileBytes`. This layer does the versions, the time limits, the grace time and the conditional writes. Thus an
 * adapter of a file store has only the calls of its product.
 *
 * A write first keeps the new bytes, and then changes the record in one step. Thus a reader sees the old file or the new
 * file, and a write that fails leaves the old one.
 *
 * The record decides. A write whose record can be in the store keeps its bytes, also after an error. Bytes that no record
 * has wait for the sweep.
 */

import { VersionConflictError } from "@procedures/client/query";
import { StorageListeners } from "@procedures/collections";
import type { FileContent, FileInfo, FileMetadata, FileSource, StoreBucket } from "../contract/bucket.js";
import { storeFaultCode } from "../contract/faults.js";
import { conflictOf, refuseEntry, type EntryChange, type StorePage } from "../contract/key-space.js";
import { pageMethod, untilDone, type KeyRecords } from "../key/family.js";
import type { Clock } from "../key/memory.js";

/** The bytes of the files of one container. The family gives each version of a file its own id. */
export interface FileBytes {
  /** This method keeps the chunks under an id. It gives data of JSON that `read` needs, for example the list of the parts. */
  write(id: string, chunks: AsyncIterable<Uint8Array>): Promise<{ readonly size: number; readonly parts?: unknown }>;
  /** This method gives the bytes from `start` and before `end`, or nothing after a drop. The range is in the file. */
  read(id: string, parts: unknown, start: number, end: number): Promise<Uint8Array | undefined>;
  /** This method removes the bytes of an id. */
  drop(id: string): Promise<void>;
  /** This method gives each id that has bytes. */
  ids(): Promise<readonly string[]>;
}

/** One version of a file in its record. The version is the id of the bytes. */
interface VersionRecord {
  readonly version: string;
  readonly type: string;
  readonly size: number;
  readonly parts?: unknown;
  readonly metadata?: FileMetadata;
}

/** The record of a file: its versions, the last one first. */
interface FileRecord {
  readonly versions: readonly [VersionRecord, ...VersionRecord[]];
  /** The time in milliseconds after which the file is not there. */
  readonly ends?: number;
  /** The end of the grace time of a deleted file. */
  readonly grace?: number;
}

/** The time after which bytes with no record are lost: no write is so long. */
const LOST_AFTER = 24 * 60 * 60 * 1000;

/** This function gives a new id. It starts with the time, so a sweep knows the age of the bytes. */
function idOf(time: number): string {
  // Browsers and Node.js have Web Crypto. The types of this package have no global of a host.
  const { crypto } = globalThis as unknown as { readonly crypto: { getRandomValues(bytes: Uint8Array): Uint8Array } };
  const random = [...crypto.getRandomValues(new Uint8Array(12))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${Math.max(0, Math.floor(time)).toString(36).padStart(9, "0")}-${random}`;
}

/** This function gives the bytes of a file as chunks. */
async function* chunksOf(source: FileSource): AsyncIterable<Uint8Array> {
  if (source instanceof Uint8Array) yield source;
  else yield* source;
}

/** This function makes the files of a container from its records and its bytes. */
export function bucketFamily(records: KeyRecords, bytes: FileBytes, clock: Clock): StoreBucket {
  const isOver = (time: number | undefined): boolean => time !== undefined && time <= clock();
  /** This function gives the record of a text, when the file is there. A deleted file and a file after its time are not there. */
  const liveOf = (record: FileRecord | undefined): FileRecord | undefined => (record === undefined || record.grace !== undefined || isOver(record.ends) ? undefined : record);
  const parsedRecord = (text: string | undefined): FileRecord | undefined => (text === undefined ? undefined : (JSON.parse(text) as FileRecord));
  // The id of a version starts with the time of its write.
  const infoOf = (name: string, { version, type, size, metadata }: VersionRecord): FileInfo => ({ name, type, size, version, time: new Date(Number.parseInt(version, 36)).toISOString(), ...(metadata === undefined ? {} : { metadata }) });
  const read = async (name: string): Promise<FileRecord | undefined> => liveOf(parsedRecord((await records.read(name))?.text));
  /** This function drops the bytes that no record has. A fault of the connection changes no file here, so the call has its answer, and the sweep does the rest. */
  const dropAll = async (versions: readonly Pick<VersionRecord, "version">[]): Promise<void> => {
    try {
      for (const { version } of versions) await bytes.drop(version);
    } catch (error) {
      if (storeFaultCode(error) === undefined) throw error;
    }
  };

  /**
   * This function changes the record of a file in one step, and then drops the bytes of each version that the record lost.
   * The function `next` gives the new record, or `undefined` for no change.
   */
  const change = async (name: string, expected: string | null | undefined, next: (record: FileRecord | undefined) => { readonly record: FileRecord | undefined } | undefined): Promise<boolean> => {
    const lost = await untilDone(name, async () => {
      const found = await records.read(name);
      const record = parsedRecord(found?.text);
      const last = liveOf(record)?.versions[0];
      if (expected !== undefined && (last?.version ?? null) !== expected) throw conflictOf(name, expected, last && { value: infoOf(name, last), version: last.version });
      const result = next(record);
      if (result === undefined) return undefined;
      const done = await records.write(name, result.record && JSON.stringify(result.record), { expected: found?.version ?? null });
      if (done === "conflict") return done;
      const kept = new Set(result.record?.versions.map(({ version }) => version));
      return (record?.versions ?? []).filter(({ version }) => !kept.has(version));
    });
    if (lost === undefined) return false;
    await dropAll(lost);
    return true;
  };

  const { observe } = records;
  const page = pageMethod(records);
  /** This function gives each record from a place in the order of the names. */
  const all = async function* ({ prefix, after, limit }: StorePage): AsyncIterable<readonly [name: string, record: FileRecord]> {
    for (let last = after; ; ) {
      const texts = await page!({ prefix, after: last, limit });
      for (const { name, text } of texts) yield [name, parsedRecord(text)!];
      if (texts.length < limit) return;
      last = texts.at(-1)!.name;
    }
  };

  return {
    metadata: true,
    get: (name, { range, version }) =>
      // A write between the read of the record and the read of the bytes drops the old bytes. Then the new record has new bytes.
      untilDone(name, async (): Promise<FileContent | undefined | "conflict"> => {
        const found = (await read(name))?.versions.find((one) => version === undefined || one.version === version);
        if (found === undefined) return undefined;
        const [start, end] = range === undefined ? [0, found.size] : [Math.min(range.start, found.size), Math.min(range.end, found.size)];
        const part = await bytes.read(found.version, found.parts, start, end);
        return part === undefined ? "conflict" : { info: infoOf(name, found), bytes: part };
      }),
    put: async (name, source, { type, keep, seconds, metadata, expectedVersion }) => {
      const version = idOf(clock());
      let isSent = false;
      try {
        const own: VersionRecord = { version, type, ...(metadata === undefined ? {} : { metadata: { ...metadata } }), ...(await bytes.write(version, chunksOf(source))) };
        await change(name, expectedVersion, (record) => {
          isSent = true;
          return { record: { versions: [own, ...(liveOf(record)?.versions ?? []).slice(0, keep - 1)], ...(seconds === undefined ? {} : { ends: clock() + seconds * 1000 }) } };
        });
        return infoOf(name, own);
      } catch (error) {
        // A record with a lost answer can be in the store, and then it needs these bytes. A conflict tells that it is not there.
        if (!isSent || error instanceof VersionConflictError) await dropAll([{ version }]);
        throw error;
      }
    },
    delete: (name, { expectedVersion, graceSeconds }) =>
      change(name, expectedVersion, (record) => {
        const live = liveOf(record);
        if (live === undefined) return undefined;
        return { record: graceSeconds === undefined ? undefined : { ...live, grace: clock() + graceSeconds * 1000 } };
      }),
    restore: (name) =>
      change(name, undefined, (record) => {
        if (record?.grace === undefined || isOver(record.grace) || isOver(record.ends)) return undefined;
        const { grace: _grace, ...live } = record;
        return { record: live };
      }),
    versions: async (name) => ((await read(name))?.versions ?? []).map((one) => infoOf(name, one)),
    ...(page && {
      list: async (own) => {
        const infos: FileInfo[] = [];
        for await (const [name, record] of all(own)) {
          const live = liveOf(record);
          if (live !== undefined) infos.push(infoOf(name, live.versions[0]));
          if (infos.length === own.limit) break;
        }
        return infos;
      },
      sweep: async () => {
        let count = 0;
        // The ids come first: a file that a write adds after this line is not in the list.
        const ids = await bytes.ids();
        const used = new Set<string>();
        for await (const [name, record] of all({ limit: 1000 })) {
          const isGone = isOver(record.ends) || isOver(record.grace);
          if (isGone && (await change(name, undefined, (now) => (isOver(now?.ends) || isOver(now?.grace) ? { record: undefined } : undefined)))) count += 1;
          else record.versions.forEach(({ version }) => used.add(version));
        }
        const lost = ids.filter((id) => !used.has(id) && Number.parseInt(id, 36) + LOST_AFTER < clock());
        for (const id of lost) await bytes.drop(id);
        return count;
      },
    }),
    ...(observe && {
      observe: (listener) => {
        // A deleted file in its grace time has a record, so the type of the change comes from the record. The changes stay in their order.
        let last = Promise.resolve();
        const listeners = new StorageListeners<EntryChange>();
        listeners.add(listener);
        return observe.call(records, ({ name, type }) => {
          last = last.then(async () => listeners.emit({ name, type: type === "set" && (await read(name)) !== undefined ? "set" : "delete" })).catch(() => undefined);
        });
      },
    }),
  };
}

/**
 * This function makes a bucket that refuses the names that a store cannot keep.
 *
 * @param problemOf the function that gives the problem of a name, or nothing for a good name
 */
export function checkedNames(container: string, files: StoreBucket, problemOf: (name: string) => string | undefined): StoreBucket {
  const checked = async (name: string): Promise<string> => {
    const problem = problemOf(name);
    return problem === undefined ? name : refuseEntry(container, name, problem);
  };
  return {
    ...files,
    get: async (name, options) => files.get(await checked(name), options),
    put: async (name, source, options) => files.put(await checked(name), source, options),
    delete: async (name, options) => files.delete(await checked(name), options),
    ...(files.restore && { restore: async (name: string) => files.restore!(await checked(name)) }),
    ...(files.versions && { versions: async (name: string) => files.versions!(await checked(name)) }),
  };
}
