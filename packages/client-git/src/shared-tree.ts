/**
 * `@procedures/git/shared-tree`: the guard of a shared checkout. Many processes keep uncommitted files in one checkout.
 * Thus a tool of that checkout uses no command that moves, hides or replaces those files.
 *
 * - `PERMITTED_COMMANDS` names the commands that the guard knows as safe. Each other command is refused: a new command of
 *   git, an alias, and a command that changes work files, for example `checkout-index` or `cherry-pick`.
 * - `stash`, `rebase` (also with `--autostash`), `pull`, `clean`, `switch`, `restore` and `am` are refused at all times.
 *   An autostash takes the uncommitted files of each session, and a conflict leaves a stored stash in the shared list.
 * - `reset` is refused with `--hard`, `--merge` or `--keep`, and with no paths. A reset of only some paths sets their index entries.
 * - `checkout` is refused with no paths, and with a path that is a pattern or a folder with an end slash. A checkout of a file replaces the
 *   uncommitted text of that file. Give `ownPaths`: then the guard refuses each path that is not in the list.
 * - `merge` is refused without `--ff-only`, and with an option that makes a stash or a merge commit. The configuration
 *   `merge.autoStash` can also make a stash, so give `--no-autostash`. With `strict`, the guard refuses a merge without it.
 * - Some permitted commands have an option that is refused: `commit --all`, `rm` without `--cached`, `read-tree -u`,
 *   `update-index --skip-worktree`, and `--output` of a diff. Git also takes a short form of an option, for example `--har`.
 *   The guard reads that form as the full option.
 *
 * The guard is a pure function of the arguments. A tool uses it before each git command. Thus a new step with a refused
 * command fails at once and in each test, not in a shared checkout. The guard cannot read a pathspec file. An empty
 * file names no path, and git then takes each path, so start no git with an empty list. This entry point registers no
 * procedures.
 */

/** The git commands that a tool of a shared checkout does not use at any time. */
export const REFUSED_COMMANDS: readonly string[] = Object.freeze(["stash", "rebase", "pull", "clean", "switch", "restore", "am"]);

/** The options of a `reset` that change work files. */
const WORK_RESETS: readonly string[] = ["--hard", "--merge", "--keep"];

/** The options of git before the command that take a value in the next argument. */
const VALUE_OPTIONS: ReadonlySet<string> = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path", "--attr-source", "--config-env", "--super-prefix"]);

/** The options of `merge` and of `commit` that take a value in the next argument. The value can look like an option. */
const MERGE_VALUES: ReadonlySet<string> = new Set(["-m", "-F", "-s", "-X", "--file", "--strategy", "--strategy-option", "--into-name", "--cleanup"]);
const COMMIT_VALUES: ReadonlySet<string> = new Set(["-m", "-F", "-C", "-c", "-t", "--message", "--file", "--author", "--date", "--template", "--trailer", "--fixup", "--squash"]);

/** The options of the guard. */
export interface SharedTreeOptions {
  /**
   * The paths that the caller owns, in the form of the arguments. A `checkout` of a path that is not in the list is refused.
   * The guard does not read the file of `--pathspec-from-file`: the caller makes sure that it has only these paths.
   */
  readonly ownPaths?: readonly string[] | undefined;
  /**
   * True refuses two more forms: a `checkout` of paths without `ownPaths`, and a `merge` without `--no-autostash`. A later
   * minor version makes this the default.
   */
  readonly strict?: boolean | undefined;
}

/** The arguments of one git command, for the rule of that command. */
interface Call {
  /** The arguments before the command: the options of git. */
  readonly lead: readonly string[];
  /** The arguments after the command. */
  readonly rest: readonly string[];
  readonly options: SharedTreeOptions;
}

/** The rule of a permitted command: the reason of a refusal, or null. */
type Rule = (call: Call) => string | null;

/** This function gives the place of the git command in the arguments: the first argument that is not an option of git, or -1. */
function commandAt(args: readonly string[]): number {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (VALUE_OPTIONS.has(arg)) {
      i++;
      continue;
    }
    if (!arg.startsWith("-")) return i;
  }
  return -1;
}

/** This function gives the git command of some arguments: the first argument that is not an option of git. It gives "" when there is none. */
export function gitSubcommand(args: readonly string[]): string {
  const at = commandAt(args);
  return at < 0 ? "" : (args[at] ?? "");
}

/**
 * This function tells if an argument is a long option, also in a short form that git completes. A form that fits two
 * options is an error of git, so a refusal of it stops no good command.
 */
