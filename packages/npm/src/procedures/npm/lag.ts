/**
 * npm.lag procedure
 *
 * Tell how far the dependencies of one lockfile are behind. The caller gives the lockfile and the facts of npm as data.
 */

import { depLags, lockDeps, repoLag } from "../../lag.js";
import type { NpmLagInput, NpmLagOutput } from "../../types.js";

/**
 * Give the lag of the dependencies of one lockfile
 */
export function npmLag(input: NpmLagInput): NpmLagOutput {
  // A package can have the name of a key that each object has, for example "constructor"
  const facts = new Map(Object.entries(input.facts));
  return repoLag(input.repo, depLags(lockDeps(input.lock), (name) => facts.get(name)));
}
