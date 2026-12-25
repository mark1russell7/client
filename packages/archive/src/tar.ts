/**
 * Tar and tar.gz archives.
 *
 * - The list is `listTarEntries` of `@mark1russell7/files/archive`. It skips each body, and it stops at the limit of
 *   entries or of bytes, so a compressed archive with a very large content stops early. It refuses a header that two tar
 *   programs read in two ways, so the check sees the same archive as the extract.
 * - The extract and the create use `tar` (node-tar), the tar library of npm. The extract runs after the check of
 *   `planExtract()`. It keeps the protections of node-tar: no absolute path, no `..`, and no write through a symbolic
 *   link. Its filter lets only the checked entries through, and `strict` makes each warning an error.
 */

import { createReadStream } from "node:fs";
import { gzipSync } from "node:zlib";
import { writeFile } from "node:fs/promises";
import { listTarEntries, type TarEntryInfo } from "@mark1russell7/files/archive";
import { create, extract } from "tar";
import { ArchiveError } from "./errors.js";

/** An error of node-tar as an `ArchiveError`. */
function archiveErrorOf(error: unknown): ArchiveError {
  if (error instanceof ArchiveError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new ArchiveError("BAD_ARCHIVE", `The tar archive is damaged: ${message}`);
}

/**
 * This function reads the headers of a tar or tar.gz archive. It throws `TOO_LARGE` at more than `maxEntries` entries
 * or more than `maxBytes` bytes, and `BAD_ARCHIVE` for each other error of the archive.
 */
export async function readTarEntries(path: string, limits: { maxEntries: number; maxBytes: number }): Promise<readonly TarEntryInfo[]> {
  const result = await listTarEntries(createReadStream(path), { entries: limits.maxEntries, totalBytes: limits.maxBytes });
  if (result.ok) return result.entries;
  const { kind, message, entry } = result.error;
  if (kind === "limit") throw new ArchiveError("TOO_LARGE", message, entry);
  throw new ArchiveError("BAD_ARCHIVE", `The tar archive is damaged: ${message}`, entry);
}

/**
 * This function extracts a tar or tar.gz archive into `target`, after the check. Only the names
 * of `allowed` pass the filter. A name that the check did not see is an error at the end.
 */
export async function extractTar(path: string, target: string, allowed: ReadonlySet<string>): Promise<void> {
  const refused: string[] = [];
  try {
    await extract({
      file: path,
      cwd: target,
      strict: true,
      preservePaths: false,
      preserveOwner: false,
      // Remove an old file before the new one: the write never goes through a link or into a hard link
      unlink: true,
      filter: (name: string) => {
        if (allowed.has(name)) return true;
        refused.push(name);
        return false;
      },
    });
  } catch (error) {
    throw archiveErrorOf(error);
  }
  const unexpected = refused.filter((name) => name.split(/[/\\]+/).some((part) => part !== "" && part !== "."));
  if (unexpected.length > 0) {
    throw new ArchiveError("BAD_ARCHIVE", `The archive changed during the extract: ${unexpected[0]} was not in the check`, unexpected[0]);
  }
}

/**
 * This function writes a tar or tar.gz archive of the `names` (relative to `cwd`) to `file`. The
 * names are the full list: the walk of `archive.create` gives each file and folder.
 */
export async function createTar(file: string, cwd: string, names: readonly string[], gzip: boolean): Promise<void> {
  if (names.length === 0) {
    // An empty tar: two blocks of zeros
    const empty = Buffer.alloc(1024);
    await writeFile(file, gzip ? gzipSync(empty) : empty, { flag: "wx" });
    return;
  }
  await create({ file, cwd, gzip, portable: true, follow: false, noDirRecurse: true }, [...names]);
}
