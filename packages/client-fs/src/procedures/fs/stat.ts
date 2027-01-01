/**
 * stat procedure
 *
 * Get file or directory stats
 */

import type { Dirent, Stats } from "node:fs";
import { stat as fsStat } from "node:fs/promises";
import { endAtStop, type StopContext } from "../../stop.js";
import { FileType, type StatInput, type StatOutput } from "../../types.js";

/** This function gives the type of an entry of a folder, or of the stats of a path. The stats of a target have no type `symlink`. */
export function fileTypeOf(entry: Stats | Dirent): FileType {
  if (entry.isFile()) return FileType.File;
  if (entry.isDirectory()) return FileType.Directory;
  return entry.isSymbolicLink() ? FileType.Symlink : FileType.Other;
}

/** This function gives the output of `fs.stat` for the stats of a path. */
export function statOutput(path: string, stats: Stats): StatOutput {
  return {
    path,
    type: fileTypeOf(stats),
    size: stats.size,
    mtime: stats.mtime.toISOString(),
    ctime: stats.ctime.toISOString(),
    atime: stats.atime.toISOString(),
    mode: stats.mode,
  };
}

/** This function gives the stats of a path. */
export async function statOf(path: string): Promise<StatOutput> {
  return statOutput(path, await fsStat(path));
}

/**
 * Get file or directory stats
 */
export function stat(input: StatInput, ctx?: StopContext): Promise<StatOutput> {
  return endAtStop(ctx?.signal, ["fs", "stat"], () => statOf(input.path));
}
