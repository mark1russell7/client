/**
 * The Node parts of the conditional GET client: an ETag store in a folder, and a count sink in a file of JSON lines.
 *
 * - The folder store keeps one file for each URL, so a read reads only the file of its URL.
 * - The time of a file is the age of its answer. A prune keeps the newest files up to a count and a size.
 * - Processes can share one folder and one count file. A write goes to a temporary file first, then a rename.
 */

import { createHash } from "node:crypto";
import { appendFile, mkdir, readdir, readFile, rm, stat, utimes } from "node:fs/promises";
import { dirname, join } from "node:path";
import { writeFileAtomic } from "@procedures/fs/files";
import { parseCallCounts, type CallCountRecord, type CallCountSink, type EtagEntry, type EtagStore } from "./conditional-get.js";
import { storeFault } from "./request-signals.js";

/** This function tells if an error is of a file that is not there. Such a file is a normal miss: no fault. */
const isMissing = (error: unknown): boolean => (error as { readonly code?: unknown } | null)?.code === "ENOENT";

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
 * A file that another process removes or holds open stays for the next prune.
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
  const file = (key: string): string => join(dir, etagFileName(key));
  /** The writes since the last prune of this store. */
  let writes = 0;

  const prune = async (): Promise<void> => {
    writes = 0;
    let names: string[];
    try {
      names = await readdir(dir);
    } catch (error) {
      if (!isMissing(error)) storeFault("prune", error);
      return;
    }
    const files: { path: string; size: number; at: number }[] = [];
    for (const name of names) {
      if (!/^[0-9a-f]{32}$/.test(name)) continue;
      try {
        const s = await stat(join(dir, name));
        files.push({ path: join(dir, name), size: s.size, at: s.mtimeMs });
      } catch {
        // Another process removed the file.
      }
    }
    files.sort((a, b) => b.at - a.at);
    let bytes = 0;
    for (const [i, f] of files.entries()) {
      bytes += f.size;
      if (i < maxEntries && bytes <= maxBytes) continue;
      try {
        await rm(f.path, { force: true });
      } catch (error) {
        // Another process holds the file open. The next prune removes it.
        storeFault("prune", error);
      }
    }
  };

  return {
    async get(key) {
      try {
        return parseEtagFile(await readFile(file(key), "utf8"));
      } catch (error) {
        if (!isMissing(error)) storeFault("get", error);
        return undefined;
      }
    },
    async set(key, entry) {
      await mkdir(dir, { recursive: true });
      await writeFileAtomic(file(key), `${entry.etag}\n${entry.text}`);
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

/** This function reads the records of a count file. A missing file gives no record. */
export async function readCallCountFile(file: string): Promise<CallCountRecord[]> {
  try {
    return parseCallCounts(await readFile(file, "utf8"));
  } catch (error) {
    if (!isMissing(error)) storeFault("count", error);
    return [];
  }
}
