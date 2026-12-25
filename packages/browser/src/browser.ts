/**
 * Find a Chromium browser that is already installed: Microsoft Edge, Google Chrome or Chromium.
 * The package does not download a browser.
 */

import { existsSync, realpathSync } from "node:fs";
import { posix, win32 } from "node:path";

/**
 * The environment variable that names the browser program. It comes before the search. The name
 * comes from `@procedures/pdf`, the first home of the search, and each render reads it.
 */
export const BROWSER_ENV = "PDF_BROWSER";

/** The second environment variable for the browser program. Other tools use this name too. */
export const CHROME_PATH_ENV = "CHROME_PATH";

/** The program names that the search looks for on the `PATH`, in order. */
export const BROWSER_NAMES: readonly string[] = [
  "google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
  "microsoft-edge",
  "microsoft-edge-stable",
];

/**
 * The program names on the `PATH` of Windows, in order. Chrome comes before Edge: Edge 158 on Windows exits with
 * the code 0 and makes no PDF file (issue client#756).
 */
export const WINDOWS_BROWSER_NAMES: readonly string[] = ["chrome.exe", "msedge.exe"];

/** The options of `findBrowser`. Each one has a default from the host. */
export interface FindBrowserOptions {
  /** The browser program. When it is set, the search does not occur. */
  readonly executable?: string | undefined;
  /** The environment (default: `process.env`). */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** The operating system (default: `process.platform`). */
  readonly platform?: NodeJS.Platform | undefined;
  /** The function that tells if a file exists (default: `existsSync`). */
  readonly exists?: ((path: string) => boolean) | undefined;
  /** The function that gives the true path of a file, with no symbolic link (default: `realpathSync`). `findBrowsers` uses it. */
  readonly realPath?: ((path: string) => string) | undefined;
}

/** This function gives the folders of the `PATH`, in order. */
function pathFolders(env: Readonly<Record<string, string | undefined>>, windows: boolean): string[] {
  const value = windows ? (env["Path"] ?? env["PATH"]) : env["PATH"];
  if (value === undefined) return [];
  return value.split(windows ? ";" : ":").filter((folder) => folder.length > 0);
}

/**
 * This function gives the paths that the search examines on an operating system, in order. The
 * install folders come first, then the folders of the `PATH`.
 */
export function browserCandidates(platform: NodeJS.Platform, env: Readonly<Record<string, string | undefined>>): string[] {
  if (platform === "win32") {
    const programFiles = env["ProgramFiles"] ?? env["PROGRAMFILES"] ?? "C:\\Program Files";
    const programFilesX86 = env["ProgramFiles(x86)"] ?? env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)";
    const localAppData = env["LOCALAPPDATA"];
    // Chrome and Chromium come before Edge. Edge 158 exits with the code 0 and makes no PDF file (issue client#756).
    const installed = [
      win32.join(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
      win32.join(programFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
      ...(localAppData !== undefined
        ? [win32.join(localAppData, "Google", "Chrome", "Application", "chrome.exe"), win32.join(localAppData, "Chromium", "Application", "chrome.exe")]
        : []),
      win32.join(programFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
      win32.join(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
    ];
    const onPath = pathFolders(env, true).flatMap((folder) => WINDOWS_BROWSER_NAMES.map((name) => win32.join(folder, name)));
    return [...installed, ...onPath];
  }
  const installed: string[] = [];
  if (platform === "darwin") {
    const bundles = [
      "Google Chrome.app/Contents/MacOS/Google Chrome",
      "Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "Chromium.app/Contents/MacOS/Chromium",
    ];
    const home = env["HOME"];
    installed.push(...bundles.map((bundle) => posix.join("/Applications", bundle)));
    if (home !== undefined) installed.push(...bundles.map((bundle) => posix.join(home, "Applications", bundle)));
  }
  const onPath = pathFolders(env, false).flatMap((folder) => BROWSER_NAMES.map((name) => posix.join(folder, name)));
  return [...installed, ...onPath];
}

/** This function gives the browser program that the caller or the environment names, or `undefined`. */
function namedBrowser(options: FindBrowserOptions): string | undefined {
  if (options.executable !== undefined && options.executable.length > 0) return options.executable;
  const env = options.env ?? process.env;
  return [env[BROWSER_ENV], env[CHROME_PATH_ENV]].find((value) => value !== undefined && value.length > 0);
}

/**
 * This function finds the browser program. The order is `executable`, then `PDF_BROWSER`, then
 * `CHROME_PATH`, then the install folders and the `PATH`. It gives `undefined` when it finds none.
 */
export function findBrowser(options: FindBrowserOptions = {}): string | undefined {
  const named = namedBrowser(options);
  if (named !== undefined) return named;
  const exists = options.exists ?? existsSync;
  return browserCandidates(options.platform ?? process.platform, options.env ?? process.env).find((candidate) => exists(candidate));
}

/** The end of the path of Microsoft Edge on each operating system. */
const EDGE_PROGRAM = /(?:^|[\\/])(?:msedge\.exe|microsoft-edge(?:-stable)?|Microsoft Edge)$/;

/**
 * This function finds Microsoft Edge, in the install folders and on the `PATH`. It ignores `PDF_BROWSER` and
 * `CHROME_PATH`, because they can name a different browser. It gives `undefined` on a computer with no Edge.
 */
export function findEdge(options: Omit<FindBrowserOptions, "executable" | "realPath"> = {}): string | undefined {
  const exists = options.exists ?? existsSync;
  return browserCandidates(options.platform ?? process.platform, options.env ?? process.env).find((candidate) => EDGE_PROGRAM.test(candidate) && exists(candidate));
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
 * - A browser that `executable`, `PDF_BROWSER` or `CHROME_PATH` names is the only one. The search does not occur.
 * - Two paths of one program count as one browser. On Linux, `google-chrome` is a symbolic link to `google-chrome-stable`.
 *   Windows ignores the letter case of a path.
 */
export function findBrowsers(options: FindBrowserOptions = {}): string[] {
  const named = namedBrowser(options);
  if (named !== undefined) return [named];
  const exists = options.exists ?? existsSync;
  const realPath = options.realPath ?? realpathSync;
  const platform = options.platform ?? process.platform;
  const found = new Map<string, string>();
  for (const candidate of browserCandidates(platform, options.env ?? process.env)) {
    if (!exists(candidate)) continue;
    const path = truePath(candidate, realPath);
    const key = platform === "win32" ? path.toLowerCase() : path;
    if (!found.has(key)) found.set(key, candidate);
  }
  return [...found.values()];
}
