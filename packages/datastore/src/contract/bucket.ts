/**
 * The files of a container of the shape `file`. A store gives the interface `StoreBucket`. The core holds the settings of
 * the container: the permitted types, the largest size, the versions and the time limit.
 */

import type { ContainerRecord } from "../catalog/shapes.js";
import { checkName, conflictOf, pageOf, refuseEntry, secondsOf, type ContainerHost, type EntryListener, type ExpectedOptions, type PageOptions, type StopFeed, type StorePage } from "./key-space.js";

/** The metadata of one version of a file. */
export interface FileInfo {
  readonly name: string;
  /** The media type, for example `image/png`. */
  readonly type: string;
  /** The size in bytes. */
  readonly size: number;
  /** The version of the file. Each write gives a new one. */
  readonly version: string;
  /** The time of the write, as an ISO 8601 text in UTC. A store with no clock does not give it. */
  readonly time?: string;
  /** The words that a caller gave with the file, for example the row that it belongs to. */
  readonly metadata?: FileMetadata;
}

/** The metadata of a file: a text for each name. */
export type FileMetadata = Readonly<Record<string, string>>;

/** The bytes of a file from `start`, and before `end`. */
export interface FileRange {
  readonly start: number;
  readonly end: number;
}

/** The options of a read of a file. */
export interface FileGetOptions {
  /** The part of the file. The default is the full file. It needs the capability `file-range`. */
  readonly range?: FileRange | undefined;
  /** The version. The default is the last one. It needs the capability `file-versions`. */
  readonly version?: string | undefined;
}

/** The options of a stream of a file. */
export interface FileStreamOptions extends Pick<FileGetOptions, "version"> {
  /** The most bytes of one chunk. The default is `STREAM_BYTES`. */
  readonly chunkBytes?: number | undefined;
}

/** The options of a write of a file. */
export interface FilePutOptions extends ExpectedOptions {
  readonly type: string;
  /** The time in seconds after which the store has no such file. The default is the time limit of the container. */
  readonly seconds?: number | undefined;
  /** The metadata of the file. A query on the files of the container reads it. */
  readonly metadata?: FileMetadata | undefined;
}

/** The options of a delete of a file. */
export interface FileDeleteOptions extends ExpectedOptions {
  /** The time in seconds in which `restore` gives the file back. The default is no such time. It needs the capability `file-grace`. */
  readonly graceSeconds?: number | undefined;
}

/** The bytes of a new file: all of them, or a stream of chunks. */
export type FileSource = Uint8Array | AsyncIterable<Uint8Array>;

/** A file with its bytes. */
export interface FileContent {
  readonly info: FileInfo;
  /** The bytes of the file, or of the range. */
  readonly bytes: Uint8Array;
}

/** A file with a stream of its bytes. */
export interface FileStream {
  readonly info: FileInfo;
  /** The chunks of one version. The stream fails with a `VersionConflictError` when the store has a newer version. */
  readonly chunks: AsyncIterable<Uint8Array>;
}

/** The most bytes of one chunk of a stream. */
export const STREAM_BYTES: number = 4 * 1024 * 1024;

