/**
 * `@procedures/git/ask`: a question to git, for example `git remote get-url origin`. "No" is an answer, and it is no fault.
 *
 * A program asks git about a folder that can be no checkout. The folder can also be gone, or it can have no such remote. Then git ends with
 * the exit code 1, 2 or 128. A caller that reads each bad exit code as a fault gives an error record for each such answer.
 *
 * - `askGit` gives one of three ends: `yes` with the output, `no`, or `fault` with its cause. It does not throw for the end of git.
 * - The span of git has an error only for a fault. A fault also gives one WARN record, with the subcommand and the end.
 * - `isGitAnswer` is the rule. `git.hasLocalCommits` and the other predicates use it for their spans.
 *
 * The rules of a root and of a capability apply, as for each git procedure. This entry point registers no procedures.
 */

import { existsSync } from "node:fs";
import { logs, SeverityNumber } from "@opentelemetry/api";
import { gitAnswerCode, gitTry, type GitTryResult } from "./procedures/git/run.js";
import { gitSubcommand } from "./shared-tree.js";

/** The scope name of the records of `askGit`. */
export const ASK_SCOPE = "@procedures/git";

/** The words of git for "no": the folder is not there or is no checkout, or it has no such ref, remote, upstream or object. */
export const GIT_ANSWERS: RegExp =
  /not a git repository|cannot change to|no such remote|no upstream configured|no such branch|does not point to a branch|ambiguous argument|unknown revision|not a valid object name|needed a single revision|is not a symbolic ref/i;

/** The locale of a question. With another locale, git writes its words in another language, and `GIT_ANSWERS` does not read them. */
export const ASK_ENV: Readonly<Record<string, string>> = Object.freeze({ LC_ALL: "C" });

/** This function tells if a failed git gave an answer. A quiet git gives "no" as the exit code 1 with no words. */
export function isGitAnswer(result: { readonly exitCode: number; readonly stderr: string }): boolean {
  return GIT_ANSWERS.test(result.stderr) || (result.exitCode === 1 && result.stderr.trim() === "");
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
  const result = await gitTry([...args], { cwd, timeout, signal, env: { ...ASK_ENV }, isAnswer: isGitAnswer });
  if (result.success) return { kind: "yes", text: result.stdout };
  if (gitAnswerCode(result) !== undefined && isGitAnswer(result)) return { kind: "no" };
  const fault: GitFault = { command: `git ${gitSubcommand(args)}`.trim(), end: endOf(result), words: (result.error ?? result.stderr).trim().split(/\r?\n/)[0] ?? "" };
  logs.getLogger(ASK_SCOPE).emit({
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `${fault.command} gave no answer (${fault.end})`,
    attributes: { "process.executable.name": "git", "error.type": fault.end },
  });
  return { kind: "fault", fault };
}
