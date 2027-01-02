/**
 * The procedures of @procedures/browser as data. An import of this file registers nothing.
 *
 * - `browser.screenshot` takes a picture of a page. Each request goes through a host policy. The
 *   default policy lets the page reach each public host. It refuses loopback, private and the other special addresses.
 * - `browser.find` gives the browsers of this computer.
 * - `browser.bookmarks.list` and `browser.bookmarks.read` read the bookmarks files of the profiles.
 */

import { homedir } from "node:os";
import {
  createProcedure,
  definePackage,
  withPrivateMessage,
  type AnyProcedure,
  type PackageDefinition,
  type ProcedureContext,
  type ProcedureModule,
  type ProcedureRegistry,
  PROCEDURE_REGISTRY,
  registerModules,
} from "@procedures/client";
import { createHostPolicy, type HostPolicyOptions } from "@procedures/http";
import { findBrowsers, type FindBrowserOptions } from "./browser.js";
import type { BrowserLauncher } from "./cdp.js";
import { browserDataFolders, diskFileAccess, type BrowserDataFolder, type FileAccess } from "./profiles.js";
import { browserBookmarksList, browserBookmarksRead, type BookmarksSettings } from "./procedures/browser/bookmarks.js";
import { browserScreenshot, type ScreenshotSettings } from "./procedures/browser/screenshot.js";
import {
  BrowserBookmarksListInputSchema,
  BrowserBookmarksListOutputSchema,
  BrowserBookmarksReadInputSchema,
  BrowserBookmarksReadOutputSchema,
  BrowserFindInputSchema,
  BrowserFindOutputSchema,
  BrowserScreenshotInputSchema,
  BrowserScreenshotOutputSchema,
  type BrowserBookmarksListInput,
  type BrowserBookmarksListOutput,
  type BrowserBookmarksReadInput,
  type BrowserBookmarksReadOutput,
  type BrowserFindInput,
  type BrowserFindOutput,
  type BrowserScreenshotInput,
  type BrowserScreenshotOutput,
} from "./types.js";

/** The options of `createBrowserModule()`: the host policy and the settings of this computer. A caller cannot change them. */
export interface BrowserModuleOptions extends HostPolicyOptions {
  /** The search of the browser program. A host can name the program in `executable`. */
  readonly search?: FindBrowserOptions | undefined;
  /** More flags for the browser. A browser that runs as root needs `["--no-sandbox"]`. */
  readonly args?: readonly string[] | undefined;
  /** The function that starts the browser. The tests give their own. */
  readonly launcher?: BrowserLauncher | undefined;
  /** The folders of the user data of the browsers. The default is the folders of `browserDataFolders` for this computer. */
  readonly dataFolders?: readonly BrowserDataFolder[] | undefined;
  /** The file operations of the bookmarks. The default is the disk. */
  readonly files?: FileAccess | undefined;
}

/**
 * This function runs the work of a call. The message of an error names a path, an address or an id of the caller, so it is
 * private. The caller gets the message, and the spans and the log records get only the code.
 */
async function privately<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw withPrivateMessage(error);
  }
}

/** This function gives the procedures of this package with the settings of a host. A bad entry of `allow` throws. */
function browserProceduresOf(options: BrowserModuleOptions): AnyProcedure[] {
  const { search = {}, args, launcher, dataFolders, files = diskFileAccess, ...hosts } = options;
  const shot: ScreenshotSettings = { policy: createHostPolicy(hosts), search, args, launcher };
  const bookmarks: BookmarksSettings = { folders: () => dataFolders ?? browserDataFolders(process.platform, process.env, homedir()), files };

  const screenshot = createProcedure()
    .path(["browser", "screenshot"])
    .input(BrowserScreenshotInputSchema)
    .output(BrowserScreenshotOutputSchema)
    .meta({
      description: "Take a picture of a web page with a headless Chromium browser. A page from html or file can show other files of this computer",
      args: [],
      shorts: { output: "o", timeout: "t" },
      output: "json",
      // The browser reads the page and the files and addresses that the page names. It is a program, and it replaces the output file
      effects: { reads: ["fs", "network", "process"], writes: ["fs", "process"], destructive: true },
      job: { kind: "browser" },
      fsRoot: { refuse: "a page from html or file can show files that are outside the root" },
    })
    .handler((input: BrowserScreenshotInput, ctx: ProcedureContext): Promise<BrowserScreenshotOutput> => privately(() => browserScreenshot(input, shot, ctx.signal)))
    .build();

  const find = createProcedure()
    .path(["browser", "find"])
    .input(BrowserFindInputSchema)
    .output(BrowserFindOutputSchema)
    .meta({
      description: "Find the Chromium browsers of this computer: Microsoft Edge, Google Chrome and Chromium. The search starts no browser",
      args: [],
      shorts: {},
      output: "json",
      effects: { reads: ["fs", "env"], writes: [] },
      fsRoot: { refuse: "it reads the install folders and the folders of PATH, and they are outside the root" },
    })
    .handler(async (_input: BrowserFindInput): Promise<BrowserFindOutput> => {
      const browsers = findBrowsers(search);
      return { ...(browsers[0] === undefined ? {} : { browser: browsers[0] }), browsers };
    })
    .build();

  const outside = { refuse: "it reads the profiles of the browsers, and they are outside the root" };

  const list = createProcedure()
    .path(["browser", "bookmarks", "list"])
    .input(BrowserBookmarksListInputSchema)
    .output(BrowserBookmarksListOutputSchema)
    .meta({
      description: "List the bookmarks files of the profiles of Chrome, Edge and Chromium on this computer, with no path",
      args: [],
      shorts: {},
      output: "json",
      effects: { reads: ["fs", "env"], writes: [] },
      fsRoot: outside,
    })
    .handler((input: BrowserBookmarksListInput): Promise<BrowserBookmarksListOutput> => privately(() => browserBookmarksList(input, bookmarks)))
    .build();

  const read = createProcedure()
    .path(["browser", "bookmarks", "read"])
    .input(BrowserBookmarksReadInputSchema)
    .output(BrowserBookmarksReadOutputSchema)
    .meta({
      description: "Read the folders and the sites of one bookmarks file, by its id from browser.bookmarks.list",
      args: ["id"],
      shorts: {},
      output: "json",
      effects: { reads: ["fs", "env"], writes: [] },
      fsRoot: outside,
    })
    .handler((input: BrowserBookmarksReadInput): Promise<BrowserBookmarksReadOutput> => privately(() => browserBookmarksRead(input, bookmarks)))
    .build();

  return [screenshot, find, list, read];
}

const packageOf = (options: BrowserModuleOptions): PackageDefinition => definePackage("@procedures/browser", browserProceduresOf(options));

/** The module of this package, for `createRegistry()`: its procedures as data, with the default host policy. */
export const browserModule: ProcedureModule = packageOf({}).module;

export default browserModule;

/**
 * This function gives the module of this package with the settings of a host. A bad entry of `allow` throws here.
 *
 * ```ts
 * createRegistry(createBrowserModule({ allow: ["localhost:3000"], args: ["--no-sandbox"] }));
 * ```
 */
export function createBrowserModule(options: BrowserModuleOptions = {}): ProcedureModule {
  return packageOf(options).module;
}

/**
 * This function registers the procedures of @procedures/browser in a registry. The default is the
 * global registry. The options are the options of `createBrowserModule()`.
 */
export function registerBrowserProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY, options: BrowserModuleOptions = {}): void {
  registerModules(registry, [createBrowserModule(options)]);
}
