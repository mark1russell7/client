/**
 * The files of a git folder that can take git out of a root or start a program.
 *
 * The configuration is not the only file of a repository that git obeys. Git also follows each
 * symlink in the git folder, it reads the objects of each alternate object folder, and a continued
 * rebase runs the lines of its todo file. A repository can come from an archive or from another
 * process, so the examination of a repository reads these files too.
 */

import { readdir, readFile, realpath } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";

/** True when a file or a folder does not exist, or went away during the examination. */
export function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

/** This function gives the content of a file, or `undefined` when the file does not exist. Each other error throws. */
async function contentOf(path: string): Promise<Buffer | undefined> {
  return readFile(path).catch((error: unknown) => {
    if (isMissing(error)) return undefined;
    throw error;
  });
}

/**
 * This function gives each symlink (on Windows, also each junction) in a folder, at each depth. It
 * does not enter a link. An entry that goes away during the walk is no error, because git makes and
 * deletes temporary files. A folder that the process cannot list throws: git can still open a file
 * in it by its name.
 */
export async function* linksIn(folder: string): AsyncGenerator<string> {
  const open = [folder];
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    const entries = await readdir(next, { withFileTypes: true }).catch((error: unknown) => {
      if (isMissing(error)) return [];
      throw error;
    });
    for (const entry of entries) {
      const path = join(next, entry.name);
      if (entry.isSymbolicLink()) yield path;
      else if (entry.isDirectory()) open.push(path);
    }
  }
}

/** The result of `alternateFolders()`: each alternate object folder, or the entry that stopped the read. */
export interface AlternateFolders {
  /** The absolute path of each alternate object folder that exists. */
  readonly folders: readonly string[];
  /** The first entry that is refused, with the reason. */
  readonly refused?: string | undefined;
}

/**
 * This function follows the file `info/alternates` of an object folder, and the file of each
 * alternate. `isAllowed` tells if the real path of a path is permitted. These entries are refused:
 * - an entry that is not permitted, by its text or by its real path;
 * - an entry in quotes: git reads it as a C string, and git never writes this form;
 * - a file that is not UTF-8, because its path has no exact text.
 */
export async function alternateFolders(objects: string, isAllowed: (path: string) => Promise<boolean>): Promise<AlternateFolders> {
  const folders = new Set<string>();
  const open = [await realpath(objects)];
  for (let base = open.pop(); base !== undefined; base = open.pop()) {
    const content = await contentOf(join(base, "info", "alternates"));
    if (content === undefined) continue;
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(content);
    } catch {
      return { folders: [...folders], refused: `${join(base, "info", "alternates")} (not UTF-8)` };
    }
    // Git does not trim a line: a space or a carriage return is a part of the path
    for (const entry of text.split("\n")) {
      if (entry === "" || entry.startsWith("#")) continue;
      if (entry.startsWith('"')) return { folders: [...folders], refused: entry };
      // An older git removes each `..` from the text, and then it opens the path. Git 2.47 opens the real path of the
      // text: a `..` after a link goes up from the target of the link. The examination reads the two folders.
      for (const path of [resolve(base, entry), isAbsolute(entry) ? entry : `${base}/${entry}`]) {
        if (!(await isAllowed(path))) return { folders: [...folders], refused: entry };
        const real = await realpath(path).catch((error: unknown) => {
          if (isMissing(error)) return undefined;
          throw error;
        });
        // Git ignores an alternate that does not exist
        if (real === undefined || folders.has(real)) continue;
        if (!(await isAllowed(real))) return { folders: [...folders], refused: entry };
        folders.add(real);
        open.push(real);
      }
    }
  }
  return { folders: [...folders] };
}

/** A line of a todo file that starts a program: `exec <command>` or `x <command>`, as git reads it. */
const EXEC_LINE = /^[ \t]*(?:exec|x)(?:[ \t\r\0]|$)/m;

/** The merge strategies of git. For another name, git starts the program `git-merge-<name>` or an alias. */
const MERGE_STRATEGIES: ReadonlySet<string> = new Set(["ort", "recursive", "resolve", "octopus", "ours", "subtree"]);

/**
 * This function tells why the open rebase of a git folder can start a program, or it gives
 * `undefined`. `git rebase --continue` runs each `exec` line of the todo file, and it starts the
 * program of a merge strategy that is not a strategy of git.
 */
export async function programOfOpenRebase(gitDir: string): Promise<string | undefined> {
  const folder = join(gitDir, "rebase-merge");
  const todo = (await contentOf(join(folder, "git-rebase-todo")))?.toString("latin1") ?? "";
  const line = EXEC_LINE.exec(todo);
  if (line !== null) return `the todo file of the open rebase has an exec line: ${todo.slice(line.index).split("\n", 1)[0]!.trim()}`;
  const strategy = (await contentOf(join(folder, "strategy")))?.toString("latin1").trim();
  if (strategy !== undefined && strategy !== "" && !MERGE_STRATEGIES.has(strategy)) return `the open rebase has the merge strategy ${JSON.stringify(strategy)}`;
  return undefined;
}

/** The words after `rebase` that end an open rebase. Git then reads no line of the todo file. */
const ENDS_REBASE: ReadonlySet<string> = new Set(["--abort", "--quit"]);

/** True for a git command that can run the todo file of an open rebase: each rebase, but not the exact command that ends one. */
export function continuesRebase(args: readonly string[]): boolean {
  const [command, word, ...rest] = args;
  return command === "rebase" && !(word !== undefined && ENDS_REBASE.has(word) && rest.length === 0);
}
