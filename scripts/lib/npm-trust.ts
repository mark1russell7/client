// The trusted publisher of a package on npm: the release workflow of this repository.

import { root, run } from "./workspace.ts";

/** The repository that npm trusts. */
export const REPO = "mark1russell7/client";

/** The workflow that npm trusts. */
export const WORKFLOW = "release.yml";

/**
 * This function tells if a package trusts the release workflow already. npm refuses a second
 * trust that the same workflow can match (HTTP 409). `npm trust list` needs no 2FA.
 */
export function trustsWorkflow(name: string): boolean {
  // Two tries: on 2026-10-13 one request failed once, and the script asked for a trust that existed
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const text = run("npm", ["trust", "list", name, "--json"], root, true);
      return text.includes(`"repository": "${REPO}"`) && text.includes(`"file": "${WORKFLOW}"`);
    } catch {
      // npm failed (also 404 for a package that npm does not have): try again
    }
  }
  return false;
}