function isOption(arg: string, option: string): boolean {
  const name = arg.split("=", 1)[0] ?? "";
  return name.length > 2 && name.startsWith("--") && option.startsWith(name);
}

/** This function tells if an argument is a group of short options with one letter in it, for example `-qa` for `a`. A letter of `values` takes the rest as its value. */
function hasLetter(arg: string, letter: string, values = ""): boolean {
  if (!/^-[^-]/.test(arg)) return false;
  for (const at of arg.slice(1)) {
    if (at === letter) return true;
    if (values.includes(at)) return false;
  }
  return false;
}

/** This function gives the arguments before `--`, which can be options. */
function optionsOf(rest: readonly string[]): readonly string[] {
  const at = rest.indexOf("--");
  return at < 0 ? rest : rest.slice(0, at);
}

/** This function gives the options before `--` with no value of an option of `values`. */
function flagsOf(rest: readonly string[], values: ReadonlySet<string>): readonly string[] {
  const given = optionsOf(rest);
  const flags: string[] = [];
  for (let i = 0; i < given.length; i++) {
    const arg = given[i] ?? "";
    if (values.has(arg)) i++;
    else flags.push(arg);
  }
  return flags;
}

/** This function gives the paths after `--`, or none. */
function pathsOf(rest: readonly string[]): readonly string[] {
  const at = rest.indexOf("--");
  return at < 0 ? [] : rest.slice(at + 1);
}

/** This function tells if the arguments after the command name paths: a path after `--`, or a pathspec file. */
const hasPaths = (rest: readonly string[]): boolean => optionsOf(rest).some((arg) => arg.startsWith("--pathspec-from-file")) || pathsOf(rest).length > 0;

