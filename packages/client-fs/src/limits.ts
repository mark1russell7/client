/**
 * The limits that a host sets for the file procedures: `createFsModule({ limits })` and `confineToRoot()`.
 *
 * A caller can give its own limit with a call (`maxBytes` or `maxEntries`). The smaller limit applies, so a caller cannot
 * get more of the memory of the host than the host permits. A content to write has only the limit of the host.
 */

import { DEFAULT_MAX_BYTES } from "./procedures/fs/read.js";
import type { FsHashInput, FsWriteJsonInput, GlobInput, ReaddirInput, ReadInput, ReadJsonInput, WriteInput } from "./types.js";

/** The limits of a host. A limit that is absent does not apply. */
export interface FsLimits {
  /** The most bytes of one `fs.read` or `fs.read.json`. More give `ERR_FS_FILE_TOO_LARGE`. */
  readBytes?: number | undefined;
  /** The most bytes of the file of one `fs.hash`. More give `ERR_FS_FILE_TOO_LARGE`. */
  hashBytes?: number | undefined;
  /** The most bytes of one `fs.write` or `fs.write.json`. More give `ERR_FS_CONTENT_TOO_LARGE`, and the file does not change. */
  writeBytes?: number | undefined;
  /** The most entries in the answer of one `fs.readdir` or `fs.glob`. More give `ERR_FS_TOO_MANY_ENTRIES`. */
  entries?: number | undefined;
}

/** The code of a content that the host does not let a call write. */
export const CONTENT_TOO_LARGE = "ERR_FS_CONTENT_TOO_LARGE";

/** The names of the limits. */
const NAMES: readonly (keyof FsLimits)[] = ["readBytes", "hashBytes", "writeBytes", "entries"];

/** This function gives the smaller of two limits. */
function smaller(host: number | undefined, caller: number | undefined): number | undefined {
  return host === undefined || caller === undefined ? (host ?? caller) : Math.min(host, caller);
}

/** This function refuses a content with more bytes than the host permits. */
function checkContent(bytes: number, limit: number | undefined): void {
  if (limit === undefined || bytes <= limit) return;
  const message = `fs.write: the content has ${String(bytes)} bytes, and the host permits ${String(limit)}.`;
  throw Object.assign(new RangeError(message), { code: CONTENT_TOO_LARGE });
}

/** The input of each procedure with the limits of the host. A procedure that is not here has no limit. */
const LIMITED: Readonly<Record<string, (input: never, limits: FsLimits) => unknown>> = {
  "fs.read": (input: ReadInput, { readBytes }) => ({ ...input, maxBytes: smaller(readBytes, input.maxBytes ?? DEFAULT_MAX_BYTES) }),
  "fs.read.json": (input: ReadJsonInput, { readBytes }) => ({ ...input, maxBytes: smaller(readBytes, input.maxBytes ?? DEFAULT_MAX_BYTES) }),
  "fs.hash": (input: FsHashInput, { hashBytes }) => ({ ...input, maxBytes: smaller(hashBytes, input.maxBytes) }),
  "fs.readdir": (input: ReaddirInput, { entries }) => ({ ...input, maxEntries: smaller(entries, input.maxEntries) }),
  "fs.glob": (input: GlobInput, { entries }) => ({ ...input, maxEntries: smaller(entries, input.maxEntries) }),
  "fs.write": (input: WriteInput, { writeBytes }) => {
    checkContent(Buffer.byteLength(input.content, input.encoding as BufferEncoding), writeBytes);
    return input;
  },
  "fs.write.json": (input: FsWriteJsonInput, { writeBytes }) => {
    // The text is made one more time for the write. Only a host with this limit has that cost.
    if (writeBytes === undefined) return input;
    // A value with no JSON form, for example a function, has no size. The write gives its error.
    const text = JSON.stringify(input.value ?? null, null, input.indent ?? 2) as string | undefined;
    if (text !== undefined) checkContent(Buffer.byteLength(text) + 1, writeBytes);
    return input;
  },
};

/** This function refuses limits that are not counts. With `NaN` as a limit, no call would be over it. */
export function checkLimits(limits: FsLimits): void {
  for (const name of Object.keys(limits)) {
    if (!(NAMES as readonly string[]).includes(name)) throw new TypeError(`The file procedures have no limit ${JSON.stringify(name)}. The limits are ${NAMES.join(", ")}`);
  }
  for (const name of NAMES) {
    const value = limits[name];
    if (value !== undefined && !(Number.isSafeInteger(value) && value >= 0)) throw new TypeError(`The limit ${name} of the file procedures must be an integer of 0 or more`);
  }
}

/** This function gives the handler of a procedure with the limits of a host. `key` is the key of the procedure. */
export function withLimits<I, C, O>(key: string, handler: (input: I, ctx: C) => O | Promise<O>, limits: FsLimits): (input: I, ctx: C) => O | Promise<O> {
  const limit = LIMITED[key] as ((input: I, limits: FsLimits) => I) | undefined;
  return limit === undefined ? handler : async (input, ctx) => handler(limit(input, limits), ctx);
}
