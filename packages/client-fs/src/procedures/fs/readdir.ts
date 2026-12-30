/**
 * readdir procedure
 *
 * Read directory contents
 */

import type { Dirent } from "node:fs";
import { type ReaddirInput, type ReaddirOutput, type ReaddirEntry, FileType } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { entriesUnder } from "./entries.js";
import { statOf } from "./stat.js";

/** The path of the procedure, for its errors. */
const READDIR = ["fs", "readdir"];

/** This function gives the type of an entry. */
function typeOf(entry: Dirent): FileType {
  if (entry.isFile()) return FileType.File;
  return entry.isDirectory() ? FileType.Directory : FileType.Other;
}

/**
 * This function gives the entries of a folder. It stops between two entries at the abort of the
 * signal. `readsStats` tells for each entry if the output has its stats.
 */
export async function listFolder(input: ReaddirInput, signal?: AbortSignal, readsStats: (path: string) => Promise<boolean> = async () => true): Promise<ReaddirOutput> {
  const { path: folder, recursive, includeStats } = input;
  const entries: ReaddirEntry[] = [];
  for await (const { path, entry } of entriesUnder(folder, { enter: () => recursive === true })) {
    throwIfStopped(signal, READDIR);
    const item: ReaddirEntry = { name: entry.name, path, type: typeOf(entry) };
    if (includeStats && (await readsStats(path))) item.stats = await statOf(path);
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
