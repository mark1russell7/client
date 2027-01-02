/**
 * The options that fix the form of the output of git. The configuration of a user can change the lines of `git diff`,
 * `git log` and `git grep`, or stop the command. Each command whose output the package reads as data takes its list from here.
 */

/**
 * The options before the name of the command: no quotes for a letter that is not ASCII, the files of a first commit in a log,
 * and no attributes file of the user. An attribute can make a text file a binary file, and then a patch has no lines.
 */
export const STABLE_CONFIG = ["-c", "core.quotePath=false", "-c", "log.showRoot=true", "-c", "core.attributesFile=/dev/null"] as const;

/** The variable that stops the attributes file of the system. No option does this. */
export const STABLE_ENV: Readonly<Record<string, string>> = Object.freeze({ GIT_ATTR_NOSYSTEM: "1" });

/**
 * The options of each diff, also of a log with a diff. No program of the repository starts, a file has no rename, the order
 * of the files is the order of the paths, and a path is from the top of the repository.
 */
export const STABLE_DIFF = [
  "--no-renames",
  "--no-color",
  "--no-ext-diff",
  "--no-textconv",
  "--no-relative",
  "--src-prefix=a/",
  "--dst-prefix=b/",
  "--diff-algorithm=myers",
  "--inter-hunk-context=0",
  "--submodule=short",
  "--ignore-submodules=none",
  "-O/dev/null",
] as const;

/** The options that find the files with a new name, after `STABLE_DIFF`. The configuration of the user has no effect on the limits. */
export const FIND_RENAMES = ["--find-renames=50%", "-l5000"] as const;

/** The options of each log, before the options of its diff. A log with one path does not follow a rename. */
export const STABLE_LOG = ["--no-show-signature", "--no-follow"] as const;

/** The diff of a merge: one for each parent. The option `-m` has the form that the configuration `log.diffMerges` gives. */
export const EACH_PARENT = "--diff-merges=separate";

/** The options of each grep: a line of the output is the line of the file, with no number and no column. No line comes from a submodule. */
export const STABLE_GREP = ["--no-color", "--no-line-number", "--no-column", "--no-recurse-submodules"] as const;