/** The files of one container in a store. The core checks each call before the store gets it. */
export interface StoreBucket {
  /** This field is `true` when the store keeps the metadata of a file. Without it, a write with metadata is refused. */
  readonly metadata?: true;
  /** This method gives a file, or nothing. A range after the end of the file gives fewer bytes. */
  get(name: string, options: FileGetOptions): Promise<FileContent | undefined>;
  /**
   * This method writes a file, and gives its metadata. `keep` is the number of versions that the store keeps, with the
   * new one. A stream that fails changes nothing.
   *
   * @throws VersionConflictError when the file does not have the expected version. Then nothing changes.
   */
  put(name: string, source: FileSource, options: FilePutOptions & { readonly keep: number }): Promise<FileInfo>;
  /**
   * This method removes a file with its versions, and tells if it was there.
   *
   * @throws VersionConflictError when the file does not have the expected version. Then nothing changes.
   */
  delete(name: string, options: FileDeleteOptions): Promise<boolean>;
  /** This method gives back a file that a delete with a grace time removed, and tells if it did. A store with the capability `file-grace` has it. */
  restore?(name: string): Promise<boolean>;
  /** This method gives a page of the last versions, in the order of `compareNames`. A store with the capability `file-list` has it. */
  list?(page: StorePage): Promise<readonly FileInfo[]>;
  /** This method gives the versions of a file, the last one first. A store with the capability `file-versions` has it. */
  versions?(name: string): Promise<readonly FileInfo[]>;
  /** This method tells each change to a listener, after its promise. A store with the capability `file-feed` has it. */
  observe?(listener: EntryListener): Promise<StopFeed>;
  /** This method removes the bytes of the files whose time ended, and gives the count of the files. */
  sweep?(): Promise<number>;
}

/** The files of one container, as a caller of the datastore uses them. */
export interface Bucket {
  /** This method gives a file, or nothing. */
  get(name: string, options?: FileGetOptions): Promise<FileContent | undefined>;
  /** This method gives a file as a stream of one version, or nothing. A store with no `file-range` gives one chunk. */
  stream(name: string, options?: FileStreamOptions): Promise<FileStream | undefined>;
  /**
   * This method writes a file, and gives its metadata.
   *
   * @throws DatastoreRefusal when the type or the size breaks a setting of the container
   */
  put(name: string, source: FileSource, options: FilePutOptions): Promise<FileInfo>;
  /** This method removes a file with its versions, and tells if it was there. */
  delete(name: string, options?: FileDeleteOptions): Promise<boolean>;
  /** This method gives back a file in its grace time, and tells if it did. */
  restore(name: string): Promise<boolean>;
  /** This method gives a page of the last versions, in the order of the names. */
  list(page?: PageOptions): Promise<readonly FileInfo[]>;
  /** This method gives the versions of a file, the last one first. */
  versions(name: string): Promise<readonly FileInfo[]>;
  /** This method tells each change of a file to a listener, after its promise. */
  observe(listener: EntryListener): Promise<StopFeed>;
  /**
   * This method removes the bytes of the files whose time or grace time ended, and gives the count of the files. A host
   * starts it from time to time. No read gives such a file, also before the sweep.
   */
  sweep(): Promise<number>;
}

/** This function tells if a media type is one of the types of a container. `image/*` permits each image. */
export function permitsType(types: readonly string[], type: string): boolean {
  const own = type.toLowerCase();
  return types.some((one) => {
    const permitted = one.toLowerCase();
    return permitted === own || permitted === "*/*" || (permitted.endsWith("/*") && own.startsWith(permitted.slice(0, -1)));
  });
}

