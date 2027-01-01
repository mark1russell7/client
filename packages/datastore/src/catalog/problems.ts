/** The answer of a pure procedure for a catalog that does not follow its rules. */

import { readCatalog } from "./algebra.js";
import type { Catalog } from "./records.js";

/** A refused call: the reasons for a person. */
export interface Problems {
  readonly ok: false;
  readonly problems: readonly { readonly problem: string; readonly path?: string | undefined }[];
}

/** This function gives the problems of a catalog that does not follow its rules, or nothing. */
export function catalogProblems(one: Catalog): Problems | undefined {
  const read = readCatalog(one.workspace, one);
  return read.tag === "ok" ? undefined : { ok: false, problems: read.error.map(({ message }) => ({ problem: message })) };
}
