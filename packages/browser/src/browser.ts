/**
 * Find a Chromium browser that is already installed: Microsoft Edge, Google Chrome or Chromium.
 * The package does not download a browser. The entry `@procedures/browser/find` has this file only.
 */

import { realpathSync } from "node:fs";
import { posix, win32 } from "node:path";
import { programFilesFolders } from "@procedures/shell/cli";
import { isProgram, pathFolders } from "@procedures/shell/command";
import { BROWSERS, DATA_ORDER, SEARCH_ORDER, type BrowserKey } from "./browsers.js";
import { envFolder } from "./env-folder.js";

export type { BrowserKey } from "./browsers.js";

/** The environment variable that names the browser program. It comes before the search, and each render reads it. */
export const BROWSER_PROGRAM_ENV = "BROWSER_PROGRAM";

/**
 * The old name of `BROWSER_PROGRAM_ENV`, from `@procedures/pdf`, the first home of the search. Each browser reads it, not only
 * the print of a PDF file.
 *
 * @deprecated Use `BROWSER_PROGRAM_ENV`. The search reads this name until 2027-12-31. A later version removes it.
 */
export const BROWSER_ENV = "PDF_BROWSER";

/** The last environment variable for the browser program. Other tools use this name too. */
export const CHROME_PATH_ENV = "CHROME_PATH";

/** The program names that the search looks for on the `PATH`, in order. */
export const BROWSER_NAMES: readonly string[] = SEARCH_ORDER.flatMap((key) => BROWSERS[key].linux.programs);

/**
 * The program names on the `PATH` of Windows, in order. Chrome comes before Edge: Edge 158 on Windows exits with
 * the code 0 and makes no PDF file (issue client#756).
 */
export const WINDOWS_BROWSER_NAMES: readonly string[] = SEARCH_ORDER.flatMap((key) => BROWSERS[key].windows.onPath ?? []);

/** The options of `findBrowser`. Each one has a default from the host. */
export interface FindBrowserOptions {
  /** The browser program. When it is set, the search does not occur. */
  readonly executable?: string | undefined;
  /**
   * The browsers that the search accepts, for example `["edge"]`. The search then ignores the environment variables that name
   * a program, because they can name a different browser. The default is each browser.
   */
  readonly only?: readonly BrowserKey[] | undefined;
  /** The environment (default: `process.env`). */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** The operating system (default: `process.platform`). */
  readonly platform?: NodeJS.Platform | undefined;
  /**
   * The function that tells if a path is a program. The default is `isProgram` of `@procedures/shell`: a file, and on POSIX a
   * file that this process can start. A folder is not a program.
   */
  readonly exists?: ((path: string) => boolean) | undefined;
  /**
   * The function that gives the true path of a file.
   *
   * @deprecated Only `findBrowsers` reads it: use `FindBrowsersOptions`. The version 1.0.0, or the first version after 2027-12-31, removes it here.
   */
  readonly realPath?: ((path: string) => string) | undefined;
}

/** The options of `findBrowsers`. */
export interface FindBrowsersOptions extends FindBrowserOptions {
  /** The function that gives the true path of a file, with no symbolic link (default: `realpathSync`). */
  readonly realPath?: ((path: string) => string) | undefined;
}

/**
 * This function gives the paths that the search examines on an operating system, in order. The
 * install folders come first, then the folders of the `PATH`. The argument `only` selects some of the browsers.
 */
