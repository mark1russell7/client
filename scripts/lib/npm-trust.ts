// The trusted publisher of a package on npm: the release workflow of this repository.

import { failureText, wantsSecondFactor, wasInterrupted, type CommandEnd } from "./npm-call.ts";
import { root, run } from "./workspace.ts";

/** The repository that npm trusts. */
export const REPO = "mark1russell7/client";

/** The workflow that npm trusts. */
export const WORKFLOW = "release.yml";

/** The answer of npm about the trust of a package. A refused or failed read is `no-read`: the trust is not known. */
export type TrustRead = { readonly state: "trusts" } | { readonly state: "no-trust" } | { readonly state: "no-read"; readonly why: string };

/**
 * This function reads if a package trusts the release workflow already. npm refuses a second
 * trust that the same workflow can match (HTTP 409).
 *
 * `npm trust list` can need the second factor. The script reads its output, so npm has no terminal
 * to ask in, and it gives EOTP. That is no answer about the trust.
 */
export function readTrust(name: string, list: (name: string) => string = (pkg) => run("npm", ["trust", "list", pkg, "--json"], root, true)): TrustRead {
  let why = "";
  // Two tries: on 2026-10-13 one request failed once, and the script asked for a trust that existed
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const text = list(name);
      return { state: text.includes(`"repository": "${REPO}"`) && text.includes(`"file": "${WORKFLOW}"`) ? "trusts" : "no-trust" };
    } catch (error) {
      if (wasInterrupted(error as CommandEnd)) throw error;
      const text = failureText(error);
      if (wantsSecondFactor(text)) {
        return {
          state: "no-read",
          why: `npm wants the second factor for this read (EOTP). Start \`npm trust list ${name}\` in a terminal, and confirm in the browser with the option to skip the second factor for 5 minutes. Then start this command again.`,
        };
      }
      if (/\b(?:E401|ENEEDAUTH)\b/.test(text)) return { state: "no-read", why: "npm has no valid login. Start `npm login`, and then start this command again." };
      // npm does not have the package, so nothing trusts it
      if (/\bE404\b/.test(text)) return { state: "no-trust" };
      why = `npm gave no answer: ${text.trim().split("\n")[0]}. Start this command again.`;
    }
  }
  return { state: "no-read", why };
}