/** This function makes the files of one container with the checks of the core. */
export function bucketOf({ record, source, need, level, read, write }: ContainerHost<StoreBucket>): Bucket {
  /** This function refuses a file with too many bytes. */
  const checkSize = ({ id, maxBytes }: ContainerRecord, name: string, size: number): void => {
    if (maxBytes !== undefined && size > maxBytes) refuseEntry(id, name, `the file has more than ${maxBytes} bytes`);
  };
  /** This function counts the bytes of a stream, and stops the stream at the first chunk that is too much. */
  async function* counted(own: ContainerRecord, name: string, chunks: AsyncIterable<Uint8Array>): AsyncIterable<Uint8Array> {
    let size = 0;
    for await (const chunk of chunks) {
      size += chunk.byteLength;
      checkSize(own, name, size);
      yield chunk;
    }
  }
  /** This function checks a new file against the settings of the container. */
  const checked = (name: string, type: string): ContainerRecord => {
    const own = checkName(record(), name);
    if (name === "") refuseEntry(own.id, name, "the name of the file is empty");
    if (own.types !== undefined && !permitsType(own.types, type)) refuseEntry(own.id, name, "the container does not permit the type of the file");
    return own;
  };
  /** This function gives the option of the version, and refuses it for a store that does not compare versions. */
  const expected = (expectedVersion: string | null | undefined): ExpectedOptions => {
    if (expectedVersion === undefined) return {};
    need("file-swap");
    return { expectedVersion };
  };
  const get: Bucket["get"] = async (name, { range, version } = {}) => {
    checkName(record(), name);
    if (version !== undefined) need("file-versions");
    if (range !== undefined) {
      need("file-range");
      const { start, end } = range;
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) throw new RangeError("The range of a file has a start of 0 or more, and an end that is not before the start");
    }
    return read("get", () => source.get(name, { ...(range === undefined ? {} : { range }), ...(version === undefined ? {} : { version }) }));
  };
  return {
    get,
    stream: async (name, { version, chunkBytes = STREAM_BYTES } = {}) => {
      if (!Number.isInteger(chunkBytes) || chunkBytes < 1) throw new RangeError("The bytes of a chunk are a whole number of 1 or more");
      const isParted = level("file-range") !== "none";
      const part = (start: number) => get(name, { version, ...(isParted ? { range: { start, end: start + chunkBytes } } : {}) });
      const first = await part(0);
      if (first === undefined) return undefined;
      const { info } = first;
      const chunks = async function* (): AsyncIterable<Uint8Array> {
        if (first.bytes.byteLength > 0) yield first.bytes;
        for (let at = first.bytes.byteLength; at < info.size; ) {
          const next = await part(at);
          if (next?.info.version !== info.version) throw conflictOf(name, info.version, next && { value: next.info, version: next.info.version });
          at += next.bytes.byteLength;
          yield next.bytes;
        }
      };
      return { info, chunks: chunks() };
    },
    put: (name, bytes, { type, seconds, metadata, expectedVersion }) =>
      write("put", () => {
        const own = checked(name, type);
        const time = secondsOf(own, name, seconds);
        if (time !== undefined) need("file-expiry");
        const keep = own.versions ?? 1;
        if (keep > 1) need("file-versions");
        if (metadata !== undefined && source.metadata !== true) refuseEntry(own.id, name, "the store keeps no metadata of a file");
        const options = { type, keep, ...(metadata === undefined ? {} : { metadata }), ...expected(expectedVersion), ...(time === undefined ? {} : { seconds: time }) };
        if (bytes instanceof Uint8Array) checkSize(own, name, bytes.byteLength);
        return () => source.put(name, bytes instanceof Uint8Array ? bytes : counted(own, name, bytes), options);
      }),
    delete: (name, { expectedVersion, graceSeconds } = {}) =>
      write("delete", () => {
        const own = checkName(record(), name);
        // The time limit of the container is not a grace time, so the check gets the time of the call only.
        const { timeLimit: _limit, ...plain } = own;
        const grace = secondsOf(plain, name, graceSeconds);
        if (grace !== undefined) need("file-grace");
        const options = { ...expected(expectedVersion), ...(grace === undefined ? {} : { graceSeconds: grace }) };
        return () => source.delete(name, options);
      }),
    restore: (name) =>
      write("restore", () => {
        checkName(record(), name);
        need("file-grace");
        return () => source.restore!(name);
      }),
    list: async (page = {}) => {
      record();
      need("file-list");
      const own = pageOf(page);
      return read("list", () => source.list!(own));
    },
    versions: async (name) => {
      checkName(record(), name);
      need("file-versions");
      return read("versions", () => source.versions!(name));
    },
    observe: async (listener) => {
      record();
      need("file-feed");
      return read("observe", () => source.observe!(listener));
    },
    sweep: () =>
      write("sweep", () => {
        record();
        return async () => (await source.sweep?.()) ?? 0;
      }),
  };
}
