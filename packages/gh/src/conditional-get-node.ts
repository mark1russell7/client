/**
 * The Node parts of the conditional GET client: an ETag store in a folder, and a count sink in a file of JSON lines.
 *
 * - The folder store keeps one file for each request, so a read reads only the file of its request.
 * - The time of a file is the age of its answer. A prune keeps the newest files up to a count and a size.
 * - A file holds an answer of the API, and that answer can be private. Thus only the user of the process can read the files.
 * - Processes can share one folder and one count file. A write goes to a temporary file first, then a rename.
 */

import { createHash } from "node:crypto";
import { appendFile, mkdir, readdir, readFile, rm, stat, utimes } from "node:fs/promises";
import { dirname, join } from "node:path";
import { writeFileAtomic } from "@procedures/fs/files";
import { parseCallCounts, type CallCountRecord, type CallCountSink, type EtagEntry, type EtagStore } from "./conditional-get.js";

/** The options of `fileEtagStore`. */
export interface FileEtagStoreOptions {
  /** This folder holds the files of the store. The store makes it at the first write. */
  readonly dir: string;
  /** This count is the most files that a prune keeps. The default is 3,000. */
  readonly maxEntries?: number | undefined;
  /** This size is the most bytes that a prune keeps. The default is 128 MiB. */
  readonly maxBytes?: number | undefined;
  /** This count is the writes between two prunes. The default is 200. `flush` also prunes after a write. */
  readonly pruneEvery?: number | undefined;
}

/** The name of the temporary file of an atomic write of this store. A write that stops before its end leaves the file. */
const TEMPORARY_NAME = /^\.[0-9a-f]{32}\.[0-9a-f]{16}\.tmp$/;
/** The age of a temporary file that no write uses any more: one hour. */
const TEMPORARY_MS = 3_600_000;

/** This function gives the file name of a key: 32 hex digits of its SHA-256. */
export function etagFileName(key: string): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 32);
}

/** This function parses the text of a store file: the ETag on the first line, then the body. It gives `undefined` for no line break. */
export function parseEtagFile(text: string): EtagEntry | undefined {
  const i = text.indexOf("\n");
  return i <= 0 ? undefined : { etag: text.slice(0, i), text: text.slice(i + 1) };
}

/**
 * This function makes an ETag store in a folder. Each file holds one answer. A prune removes the oldest files first.
 * A file that another process removes or holds open stays for the next prune. An answer that does not fit into the size is removed,
 * and the smaller answers after it stay. A prune also removes the temporary files of writes that stopped more than one hour before.
 *
 * A prune reads the state of each file, and only a write makes the folder larger. Thus a `flush` with no write since the last
 * prune of this store does nothing. A short process that only reads ends without that cost.
 */
export function fileEtagStore(options: FileEtagStoreOptions): EtagStore {
  const dir = options.dir;
  const maxEntries = options.maxEntries ?? 3000;
  const maxBytes = options.maxBytes ?? 128 * 1024 * 1024;
  const pruneEvery = options.pruneEvery ?? 200;
  for (const [name, value] of [["count", maxEntries], ["size", maxBytes], ["prune count", pruneEvery]] as const) {
    if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`The ${name} of a file ETag store is not a whole number of 1 or more.`);
  }
  /** This function removes one file. A file that another process holds open stays for the next prune. */
  const remove = async (path: string): Promise<void> => {
    try {
      await rm(path, { force: true });
    } catch {
      // The next prune removes the file.
    }
  };
  const file = (key: string): string => join(dir, etagFileName(key));
  /** The writes since the last prune of this store. */
  let writes = 0;

  const prune = async (): Promise<void> => {
    writes = 0;
    let names: string[];
    try {
      names = await readdir(dir);
    } catch {
      return;
    }
    const files: { path: string; size: number; at: number }[] = [];
    for (const name of names) {
      const temporary = TEMPORARY_NAME.test(name);
      if (!temporary && !/^[0-9a-f]{32}$/.test(name)) continue;
      const path = join(dir, name);
      try {
        const s = await stat(path);
        if (!temporary) files.push({ path, size: s.size, at: s.mtimeMs });
        else if (Date.now() - s.mtimeMs > TEMPORARY_MS) await remove(path);
      } catch {
        // Another process removed the file.
      }
    }
    files.sort((a, b) => b.at - a.at);
    let bytes = 0;
    let kept = 0;
    for (const f of files) {
      if (kept < maxEntries && bytes + f.size <= maxBytes) {
        kept += 1;
        bytes += f.size;
      } else {
        await remove(f.path);
      }
    }
  };

  return {
    async get(key) {
      try {
        return parseEtagFile(await readFile(file(key), "utf8"));
      } catch {
        return undefined;
      }
    },
    async set(key, entry) {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFileAtomic(file(key), `${entry.etag}\n${entry.text}`, { mode: 0o600 });
      writes += 1;
      if (writes >= pruneEvery) await prune();
    },
    async touch(key) {
      const at = new Date();
      await utimes(file(key), at, at);
    },
    async flush() {
      if (writes > 0) await prune();
    },
  };
}

/** The options of `fileCountSink`. */
export interface FileCountSinkOptions {
  /** This size is the most bytes of the file. Past it, the sink keeps the newest half of the lines. The default is 1 MiB. */
  readonly maxBytes?: number | undefined;
}

/**
 * This function makes a count sink that adds each record as one JSON line to `file`. It makes the folder of the file.
 * A meter reads the file with `readCallCountFile`. A trim can lose a line that another process adds at the same time.
 */
export function fileCountSink(file: string, options: FileCountSinkOptions = {}): CallCountSink {
  const maxBytes = options.maxBytes ?? 1024 * 1024;
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new RangeError("The size of a count file is not a whole number of 1 or more.");
  return async (record) => {
    await mkdir(dirname(file), { recursive: true });
    await appendFile(file, `${JSON.stringify(record)}\n`, "utf8");
    if ((await stat(file)).size <= maxBytes) return;
    const lines = (await readFile(file, "utf8")).split("\n").filter((line) => line !== "");
    await writeFileAtomic(file, `${lines.slice(Math.floor(lines.length / 2)).join("\n")}\n`);
  };
}

/** This function reads the records of a count file. A missing file gives no record. Each other error of the read goes to the caller. */
export async function readCallCountFile(file: string): Promise<CallCountRecord[]> {
  try {
    return parseCallCounts(await readFile(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code === "ENOENT") return [];
    throw error;
  }
}
