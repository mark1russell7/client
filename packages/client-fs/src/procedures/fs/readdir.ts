/**
 * readdir procedure
 *
 * Read directory contents
 */

import type { Dirent } from "node:fs";
import { type ReaddirInput, type ReaddirOutput, type ReaddirEntry, type StatOutput, FileType } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { checkEntries, entriesUnder } from "./entries.js";
import { statOf } from "./stat.js";

/** The path of the procedure, for its errors. */
const READDIR = ["fs", "readdir"];

/** The errors of an entry with no readable stats: it went away, its symlink leads nowhere, or the access is refused. */
const NO_STATS: ReadonlySet<string | undefined> = new Set(["ENOENT", "ENOTDIR", "ELOOP", "EACCES", "EPERM"]);

/** This function gives the stats of an entry of a list, or undefined when the system does not give them. */
async function statsOf(path: string, readsStats: (path: string) => Promise<boolean>): Promise<StatOutput | undefined> {
  try {
    return (await readsStats(path)) ? await statOf(path) : undefined;
  } catch (error) {
    if (NO_STATS.has((error as NodeJS.ErrnoException).code)) return undefined;
    throw error;
  }
}

/** This function gives the type of an entry. */
function typeOf(entry: Dirent): FileType {
  if (entry.isFile()) return FileType.File;
  return entry.isDirectory() ? FileType.Directory : FileType.Other;
}

/**
 * This function gives the entries of a folder. It stops between two entries at the abort of the
 * signal. `readsStats` tells for each entry if the output has its stats. An entry whose stats the
 * system does not give is in the list with no stats, so one bad symlink does not end the list.
 */
export async function listFolder(input: ReaddirInput, signal?: AbortSignal, readsStats: (path: string) => Promise<boolean> = async () => true): Promise<ReaddirOutput> {
  const { path: folder, recursive, includeStats } = input;
  const entries: ReaddirEntry[] = [];
  for await (const { path, entry } of entriesUnder(folder, { enter: (_relative, _path, entry) => recursive === true && entry.isDirectory() })) {
    throwIfStopped(signal, READDIR);
    checkEntries(entries.length + 1, input.maxEntries, READDIR);
    const item: ReaddirEntry = { name: entry.name, path, type: typeOf(entry) };
    const stats = includeStats ? await statsOf(path, readsStats) : undefined;
    if (stats !== undefined) item.stats = stats;
    entries.push(item);
  }
  return { path: folder, entries };
}

/**
 * Read directory contents
 */
export function readdir(input: ReaddirInput, ctx?: StopContext): Promise<ReaddirOutput> {
  return endAtStop(ctx?.signal, READDIR, () => listFolder(input, ctx?.signal));
}
