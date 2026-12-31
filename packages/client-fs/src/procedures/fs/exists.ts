/**
 * exists procedure
 *
 * Check if file or directory exists
 */

import { type ExistsInput, type ExistsOutput } from "../../types.js";
import { endAtStop, type StopContext } from "../../stop.js";
import { statOf } from "./stat.js";

/** This function tells if something exists at a path, with its stats. */
export async function existsAt(path: string): Promise<ExistsOutput> {
  try {
    return { exists: true, stats: await statOf(path) };
  } catch {
    return { exists: false };
  }
}

/**
 * Check if file or directory exists
 */
export function exists(input: ExistsInput, ctx?: StopContext): Promise<ExistsOutput> {
  return endAtStop(ctx?.signal, ["fs", "exists"], () => existsAt(input.path));
}