export function browserCandidates(platform: NodeJS.Platform, env: Readonly<Record<string, string | undefined>>, only: readonly BrowserKey[] = SEARCH_ORDER): string[] {
  const keys = SEARCH_ORDER.filter((key) => only.includes(key));
  if (platform === "win32") {
    const [programFiles, programFilesX86] = programFilesFolders(env);
    const roots = { programFiles, programFilesX86, local: envFolder(env, "LOCALAPPDATA", platform) };
    const installed = keys.flatMap((key) => {
      const { windows } = BROWSERS[key];
      return windows.roots.flatMap((root) => (roots[root] === undefined ? [] : [win32.join(roots[root], ...windows.install, windows.program)]));
    });
    const names = keys.flatMap((key) => BROWSERS[key].windows.onPath ?? []);
    return [...installed, ...pathFolders(env, "win32").flatMap((folder) => names.map((name) => win32.join(folder, name)))];
  }
  const installed: string[] = [];
  if (platform === "darwin") {
    const bundles = DATA_ORDER.filter((key) => only.includes(key)).map((key) => BROWSERS[key].mac.bundle);
    const home = envFolder(env, "HOME", platform);
    for (const folder of ["/Applications", ...(home === undefined ? [] : [posix.join(home, "Applications")])]) {
      installed.push(...bundles.map((bundle) => posix.join(folder, bundle)));
    }
  }
  const names = keys.flatMap((key) => BROWSERS[key].linux.programs);
  return [...installed, ...pathFolders(env, platform).flatMap((folder) => names.map((name) => posix.join(folder, name)))];
}

/** This function gives the browser program that the caller or the environment names, or `undefined`. */
function namedBrowser(options: FindBrowserOptions): string | undefined {
  if (options.executable !== undefined && options.executable.length > 0) return options.executable;
  if (options.only !== undefined) return undefined;
  const env = options.env ?? process.env;
  return [env[BROWSER_PROGRAM_ENV], env[BROWSER_ENV], env[CHROME_PATH_ENV]].find((value) => value !== undefined && value.length > 0);
}

/** This function gives each candidate of the search that is a program, in order. */
function* programsOf(options: FindBrowserOptions): Generator<string> {
  const exists = options.exists ?? isProgram;
  for (const candidate of browserCandidates(options.platform ?? process.platform, options.env ?? process.env, options.only)) {
    if (exists(candidate)) yield candidate;
  }
}

/**
 * This function finds the browser program. The order is `executable`, then `BROWSER_PROGRAM`, then the old name `PDF_BROWSER`,
 * then `CHROME_PATH`, then the install folders and the `PATH`. It gives `undefined` when it finds none.
 *
 * It does not examine a path that the caller or a variable names. The start of the browser then gives the error.
 */
export function findBrowser(options: FindBrowserOptions = {}): string | undefined {
  const named = namedBrowser(options);
  if (named !== undefined) return named;
  for (const program of programsOf(options)) return program;
  return undefined;
}

/**
 * This function finds Microsoft Edge, in the install folders and on the `PATH`. It is `findBrowser` with `only: ["edge"]`, so
 * it ignores the variables that name a program. It gives `undefined` on a computer with no Edge.
 */
export function findEdge(options: Omit<FindBrowserOptions, "executable" | "only" | "realPath"> = {}): string | undefined {
  return findBrowser({ env: options.env, platform: options.platform, exists: options.exists, only: ["edge"] });
}

/** This function gives the true path of a file, or the path as it is when the file system does not give one. */
function truePath(path: string, realPath: (path: string) => string): string {
  try {
    return realPath(path);
  } catch {
    return path;
  }
}

/**
 * This function finds each browser program, in the order of `findBrowser`. The first one is the answer of `findBrowser`.
 *
 * - A browser that `executable` or a variable names is the only one. The search does not occur.
 * - Two paths of one program count as one browser. On Linux, `google-chrome` is a symbolic link to `google-chrome-stable`.
 *   Windows ignores the letter case of a path.
 */
export function findBrowsers(options: FindBrowsersOptions = {}): string[] {
  const named = namedBrowser(options);
  if (named !== undefined) return [named];
  const realPath = options.realPath ?? realpathSync;
  const windows = (options.platform ?? process.platform) === "win32";
  const found = new Map<string, string>();
  for (const candidate of programsOf(options)) {
    const path = truePath(candidate, realPath);
    const key = windows ? path.toLowerCase() : path;
    if (!found.has(key)) found.set(key, candidate);
  }
  return [...found.values()];
}
