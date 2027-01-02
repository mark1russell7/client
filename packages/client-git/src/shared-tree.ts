/**
 * `@procedures/git/shared-tree`: the guard of a shared checkout. Many processes keep uncommitted files in one checkout.
 * Thus a tool of that checkout uses no command that moves, hides or replaces those files.
 *
 * - `stash`, `rebase` (also with `--autostash`), `pull`, `clean`, `switch`, `restore` and `am` are refused at all times.
 *   `clean -n` is the one exception: it only lists files.
 *   An autostash takes the uncommitted files of each session, and a conflict leaves a stored stash in the shared list.
 * - `reset` is refused with `--hard`, `--merge` or `--keep`, and with no paths. A reset of only some paths sets their index entries.
 * - `checkout` is refused with no paths. A checkout of paths writes only those work files.
 * - `merge` is refused without `--ff-only`. `merge-tree` and `merge-base` are other commands: they change no file.
 *
 * The guard is a pure function of the arguments. A tool uses it before each git command. Thus a new step with a refused
 * command fails at once and in each test, not in a shared checkout. This entry point registers no procedures.
 */

/** The git commands that a tool of a shared checkout does not use at any time. */
export const REFUSED_COMMANDS: readonly string[] = Object.freeze(["stash", "rebase", "pull", "clean", "switch", "restore", "am"]);

/** Why the guard refuses each of these commands, and what to do in its place. */
const REASONS: Readonly<Record<string, string>> = {
  stash: "moves or hides the uncommitted files of other sessions, and all sessions share its list. Make a commit of your own files",
  rebase: "moves or hides the uncommitted files of other sessions. Use it in a worktree of your own",
  pull: "merges or rebases in the work tree of each session. Use git fetch and then git merge --ff-only",
  clean: "removes the files of other sessions that git does not track. Use git clean -n to list them",
  switch: "changes the work tree of each session. Use a worktree of your own",
  restore: "replaces the uncommitted text of files. For your own files, use git checkout -- and their paths",
  am: "writes the files of a patch and makes commits. Use it in a worktree of your own",
};

/** The options of a `merge` that is open. Each of them ends it or goes on with it, and it can be the merge of another session. */
const OPEN_MERGE: readonly string[] = ["--abort", "--continue", "--quit"];

/** True for a `clean` that only lists files: it has `-n`, and no option that this guard does not know. */
function onlyLists(rest: readonly string[]): boolean {
  const end = rest.indexOf("--");
  const options = (end < 0 ? rest : rest.slice(0, end)).filter((arg) => arg.startsWith("-"));
  return options.some((arg) => arg === "--dry-run" || /^-[a-zA-Z]*n/.test(arg)) && options.every((arg) => arg === "--dry-run" || /^-[dfnqxX]+$/.test(arg));
}

/** The options of a `reset` that change work files. */
const WORK_RESETS: readonly string[] = ["--hard", "--merge", "--keep"];

/** The options of git before the command that take a value in the next argument. */
const VALUE_OPTIONS: ReadonlySet<string> = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path", "--attr-source", "--config-env", "--super-prefix"]);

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

/** This function tells if the arguments after the command name paths: `--`, or a pathspec file. */
const hasPaths = (rest: readonly string[]): boolean => rest.some((arg) => arg === "--" || arg.startsWith("--pathspec-from-file"));

/**
 * This function gives the reason why a tool of a shared checkout refuses a git command, or null when the command is safe.
 * The arguments are the arguments after `git`.
 */
export function sharedTreeRefusal(args: readonly string[]): string | null {
  const at = commandAt(args);
  const command = at < 0 ? "" : (args[at] ?? "");
  const rest = at < 0 ? [] : args.slice(at + 1);
  if (command === "clean" && onlyLists(rest)) return null;
  if (REFUSED_COMMANDS.includes(command)) return `git ${command} ${REASONS[command]}`;
  if (command === "reset") {
    const work = rest.find((arg) => WORK_RESETS.includes(arg));
    if (work !== undefined) return `git reset ${work} changes the work files of other sessions`;
    if (!hasPaths(rest)) return "git reset with no paths after -- can reset the index entries of each session. Put -- before the paths: git reset -- a.txt";
  }
  if (command === "checkout" && !hasPaths(rest)) return "git checkout with no paths after -- can change the work tree of each session. Put -- before the paths: git checkout -- a.txt";
  const open = command === "merge" ? rest.find((arg) => OPEN_MERGE.includes(arg)) : undefined;
  if (open !== undefined) return `git merge ${open} ends or goes on with a merge that another session can have open. Use it in a worktree of your own`;
  if (command === "merge" && !rest.includes("--ff-only")) return "git merge without --ff-only can stop with conflict marks in the shared checkout";
  return null;
}
