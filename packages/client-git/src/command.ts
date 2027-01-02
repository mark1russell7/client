/**
 * The start of git as data: the arguments, the folder, the environment and the limits of one command. Each runner of this package
 * starts what `gitCommand` gives, so a repair of the environment or of the configuration is a repair of all the runners:
 * `gitTry` and `git` (`procedures/git/run.ts`), the examinations of a root and of a capability, `runGitSync` and the network commands.
 *
 * The rules of each command:
 * - The messages of git are in English (`LC_ALL=C`), because some readers look for words of git.
 * - git asks no question on a terminal (`GIT_TERMINAL_PROMPT=0`).
 * - The configuration of a person does not change the form of an output (`OUTPUT_CONFIG`).
 * - A command that names its folder reads the repository of that folder. A hook of git has `GIT_DIR` and `GIT_INDEX_FILE` in its
 *   environment, and those select a different repository (`LOCAL_GIT_VARIABLES`).
 */

/**
 * The `-c` options that keep the default form of each output: no color, no columns, no text of a signature, the untracked files
 * in a status, and the usual prefixes, paths, context and renames of a patch. A `-c` option is stronger than each configuration file.
 */
export const OUTPUT_CONFIG: readonly string[] = Object.freeze(
  [
    "color.ui=false",
    "color.branch=false",
    "color.diff=false",
    "color.status=false",
    "column.ui=never",
    "column.branch=never",
    "column.status=never",
    "column.tag=never",
    "log.showSignature=false",
    "status.showUntrackedFiles=normal",
    "status.renames=true",
    "diff.noprefix=false",
    "diff.mnemonicPrefix=false",
    "diff.srcPrefix=a/",
    "diff.dstPrefix=b/",
    "diff.relative=false",
    "diff.context=3",
    "diff.interHunkContext=0",
    "diff.suppressBlankEmpty=false",
    "diff.submodule=short",
    "diff.algorithm=default",
    "diff.renames=true",
  ].flatMap((option) => ["-c", option]),
);

/** The options of a diff whose text a reader or a caller uses: no program of the configuration writes the diff or the texts in it. */
export const PLAIN_DIFF: readonly string[] = Object.freeze(["--no-ext-diff", "--no-textconv"]);

/**
 * The variables that select a repository or a part of it, as `git rev-parse --local-env-vars` lists them. `GIT_CONFIG_COUNT` and
 * `GIT_CONFIG_PARAMETERS` are also in that list, and they are not here: they hold configuration of the host, for example the
 * authentication of a CI job.
 */
export const LOCAL_GIT_VARIABLES: readonly string[] = Object.freeze([
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_CONFIG",
  "GIT_DIR",
  "GIT_GRAFT_FILE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_NO_REPLACE_OBJECTS",
  "GIT_OBJECT_DIRECTORY",
  "GIT_PREFIX",
  "GIT_REPLACE_REF_BASE",
  "GIT_SHALLOW_FILE",
  "GIT_WORK_TREE",
]);

/** The default time limit of `git.fetch`, `git.pull` and `git.push`, in milliseconds: 10 minutes. A hook of a push can run a long check. */
export const GIT_TRANSFER_MS: number = 600_000;

/** The default time limit of `git.clone`, in milliseconds: 30 minutes. A clone gets the whole repository. */
export const GIT_CLONE_MS: number = 1_800_000;

/** The facts of one command. */
export interface GitCommandOptions {
  /** The folder in which the program starts. */
  readonly cwd?: string | undefined;
  /** The folder that git itself goes to (`git -C <root>`). */
  readonly root?: string | undefined;
  /** The variables of the caller. They are stronger than the rules of this file. A variable with `undefined` is removed. */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** True keeps `LOCAL_GIT_VARIABLES` of the process also when the command names its folder. */
  readonly keepGitEnv?: boolean | undefined;
  /** The time limit in milliseconds. The default is no limit. */
  readonly timeout?: number | undefined;
  /** The most bytes of the output. */
  readonly maxOutputBytes?: number | undefined;
}

/** One start of git as data. A variable with the value `undefined` is removed from the environment of the process. */
export interface GitCommand {
  args: string[];
  cwd: string | undefined;
  env: Record<string, string | undefined>;
  timeout: number | undefined;
  maxOutputBytes: number | undefined;
}

/** This function gives the environment of one command: the rules of this file, then the variables of the caller. */
export function gitEnvironment({ cwd, root, env, keepGitEnv }: GitCommandOptions): Record<string, string | undefined> {
  const named = (cwd !== undefined || root !== undefined) && keepGitEnv !== true;
  return { ...(named ? Object.fromEntries(LOCAL_GIT_VARIABLES.map((name) => [name, undefined])) : {}), LC_ALL: "C", GIT_TERMINAL_PROMPT: "0", ...env };
}

/**
 * This function gives one start of git as data. It starts nothing and reads nothing.
 *
 * @example
 * ```ts
 * const { args, cwd, env } = gitCommand(["status", "--porcelain"], { cwd: folder });
 * ```
 */
export function gitCommand(args: readonly string[], options: GitCommandOptions = {}): GitCommand {
  const { cwd, root, timeout, maxOutputBytes } = options;
  return { args: [...(root === undefined ? [] : ["-C", root]), ...OUTPUT_CONFIG, ...args], cwd, env: gitEnvironment(options), timeout, maxOutputBytes };
}
