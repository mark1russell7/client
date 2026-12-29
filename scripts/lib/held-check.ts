// The check of the held packages of this repository: the list, the manifests, the order of the first
// publishes and npm. scripts/check-held-packages.ts and scripts/check-packages.ts start it.

import { orderProblems, readPublishOrder } from "./first-publish.ts";
import { HELD_FILE, heldProblems, isOnNpm, readHeldInput, registryProblems } from "./held-packages.ts";

/** The result of the check of this repository. */
export interface HeldCheck {
  readonly problems: readonly string[];
  /** What a person can repair later. It does not fail the check. */
  readonly warnings: readonly string[];
  readonly held: number;
}

/** This function checks the list of this repository. With `npm`, it also asks npm for each package. */
export async function checkHeldPackages({ npm }: { readonly npm: boolean }): Promise<HeldCheck> {
  const input = readHeldInput();
  const { missing, arrived } = npm ? await registryProblems(input.manifests, input.held, isOnNpm) : { missing: [], arrived: [] };
  return {
    problems: [...heldProblems(input), ...orderProblems(readPublishOrder(), input), ...missing.map((name) => `${name} is public, but npm does not have it: hold it in ${HELD_FILE}, or do its first publish`)],
    warnings: arrived.map((name) => `npm has ${name} now: take it off ${HELD_FILE} with node scripts/first-publish.ts --release <group>`),
    held: Object.keys(input.held).length,
  };
}
