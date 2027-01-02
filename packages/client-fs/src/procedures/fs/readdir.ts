/**
 * readdir procedure
 *
 * Read directory contents
 */

import type * as z from "zod";
import { READDIR_DEFAULTS, withDefaults } from "../../defaults.js";
import { EntryType, type ReaddirInput, type ReaddirInputSchema, type ReaddirOutput, type ReaddirEntry, type StatOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { checkEntries, entriesUnder } from "./entries.js";
import { fileTypeOf, statOf } from "./stat.js";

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

/** The largest number of entries whose stats the list reads together. */
const STATS_PER_STEP = 16;

/**
 * This function gives the entries of a folder, sorted by name. It stops between two entries, or between two
 * groups of stats, at the abort of the signal. `readsStats` tells for each entry if the output has its stats.
 * An entry whose stats the system does not give is in the list with no stats, so one bad symlink does not end the list.
 */
export async function listFolder(input: ReaddirInput, signal?: AbortSignal, readsStats: (path: string) => Promise<boolean> = async () => true): Promise<ReaddirOutput> {
  const { path: folder, recursive, includeStats } = input;
  const entries: ReaddirEntry[] = [];
  for await (const { path, entry } of entriesUnder(folder, { enter: () => recursive === true })) {
    throwIfStopped(signal, READDIR);
    checkEntries(entries.length + 1, input.maxEntries, READDIR);
    entries.push({ name: entry.name, path, type: entry.isSymbolicLink() ? EntryType.Symlink : fileTypeOf(entry) });
  }
  const addStats = async (item: ReaddirEntry): Promise<void> => {
    const stats = await statsOf(item.path, readsStats);
    if (stats !== undefined) item.stats = stats;
  };
  for (let start = 0; includeStats && start < entries.length; start += STATS_PER_STEP) {
    throwIfStopped(signal, READDIR);
    await Promise.all(entries.slice(start, start + STATS_PER_STEP).map(addStats));
  }
  return { path: folder, entries };
}

/**
 * Read directory contents
 */
export function readdir(input: z.input<typeof ReaddirInputSchema>, ctx?: StopContext): Promise<ReaddirOutput> {
  return endAtStop(ctx?.signal, READDIR, () => listFolder(withDefaults<ReaddirInput, keyof typeof READDIR_DEFAULTS>(READDIR_DEFAULTS, input), ctx?.signal));
}
