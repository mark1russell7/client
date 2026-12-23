/**
 * The files of a container of the shape `file`. A store gives the interface `StoreBucket`. The core holds the settings of
 * the container: the permitted types, the largest size, the versions and the time limit.
 */

import type { ContainerRecord } from "../catalog/shapes.js";
import { pageOf, refuseEntry, secondsOf, type ContainerHost, type PageOptions } from "./key-space.js";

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

/** The options of a write of a file. */
export interface FilePutOptions {
  readonly type: string;
  /** The time in seconds after which the store has no such file. The default is the time limit of the container. */
  readonly seconds?: number | undefined;
  /** The metadata of the file. A query on the files of the container reads it. */
  readonly metadata?: FileMetadata | undefined;
}

/** A file with its bytes. */
export interface FileContent {
  readonly info: FileInfo;
  /** The bytes of the file, or of the range. */
  readonly bytes: Uint8Array;
}

/** The files of one container in a store. The core checks each call before the store gets it. */
export interface StoreBucket {
  /** This field is `true` when the store keeps the metadata of a file. Without it, a write with metadata is refused. */
  readonly metadata?: true;
  /** This method gives a file, or nothing. A range after the end of the file gives fewer bytes. */
  get(name: string, options: FileGetOptions): Promise<FileContent | undefined>;
  /** This method writes a file, and gives its metadata. `keep` is the number of versions that the store keeps, with the new one. */
  put(name: string, bytes: Uint8Array, options: FilePutOptions & { readonly keep: number }): Promise<FileInfo>;
  /** This method removes a file with its versions, and tells if it was there. */
  delete(name: string): Promise<boolean>;
  /** This method gives a page of the last versions, in the order of the names. A store with the capability `file-list` has it. */
  list?(page: PageOptions & { readonly limit: number }): Promise<readonly FileInfo[]>;
  /** This method gives the versions of a file, the last one first. A store with the capability `file-versions` has it. */
  versions?(name: string): Promise<readonly FileInfo[]>;
}

/** The files of one container, as a caller of the datastore uses them. */
export interface Bucket {
  /** This method gives a file, or nothing. */
  get(name: string, options?: FileGetOptions): Promise<FileContent | undefined>;
  /**
   * This method writes a file, and gives its metadata.
   *
   * @throws DatastoreRefusal when the type or the size breaks a setting of the container
   */
  put(name: string, bytes: Uint8Array, options: FilePutOptions): Promise<FileInfo>;
  /** This method removes a file with its versions, and tells if it was there. */
  delete(name: string): Promise<boolean>;
  /** This method gives a page of the last versions, in the order of the names. */
  list(page?: PageOptions): Promise<readonly FileInfo[]>;
  /** This method gives the versions of a file, the last one first. */
  versions(name: string): Promise<readonly FileInfo[]>;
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
export function bucketOf({ record, source, need, read, write }: ContainerHost<StoreBucket>): Bucket {
  /** This function checks a new file against the settings of the container. */
  const checked = (name: string, bytes: Uint8Array, type: string): ContainerRecord => {
    const own = record();
    if (name === "") refuseEntry(own.id, name, "the name of the file is empty");
    if (own.types !== undefined && !permitsType(own.types, type)) refuseEntry(own.id, name, "the container does not permit the type of the file");
    if (own.maxBytes !== undefined && bytes.byteLength > own.maxBytes) refuseEntry(own.id, name, `the file has more than ${own.maxBytes} bytes`);
    return own;
  };
  return {
    get: async (name, { range, version } = {}) => {
      record();
      if (version !== undefined) need("file-versions");
      if (range !== undefined) {
        need("file-range");
        const { start, end } = range;
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) throw new RangeError("The range of a file has a start of 0 or more, and an end that is not before the start");
      }
      return read("get", () => source.get(name, { ...(range === undefined ? {} : { range }), ...(version === undefined ? {} : { version }) }));
    },
    put: (name, bytes, { type, seconds, metadata }) =>
      write("put", () => {
        const own = checked(name, bytes, type);
        const time = secondsOf(own, name, seconds);
        if (time !== undefined) need("file-expiry");
        const keep = own.versions ?? 1;
        if (keep > 1) need("file-versions");
        if (metadata !== undefined && source.metadata !== true) refuseEntry(own.id, name, "the store keeps no metadata of a file");
        return () => source.put(name, bytes, { type, keep, ...(metadata === undefined ? {} : { metadata }), ...(time === undefined ? {} : { seconds: time }) });
      }),
    delete: (name) =>
      write("delete", () => {
        record();
        return () => source.delete(name);
      }),
    list: async (page = {}) => {
      record();
      need("file-list");
      const own = pageOf(page);
      return read("list", () => source.list!(own));
    },
    versions: async (name) => {
      record();
      need("file-versions");
      return read("versions", () => source.versions!(name));
    },
  };
}
