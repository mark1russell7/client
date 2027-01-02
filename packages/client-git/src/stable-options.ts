/**
 * The options that fix the form of the output of git. The configuration of a user can change the lines of `git diff`,
 * `git log` and `git grep`, or stop the command. Each command whose output the package reads as data takes its list from here.
 */

/** The options before the name of the command: no quotes for a letter that is not ASCII, and the files of a first commit in a log. */
export const STABLE_CONFIG = ["-c", "core.quotePath=false", "-c", "log.showRoot=true"] as const;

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

/** The options of each log, before the options of its diff. A log with one path does not follow a rename. */
export const STABLE_LOG = ["--no-show-signature", "--no-follow"] as const;

/** The diff of a merge: one for each parent. The option `-m` has the form that the configuration `log.diffMerges` gives. */
export const EACH_PARENT = "--diff-merges=separate";

/** The options of each grep: a line of the output is the line of the file, with no number and no column. */
export const STABLE_GREP = ["--no-color", "--no-line-number", "--no-column"] as const;
