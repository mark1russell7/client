/**
 * An app as a file, and the name of a copy of an app. The module has no I/O.
 *
 * The file is the manifest as JSON. It has no rows, no versions, no proposals and no secrets, so a person can give it to another workspace.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import type { AppManifest } from "../types.js";
import type { ManifestProblem } from "./history.js";

/** The most characters of the text of an app file. */
export const MAX_APP_TEXT = 2_000_000;

/** The most characters of the name of an app, as in `APP_NAME_PATTERN`. */
const MAX_NAME = 64;

/** An app as a file. */
export interface AppFile {
  /** The name of the file: the name of the app and the ending `.app.json`. */
  readonly file: string;
  /** The media type of the file. */
  readonly type: "application/json";
  /** The text of the file: the manifest as JSON. */
  readonly text: string;
}

/** This function gives the file of a manifest. */
export const appFileOf = (manifest: AppManifest): AppFile => ({ file: `${manifest.identity.name}.app.json`, type: "application/json", text: `${JSON.stringify(manifest, null, 2)}\n` });

/** This function gives the data of the text of an app file. A text that is not JSON gives one problem, and its words have no part of the text. */
export function readAppText(text: string): Result<unknown, ManifestProblem> {
  try {
    return ok(JSON.parse(text) as unknown);
  } catch {
    return err({ pointer: "/text", message: "The text is not JSON." });
  }
}

/** This function gives a name for a copy that `taken` does not have: the name and `-copy`, then with the numbers from 2. A long name loses its end. */
export function copyNameOf(name: string, taken: Pick<ReadonlySet<string>, "has">): string {
  for (let n = 1; ; n++) {
    const end = n === 1 ? "-copy" : `-copy-${n}`;
    const next = `${name.slice(0, MAX_NAME - end.length)}${end}`;
    if (!taken.has(next)) return next;
  }
}
