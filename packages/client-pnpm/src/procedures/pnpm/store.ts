/**
 * pnpm.store.path procedure
 *
 * Get the pnpm store path for snapshot/restore operations.
 * Cross-platform support for Windows, macOS, and Linux.
 */

import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { posix, win32 } from "node:path";
import type { ProcedureContext } from "@procedures/client";
import { runPnpm } from "./shared.js";
import type { PnpmStorePathInput, PnpmStorePathOutput } from "../../types.js";

/** The folder of the newest store format that this package knows: the one of pnpm 11 and 12. */
const NEWEST_STORE = "v11";

/**
 * Get pnpm store path
 *
 * Runs `pnpm store path` through `shell.run` (argv, no shell) to get the actual store location.
 * When pnpm gives no path, `success` is false, `stderr` has the reason, and `path` is the default
 * of the platform. A caller that needs the true store reads `success` first.
 *
 * The default is the first of these folders that has a store, with its newest format:
 * - `$PNPM_HOME/store`, then `$XDG_DATA_HOME/pnpm/store`
 * - Windows: `%LOCALAPPDATA%\\pnpm\\store`, then `%APPDATA%\\pnpm\\store`
 * - macOS: `~/Library/pnpm/store`
 * - macOS and Linux: `~/.local/share/pnpm/store`, then `~/.pnpm-store`
 *
 * @example
 * const result = await ctx.client.call(["pnpm", "store", "path"], {});
 * console.log(result.path); // "C:\Users\user\AppData\Local\pnpm\store\v11"
 */
export async function pnpmStorePath(input: PnpmStorePathInput, ctx: ProcedureContext): Promise<PnpmStorePathOutput> {
  const platform = process.platform;
  // runPnpm does not throw: pnpm not found or a failed command gives a result that is not a success
  const result = await runPnpm(["store", "path"], input, ctx);
  const printed = result.success ? result.stdout.trim() : "";
  const storePath = printed || defaultStorePath(platform);

  return {
    path: storePath,
    exists: existsSync(storePath),
    platform,
    success: printed !== "",
    exitCode: result.exitCode,
    stderr: result.stderr,
  };
}

/** The folders that can hold the store, in the order in which pnpm looks for them. */
function storeFolders(platform: string): string[] {
  const { join } = platform === "win32" ? win32 : posix;
  const env = (name: string): string | undefined => process.env[name] || undefined;
  const inData = (folder: string | undefined): string[] => (folder === undefined ? [] : [join(folder, "pnpm", "store")]);
  const home = env("PNPM_HOME");
  const first = [...(home === undefined ? [] : [join(home, "store")]), ...inData(env("XDG_DATA_HOME"))];
  if (platform === "win32") {
    return [...first, ...inData(env("LOCALAPPDATA") ?? join(env("USERPROFILE") ?? homedir(), "AppData", "Local")), ...inData(env("APPDATA"))];
  }
  const user = env("HOME") ?? homedir();
  const library = platform === "darwin" ? [join(user, "Library", "pnpm", "store")] : [];
  return [...first, ...library, join(user, ".local", "share", "pnpm", "store"), join(user, ".pnpm-store")];
}

/** This function gives the folder of the newest format in a store folder, for example `v11`. Undefined: there is none. */
function newestFormat(folder: string): string | undefined {
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    return undefined;
  }
  const versions = names.flatMap((name) => /^v(\d+)$/.exec(name)?.[1] ?? []).map(Number);
  return versions.length === 0 ? undefined : `v${Math.max(...versions)}`;
}

/** This function gives the default store path of a platform: the first folder with a store, or the first folder. */
function defaultStorePath(platform: string): string {
  const { join } = platform === "win32" ? win32 : posix;
  const folders = storeFolders(platform);
  for (const folder of folders) {
    const format = newestFormat(folder);
    if (format !== undefined) return join(folder, format);
  }
  return join(folders[0]!, NEWEST_STORE);
}
