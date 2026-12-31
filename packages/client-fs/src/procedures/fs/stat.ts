/**
 * stat procedure
 *
 * Get file or directory stats
 */

import type { Stats } from "node:fs";
import { stat as fsStat } from "node:fs/promises";
import { endAtStop, type StopContext } from "../../stop.js";
import { FileType, type StatInput, type StatOutput } from "../../types.js";

/** This function gives the output of `fs.stat` for the stats of a path. */
export function statOutput(path: string, stats: Stats): StatOutput {
  let type: FileType = FileType.Other;
  if (stats.isFile()) type = FileType.File;
  else if (stats.isDirectory()) type = FileType.Directory;

  return {
    path,
    type,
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
