/**
 * fs.temp procedure (roadmap R44)
 *
 * Make a temporary folder with a name that no other folder has. Without a root, the folder is in
 * the temporary folder of the system. With the root of `createFsModule({ root })`, it is in the
 * folder `.tmp` of the root, so it stays inside the root.
 *
 * The caller removes the folder with `fs.rm`. The procedure does not remove old folders, because it cannot
 * know that no process uses them.
 */

import { mkdir, mkdtemp, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { sep } from "node:path";
import type { FsTempInput, FsTempOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";

/** The path of the procedure, for its errors. */
const TEMP = ["fs", "temp"];

/**
 * This function makes a temporary folder. `base` is the folder that holds it (default: the temporary folder of
 * the system). The prefix is only the start of the name in `base`, also when it is `.` or `..`.
 */
export async function makeTemp(input: FsTempInput, base: string, signal?: AbortSignal): Promise<FsTempOutput> {
  await mkdir(base, { recursive: true });
  throwIfStopped(signal, TEMP);
  // No path arithmetic: `join` reads the prefix `..` as the parent folder of base
  const start = base.endsWith(sep) ? base : base + sep;
  const path = await mkdtemp(start + (input.prefix ?? "procedures-"));
  if (signal?.aborted === true) {
    // The caller does not get the name of the folder, so no one can remove it later
    await rmdir(path);
    throwIfStopped(signal, TEMP);
  }
  return { path };
}

/**
 * Make a temporary folder. `base` is the folder that holds it (default: the temporary folder of
 * the system).
 */
export function fsTemp(input: FsTempInput, base: string = tmpdir(), ctx?: StopContext): Promise<FsTempOutput> {
  return endAtStop(ctx?.signal, TEMP, () => makeTemp(input, base, ctx?.signal));
}
