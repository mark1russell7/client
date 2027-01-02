/**
 * `@procedures/git/ask`: a question to git, for example `git remote get-url origin`. "No" is an answer, and it is no fault.
 *
 * A program asks git about a folder that can be no checkout. The folder can also be gone, or it can have no such remote. Then git ends with
 * the exit code 1, 2 or 128. A caller that reads each bad exit code as a fault gives an error record for each such answer.
 *
 * - `askGit` gives one of three ends: `yes` with the output, `no`, or `fault` with its cause. It does not throw for the end of git.
 * - The span of git has an error only for a fault. A fault also gives one WARN record, with the subcommand and the end.
 * - A repository that is there and that git cannot read is a fault, and not "no": for example a damaged `HEAD`.
 * - `isGitAnswer` is the rule. `git.hasLocalCommits` and the other predicates use it for their spans.
 *
 * The rules of a root and of a capability apply, as for each git procedure. This entry point registers no procedures.
 */

import { existsSync, lstatSync, realpathSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import { logs, SeverityNumber } from "@opentelemetry/api";
import { gitAnswerCode, gitTry, type GitTryResult } from "./procedures/git/run.js";
import { currentGitRoot, pathInGitRoot } from "./procedures/git/root.js";
import { gitSubcommand } from "./shared-tree.js";

/** The scope name of the records of `askGit`. */
export const ASK_SCOPE = "@procedures/git";

/** The words of git for "no": the folder is not there or is no checkout, or it has no such ref, remote, upstream or object. */
export const GIT_ANSWERS: RegExp =
  /not a git repository|cannot change to|no such remote|no upstream configured|no such branch|does not point to a branch|ambiguous argument|unknown revision|bad (?:default )?revision|not a valid object name|needed a single revision|is not a symbolic ref|path '.*' (?:does not exist|exists on disk, but not) in|could not get object info|no names found, cannot describe|no (?:annotated )?tags can describe|no tag exactly matches|does not have any commits yet/i;

/** The words of git for a folder in no repository. There, `git diff` takes only two paths, and gives the usage text of `--no-index`. */
const NO_REPOSITORY: RegExp = /not a git repository|^usage: git diff --no-index/im;

/** The words of git for damaged or closed files. With them, the words of a "no" are no answer. */
const GIT_DAMAGE: RegExp =
  /^(?:error|warning|fatal): (?:ignoring broken ref |object file .+ is empty$|unable to (?:read|open|unpack|parse) |(?:loose|packed) object .+ is corrupt|inflate: |bad (?:tree|object) |index file )/im;

/** The locale of a question. With another locale, git writes its words in another language, and `GIT_ANSWERS` does not read them. */
export const ASK_ENV: Readonly<Record<string, string>> = Object.freeze({ LC_ALL: "C" });

/**
 * This function tells if a failed git gave an answer. A quiet git gives "no" as the exit code 1 with no words.
 *
 * git also writes "not a git repository" for a repository that it cannot read, for example with a damaged `HEAD` or with no
 * read permission. With the `folder` of the question, a `.git` entry in it or above it makes those words a fault.
 */
export function isGitAnswer(result: { readonly exitCode: number; readonly stderr: string }, folder?: string): boolean {
  const { exitCode, stderr } = result;
  if (GIT_DAMAGE.test(stderr)) return false;
  const outside = NO_REPOSITORY.test(stderr);
  if (outside && folder !== undefined && hasGitEntry(folder)) return false;
  return outside || GIT_ANSWERS.test(stderr) || (exitCode === 1 && stderr.trim() === "");
}

/** This function tells if a folder, or a folder above it, has a `.git` entry. It stops where git stops: `GIT_CEILING_DIRECTORIES`. */
function hasGitEntry(folder: string): boolean {
  const real = (path: string): string => {
    try {
      return realpathSync(path);
    } catch {
      return resolve(path);
    }
  };
  const ceilings = (process.env["GIT_CEILING_DIRECTORIES"] ?? "").split(delimiter).filter((path) => isAbsolute(path)).map(real);
  const root = currentGitRoot()?.root.folder;
  if (root !== undefined) ceilings.push(dirname(real(root)));
  for (let at = real(folder); ; at = dirname(at)) {
    try {
      lstatSync(join(at, ".git"));
      return true;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      // Another error, for example no permission, tells nothing about the entry: that is no sure "no"
      if (code !== "ENOENT" && code !== "ENOTDIR") return true;
    }
    if (dirname(at) === at || ceilings.includes(dirname(at))) return false;
  }
}

/** This function gives the folder where git starts for some arguments: `cwd`, then each `-C <folder>` before the command. */
export async function questionFolder(args: readonly string[], cwd: string | undefined): Promise<string> {
  let folder = await pathInGitRoot(cwd ?? currentGitRoot()?.root.folder ?? ".");
  for (let i = 0; i + 1 < args.length && args[i]?.startsWith("-"); i++) {
    // `-c <name>=<value>` takes a value too. Each other option of git before the command stays one argument here.
    if (args[i] === "-C") folder = resolve(folder, args[i + 1] ?? "");
    if (args[i] === "-C" || args[i] === "-c") i++;
  }
  return folder;
}

/** A question that failed for a reason that is no answer. */
export interface GitFault {
  /** The program and its subcommand, for example `git remote`. It has no other argument, because an argument can hold a secret. */
  readonly command: string;
  /** The end of git: `timeout`, `aborted`, `no start`, `too long`, the signal or the exit code, for example `exit code 129`. */
  readonly end: string;
  /** The first line of the errors of git. It can hold a path or a name, so no record has it. The span of git has it with the known secrets removed. */
  readonly words: string;
}

/** The end of a question. */
export type GitAnswer = { readonly kind: "yes"; readonly text: string } | { readonly kind: "no" } | { readonly kind: "fault"; readonly fault: GitFault };

/** The options of a question. */
export interface AskGitOptions {
  /** The folder of the question. The default is the working folder. */
  readonly cwd?: string | undefined;
  /** The time limit in milliseconds. The default is no limit. */
  readonly timeout?: number | undefined;
  readonly signal?: AbortSignal | undefined;
}

/** This function gives the end of a git that failed, in a few words. */
function endOf(result: GitTryResult): string {
  if (result.timedOut) return "timeout";
  if (result.aborted) return "aborted";
  if (result.error !== undefined) return "no start";
  if (result.truncated) return "too long";
  return result.signal === undefined ? `exit code ${result.exitCode}` : `signal ${result.signal}`;
}

/**
 * This function asks git one question.
 *
 * @example
 * ```ts
 * const answer = await askGit(["remote", "get-url", "origin"], { cwd, timeout: 10_000 });
 * const url = answer.kind === "yes" ? answer.text.trim() : undefined;
 * ```
 */
export async function askGit(args: readonly string[], options: AskGitOptions = {}): Promise<GitAnswer> {
  const { cwd, timeout, signal } = options;
  // A folder that is gone has no checkout. The start of a program in it fails, and that error does not name the folder.
  if (cwd !== undefined && !existsSync(cwd)) return { kind: "no" };
  const folder = await questionFolder(args, cwd);
  const isAnswer = (end: { readonly exitCode: number; readonly stderr: string }): boolean => isGitAnswer(end, folder);
  const result = await gitTry([...args], { cwd, timeout, signal, env: { ...ASK_ENV }, isAnswer });
  if (result.success) return { kind: "yes", text: result.stdout };
  if (gitAnswerCode(result) !== undefined && isAnswer(result)) return { kind: "no" };
  const fault: GitFault = { command: `git ${gitSubcommand(args)}`.trim(), end: endOf(result), words: (result.error ?? result.stderr).trim().split(/\r?\n/)[0] ?? "" };
  logs.getLogger(ASK_SCOPE).emit({
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `${fault.command} gave no answer (${fault.end})`,
    attributes: { "process.executable.name": "git", "error.type": fault.end },
  });
  return { kind: "fault", fault };
}
