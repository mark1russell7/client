/**
 * Guards for values that the git procedures pass to git as positional arguments.
 *
 * execFileSync passes arguments without a shell (BUGS-2026-07 C4), but git itself still reads
 * a positional value that starts with "-" as an option. Some options run commands:
 * `git clone/fetch/pull --upload-pack=<command>` and `git push --receive-pack=<command>`.
 * `git diff --output=<file>` writes a file. Git does not allow a ref, branch or remote name
 * to start with "-", so rejecting such values does not block a legitimate call.
 */

export function gitArg(name: string, value: string): string {
  if (value.startsWith("-")) {
    throw new Error(`Invalid ${name} (must not start with "-"): ${value}`);
  }
  return value;
}

/**
 * This function gives the end of a command with revisions: the revisions, then `--`, then the paths. Without the `--`, git reads a
 * revision that does not exist as a path. For example, `git checkout docs` then discards the changes of the folder `docs`.
 */
export const revisionsAndPaths = (revisions: readonly string[], paths: readonly string[] = []): string[] => [...revisions, "--", ...paths];

/** A first `+` or `^`, and the characters and forms that a name of a ref does not have. Each of them makes a refspec or a pattern. */
const NO_REF_NAME = /^[+^]|[\0-\x20\x7f~^:?*[\\]|\.\.|@\{/;

/**
 * This function refuses a branch that is a refspec. In a push and in a fetch, `+main` is a forced update, `:main` deletes the
 * branch, and `main:keep` writes a different branch.
 */
export function branchArg(name: string, value: string): string {
  if (NO_REF_NAME.test(value)) throw new Error(`Invalid ${name} (it must be the name of one branch, not a refspec): ${value}`);
  return gitArg(name, value);
}

/**
 * Diffs and stash patches can exceed Node's default maxBuffer of 1 MiB (BUGS-2026-07 L6)
 */
export const GIT_MAX_BUFFER: number = 64 * 1024 * 1024;
