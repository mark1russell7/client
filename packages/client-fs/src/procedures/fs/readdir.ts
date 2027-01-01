/**
 * readdir procedure
 *
 * Read directory contents
 */

import type * as z from "zod";
import { READDIR_DEFAULTS, withDefaults } from "../../defaults.js";
import { EntryType, type ReaddirInput, type ReaddirInputSchema, type ReaddirOutput, type ReaddirEntry } from "../../types.js";
import { isMissing } from "../../link-target.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { entriesUnder } from "./entries.js";
import { fileTypeOf, statOf } from "./stat.js";

/** The path of the procedure, for its errors. */
const READDIR = ["fs", "readdir"];

/** The largest number of entries whose stats the list reads together. */
const STATS_PER_STEP = 16;

/** True for the error of a path with no target: an entry that is gone, a symlink to a missing path, or a loop of symlinks. */
function hasNoTarget(error: unknown): boolean {
  return isMissing(error) || (error as NodeJS.ErrnoException | undefined)?.code === "ELOOP";
}

/**
 * This function gives the entries of a folder, sorted by name. It stops between two entries, or between two
 * groups of stats, at the abort of the signal. `readsStats` tells for each entry if the output has its stats.
 * An entry has no stats when it goes away after the walk, or when it is a symlink with no target.
 */
export async function listFolder(input: ReaddirInput, signal?: AbortSignal, readsStats: (path: string) => Promise<boolean> = async () => true): Promise<ReaddirOutput> {
  const { path: folder, recursive, includeStats } = input;
  const entries: ReaddirEntry[] = [];
  for await (const { path, entry } of entriesUnder(folder, { enter: () => recursive === true })) {
    throwIfStopped(signal, READDIR);
    entries.push({ name: entry.name, path, type: entry.isSymbolicLink() ? EntryType.Symlink : fileTypeOf(entry) });
  }
  const addStats = async (item: ReaddirEntry): Promise<void> => {
    try {
      if (await readsStats(item.path)) item.stats = await statOf(item.path);
    } catch (error) {
      if (!hasNoTarget(error)) throw error;
    }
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
