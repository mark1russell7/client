/**
 * The input and the output of the procedures of this package.
 */

import * as z from "zod";
import { MAX_SCREENSHOT_SIDE, type ScreenshotFormat } from "./screenshot-format.js";
import { PROFILE_BROWSERS, type ProfileBrowser } from "./profiles.js";
import type { Bookmark, BookmarkFileKind, BookmarkFolder, ChromeBookmarks } from "./bookmarks.js";

// =============================================================================
// browser.screenshot: a picture of a page
// =============================================================================

/** The input of `browser.screenshot`. Give one of `url`, `html` and `file`. */
export interface BrowserScreenshotInput {
  url?: string | undefined;
  html?: string | undefined;
  file?: string | undefined;
  output?: string | undefined;
  format?: ScreenshotFormat | undefined;
  width?: number | undefined;
  height?: number | undefined;
  budget?: number | undefined;
  timeout?: number | undefined;
}

const side = z.number().int().positive().max(MAX_SCREENSHOT_SIDE);

export const BrowserScreenshotInputSchema: z.ZodType<BrowserScreenshotInput> = z
  .object({
    url: z.string().regex(/^https?:\/\//i, "Give an http or https address").optional().describe("The address of the page: http or https"),
    html: z.string().optional().describe("The HTML text of the page"),
    file: z.string().min(1).optional().describe("The path of an HTML file"),
    output: z.string().min(1).optional().describe("The path of the picture (default: a file in a new temporary folder). An existing file is replaced"),
    format: z.enum(["png", "jpeg", "webp"]).optional().describe("The format (default: from the extension of the output, else png)"),
    width: side.optional().describe("The width of the page, in CSS pixels (default: 1280)"),
    height: side.optional().describe("The height of the page, in CSS pixels (default: 800)"),
    budget: z.number().int().positive().optional().describe("The virtual time for the scripts and the timers of the page before the picture, in milliseconds"),
    timeout: z.number().int().positive().optional().describe("The time limit, in milliseconds (default: 60000)"),
  })
  .refine((input) => [input.url, input.html, input.file].filter((value) => value !== undefined).length === 1, { message: "Give one of url, html and file" });

/** The output of `browser.screenshot`. */
export interface BrowserScreenshotOutput {
  path: string;
  bytes: number;
  format: ScreenshotFormat;
  browser: string;
  refused: string[];
}

export const BrowserScreenshotOutputSchema: z.ZodType<BrowserScreenshotOutput> = z.object({
  path: z.string().describe("The absolute path of the picture"),
  bytes: z.number().describe("The size of the picture, in bytes"),
  format: z.enum(["png", "jpeg", "webp"]).describe("The format of the picture"),
  browser: z.string().describe("The browser program that made the picture"),
  refused: z.array(z.string()).describe("The hosts that the page asked for and the host policy refused, each one time, 100 at most"),
});

// =============================================================================
// browser.find: the browsers of this computer
// =============================================================================

/** The input of `browser.find`: no field. */
export type BrowserFindInput = Record<string, never>;

export const BrowserFindInputSchema: z.ZodType<BrowserFindInput> = z.object({}).strict() as unknown as z.ZodType<BrowserFindInput>;

/** The output of `browser.find`. */
export interface BrowserFindOutput {
  browser?: string | undefined;
  browsers: string[];
}

export const BrowserFindOutputSchema: z.ZodType<BrowserFindOutput> = z.object({
  browser: z.string().optional().describe("The browser program that a render starts. Without it, the computer has no browser"),
  browsers: z.array(z.string()).describe("Each browser program that the search found, in the order of the search"),
});

// =============================================================================
// browser.bookmarks: the bookmarks files of the profiles
// =============================================================================

/** The input of `browser.bookmarks.list`. */
export interface BrowserBookmarksListInput {
  browsers?: ProfileBrowser[] | undefined;
}

export const BrowserBookmarksListInputSchema: z.ZodType<BrowserBookmarksListInput> = z.object({
  browsers: z.array(z.enum(PROFILE_BROWSERS as readonly [ProfileBrowser, ...ProfileBrowser[]])).min(1).optional().describe("The browsers of the search (default: chrome, edge and chromium)"),
});

/** A bookmarks file of `browser.bookmarks.list`, with no path. */
export interface BrowserBookmarksFile {
  id: string;
  name: string;
  kind: BookmarkFileKind;
  browser: string;
  profile: string;
  bytes: number;
}

/** The output of `browser.bookmarks.list`. */
export interface BrowserBookmarksListOutput {
  files: BrowserBookmarksFile[];
}

export const BrowserBookmarksListOutputSchema: z.ZodType<BrowserBookmarksListOutput> = z.object({
  files: z.array(
    z.object({
      id: z.string().describe("The id of the file, for browser.bookmarks.read"),
      name: z.string().describe("The name of the profile, as the browser shows it"),
      kind: z.enum(["profile", "account"]).describe("The file of the profile, or the file of a Google account with no sync"),
      browser: z.string().describe("The browser of the profile: chrome, edge or chromium"),
      profile: z.string().describe("The folder of the profile"),
      bytes: z.number().describe("The size of the file, in bytes"),
    }),
  ),
});

/** The input of `browser.bookmarks.read`. */
export interface BrowserBookmarksReadInput {
  id: string;
}

export const BrowserBookmarksReadInputSchema: z.ZodType<BrowserBookmarksReadInput> = z.object({
  id: z.string().min(1).describe("The id of the file, from browser.bookmarks.list"),
});

/** The output of `browser.bookmarks.read`: the folders and the sites of one file. */
export type BrowserBookmarksReadOutput = ChromeBookmarks;

const names = z.array(z.string());

const site: z.ZodType<Bookmark> = z.object({
  url: z.string().describe("The address of the site"),
  title: z.string().exactOptional().describe("The title of the bookmark"),
  added: z.string().exactOptional().describe("The ISO 8601 time when the user added the bookmark"),
  path: names.describe("The names of the folders from the root to the folder of the bookmark"),
});

const folder: z.ZodType<BookmarkFolder> = z.lazy(() =>
  z.object({
    key: z.string().describe("The key of the folder. Each read of the file gives the same key"),
    name: z.string(),
    path: names.describe("The names of the folders from the root to this folder"),
    folders: z.array(folder),
    sites: z.array(site).describe("The sites directly in this folder"),
    total: z.number().describe("The count of the sites in this folder and in each folder in it"),
  }),
);

export const BrowserBookmarksReadOutputSchema: z.ZodType<BrowserBookmarksReadOutput> = z.object({
  roots: z.array(folder).describe("The root folders, for example the bookmarks bar"),
  skipped: z.number().describe("The count of the bookmarks that are not web sites"),
  problems: z.array(z.object({ path: names, message: z.string() })).describe("The parts of the file that the parser cannot read"),
});
