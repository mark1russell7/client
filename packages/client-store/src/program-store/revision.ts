/**
 * The revision string of a stored program: a counter and a random part, for example
 * `"3-k2j9x0aq"`. The store makes it from the version of the record that it replaces, so it reads
 * no other record. The random part makes each revision new, also after a delete of the program.
 */

import { isCount, randomText } from "../internal.js";

/** The counter of a revision string: the digits before the dash, or 0. */
function revisionCounter(version: string | number | null | undefined): number {
  const counter = Number.parseInt(String(version ?? "0"), 10);
  return isCount(counter) ? counter : 0;
}

/** A new revision string after a version. The random part makes two writes of one base differ. */
export function nextRevision(version: string | number | null | undefined): string {
  return `${revisionCounter(version) + 1}-${randomText()}`;
}
