/**
 * browser.bookmarks.list and browser.bookmarks.read procedures
 *
 * These procedures find and read the bookmarks files of the profiles of Chrome, Edge and Chromium. A
 * caller names a file by its id, and cannot give a path.
 */

import { findBookmarkFiles, readBookmarkFile, type BrowserDataFolder, type FileAccess } from "../../profiles.js";
import type { BrowserBookmarksListInput, BrowserBookmarksListOutput, BrowserBookmarksReadInput, BrowserBookmarksReadOutput, BrowserBookmarksFile } from "../../types.js";

/** The error of an id that the search does not find. Its `code` is `NOT_FOUND`. */
export class BookmarksNotFoundError extends Error {
  override readonly name = "BookmarksNotFoundError";
  readonly code = "NOT_FOUND";
  constructor(id: string) {
    super(`No bookmarks file has the id "${id}". The procedure browser.bookmarks.list gives the ids.`);
  }
}

/** The places of the bookmarks files. */
export interface BookmarksSettings {
  /** This function gives the folders of the user data of the browsers. */
  readonly folders: () => readonly BrowserDataFolder[];
  readonly files: FileAccess;
}

/** This function gives the bookmarks files of the profiles, with no path. */
export async function browserBookmarksList(input: BrowserBookmarksListInput, settings: BookmarksSettings): Promise<BrowserBookmarksListOutput> {
  const wanted = input.browsers as readonly string[] | undefined;
  const folders = settings.folders().filter(({ browser }) => wanted === undefined || wanted.includes(browser));
  const found = await findBookmarkFiles(folders, settings.files);
  return { files: found.map(({ id, name, kind, browser, profile, size }): BrowserBookmarksFile => ({ id, name, kind, browser, profile, bytes: size })) };
}

/** This function reads the file of an id. The path comes only from the search, so an id cannot name another file. */
export async function browserBookmarksRead(input: BrowserBookmarksReadInput, settings: BookmarksSettings): Promise<BrowserBookmarksReadOutput> {
  const file = (await findBookmarkFiles(settings.folders(), settings.files)).find(({ id }) => id === input.id);
  if (file === undefined) throw new BookmarksNotFoundError(input.id);
  return readBookmarkFile(file, settings.files);
}
