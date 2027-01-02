/** The environment of git in the tests: the same on each machine, and with no repository of a caller. */

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** The global configuration of the tests. It has no identity, no hook, no signing and no automatic maintenance. */
const GIT_CONFIG = fileURLToPath(new URL("gitconfig", import.meta.url));

/** This function gives the variables that name a repository or its configuration, as git itself lists them. */
function namesOfRepository(): string[] {
  try {
    return execFileSync("git", ["rev-parse", "--local-env-vars"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter((name) => name !== "");
  } catch {
    // Without git, no test writes to a repository. The tests that need git tell it themselves.
    return [];
  }
}

/**
 * This function changes `env` for the tests.
 *
 * - It removes each variable that names a repository. Git gives `GIT_DIR` and `GIT_INDEX_FILE` to a hook. With them, a
 *   test that starts in a hook writes to the real repository, because they are stronger than the working folder.
 * - It replaces the global configuration, and leaves out the system configuration. A signature for each commit, a hooks
 *   folder or the line ends of the machine thus change no test.
 */
export function isolateGit(env: NodeJS.ProcessEnv): void {
  for (const name of namesOfRepository()) delete env[name];
  env["GIT_CONFIG_GLOBAL"] = GIT_CONFIG;
  env["GIT_CONFIG_NOSYSTEM"] = "1";
}