/** This function tells if a path can name more than one file: an empty path, a folder with an end slash, a pattern or a magic path of git. */
function isWide(path: string, literal: boolean): boolean {
  if (path === "" || path.endsWith("/") || /(?:^|\/)\.{1,2}$/.test(path)) return true;
  return !literal && (path.startsWith(":") || /[*?[]/.test(path));
}

const checkout: Rule = ({ lead, rest, options }) => {
  if (!hasPaths(rest)) return "git checkout with no paths changes the work tree of each session";
  const paths = pathsOf(rest);
  const wide = paths.find((path) => isWide(path, lead.includes("--literal-pathspecs")));
  if (wide !== undefined) return `git checkout of ${JSON.stringify(wide)} can replace the uncommitted files of other sessions. Name each file, and use --literal-pathspecs for a name with a pattern sign`;
  if (options.ownPaths === undefined) {
    return options.strict === true ? "git checkout of paths replaces their uncommitted text. Give ownPaths, the paths of the caller" : null;
  }
  const own = new Set(options.ownPaths);
  const other = paths.find((path) => !own.has(path));
  return other === undefined ? null : `git checkout of ${JSON.stringify(other)} replaces uncommitted text, and the path is not in ownPaths`;
};

const reset: Rule = ({ rest }) => {
  const work = WORK_RESETS.find((option) => optionsOf(rest).some((arg) => isOption(arg, option)));
  if (work !== undefined) return `git reset ${work} changes the work files of other sessions`;
  return hasPaths(rest) ? null : "git reset with no paths resets the index entries of each session";
};

/** The configuration `merge.autoStash` of a `-c` or a `--config-env` of git. The value of a variable is not known, so it counts as true. */
const setsStash = (lead: readonly string[]): boolean =>
  lead.some((arg, i) => (lead[i - 1] === "-c" && /^merge\.autostash(?:$|=(?!(?:false|no|off|0)?$))/i.test(arg)) || /^(?:--config-env=)?merge\.autostash=/i.test(lead[i - 1] === "-c" ? "" : arg));

const merge: Rule = ({ lead, rest, options }) => {
  const given = flagsOf(rest, MERGE_VALUES);
  // The last one of --ff-only, --no-ff and --ff counts
  const last = given.findLast((arg) => isOption(arg, "--ff-only") || isOption(arg, "--no-ff"));
  if (last !== "--ff-only") return "git merge without --ff-only can stop with conflict marks in the shared checkout";
  const why = "can take the uncommitted files of each session into a stash, and put them back with conflict marks";
  const stash = given.findLast((arg) => isOption(arg, "--autostash") || arg === "--no-autostash");
  if (stash === "--no-autostash") return null;
  if (stash !== undefined) return `git merge --autostash ${why}`;
  if (setsStash(lead)) return `git merge with merge.autoStash ${why}`;
  return options.strict === true ? `git merge without --no-autostash ${why}` : null;
};

const commit: Rule = ({ rest }) =>
  flagsOf(rest, COMMIT_VALUES).some((arg) => isOption(arg, "--all") || hasLetter(arg, "a", "mFCctuS")) ? "git commit --all takes the uncommitted files of other sessions into the commit" : null;

const apply: Rule = ({ rest }) =>
  optionsOf(rest).some((arg) => ["--cached", "--check", "--stat", "--numstat", "--summary"].includes(arg)) && !optionsOf(rest).some((arg) => arg !== "--" && (isOption(arg, "--apply") || isOption(arg, "--index")))
    ? null
    : "git apply without --cached or --check changes work files";

const submodule: Rule = ({ rest }) => (["status", "summary"].includes(rest[0] ?? "") ? null : `git submodule ${rest[0] ?? ""} can change the files of a submodule`);

/** This function makes the rule of a command that prints a diff, and that can write it into a file. */
const noOutput =
  (command: string): Rule =>
  ({ rest }) =>
    optionsOf(rest).some((arg) => arg.length > 3 && isOption(arg, "--output")) ? `git ${command} --output can replace a work file` : null;

const mergeFile: Rule = ({ rest }) =>
  rest.some((arg) => isOption(arg, "--stdout") || hasLetter(arg, "p", "L")) ? null : "git merge-file without -p writes the merge into its first file";

const updateIndex: Rule = ({ rest }) => {
  const hides = ["--skip-worktree", "--assume-unchanged"].find((option) => optionsOf(rest).some((arg) => isOption(arg, option)));
  return hides === undefined ? null : `git update-index ${hides} hides the uncommitted text of a file`;
};

const worktree: Rule = ({ rest }) => {
  const [action = ""] = rest;
  const forced = rest.some((arg) => isOption(arg, "--force") || hasLetter(arg, "f"));
  if (["list", "lock", "prune", "unlock"].includes(action) || (["add", "remove"].includes(action) && !forced)) return null;
  return `git worktree ${action}${forced ? " --force" : ""} can remove or move the files of a work tree`;
};

/** The commands that change no work file with any option. */
const ALWAYS_SAFE =
  "add annotate blame branch cat-file check-attr check-ignore check-mailmap check-ref-format cherry commit-graph commit-tree config count-objects " +
  "describe fetch for-each-ref fsck grep hash-object help interpret-trailers ls-files ls-remote ls-tree merge-base merge-tree mktag mktree name-rev " +
  "notes patch-id push reflog remote rev-list rev-parse shortlog show-branch show-ref status stripspace symbolic-ref tag update-ref var " +
  "verify-commit verify-pack verify-tag version whatchanged write-tree";

/** The rules of the permitted commands. */
const RULES: ReadonlyMap<string, Rule> = new Map<string, Rule>([
  ...ALWAYS_SAFE.split(" ").map((name): [string, Rule] => [name, () => null]),
  ...["diff", "diff-files", "diff-index", "diff-tree", "log", "range-diff", "show"].map((name): [string, Rule] => [name, noOutput(name)]),
  ["apply", apply],
  ["checkout", checkout],
  ["commit", commit],
  ["merge", merge],
  ["merge-file", mergeFile],
  ["read-tree", ({ rest }) => (rest.some((arg) => hasLetter(arg, "u")) ? "git read-tree -u changes the work files of other sessions" : null)],
  ["reset", reset],
  ["rm", ({ rest }) => (optionsOf(rest).includes("--cached") ? null : "git rm without --cached removes work files")],
  ["submodule", submodule],
  ["update-index", updateIndex],
  ["worktree", worktree],
]);

/** The git commands that a tool of a shared checkout can use, in the order of the alphabet. Some of them have refused options. */
export const PERMITTED_COMMANDS: readonly string[] = Object.freeze([...RULES.keys()].sort());

/**
 * This function gives the reason why a tool of a shared checkout refuses a git command, or null when the command is safe.
 * The arguments are the arguments after `git`.
 */
export function sharedTreeRefusal(args: readonly string[], options: SharedTreeOptions = {}): string | null {
  const at = commandAt(args);
  // No command: for example `git --version`
  if (at < 0) return null;
  const command = args[at] ?? "";
  if (REFUSED_COMMANDS.includes(command)) return `git ${command} moves or hides the uncommitted files of other sessions`;
  const rule = RULES.get(command);
  if (rule === undefined) return `git ${command} is not a command that the guard knows as safe. PERMITTED_COMMANDS has these commands: ${PERMITTED_COMMANDS.join(", ")}`;
  return rule({ lead: args.slice(0, at), rest: args.slice(at + 1), options });
}
