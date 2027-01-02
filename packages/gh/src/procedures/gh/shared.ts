/**
 * The way every gh procedure runs the GitHub CLI: an argument list through `shell.run`, no
 * shell. The runner is `defineCliTool()` of `@procedures/shell/cli`. A value that gh reads as an
 * argument must not start with "-", so it cannot become an option. The output is the JSON of
 * `--json` where gh has it.
 */

import { devNull } from "node:os";
import type { ProcedureContext } from "@procedures/client";
import { commandFailure, defineCliTool, outcomeOf, stopWords, type CliRunOptions, type CommandOutcome } from "@procedures/shell/cli";
import type { GhCommonInput, GhCutListOutput } from "../../types.js";
import { RETRY_DEFAULTS, retryRead } from "../../retry.js";
import { ghTimeZoneEnv } from "../../time-zone.js";

/** A failed gh command: its exit code and its error text. */
export class GhError extends Error {
  readonly exitCode: number;
  readonly stderr: string;
  /** How gh ended (`CommandOutcome`), for example `timedOut`. A gh that ended by itself has no field in it. */
  readonly end: CommandOutcome;

  override readonly name = "GhError";
  constructor(
    message: string,
    exitCode: number,
    stderr: string,
    end: CommandOutcome = {},
  ) {
    super(message);
    this.exitCode = exitCode;
    this.stderr = stderr;
    this.end = end;
  }
}

/** The exit code of `gh pr checks` while a check is pending. */
export const CHECKS_PENDING = 8;

/** The runner of gh. A failed command is a GhError. */
const gh = defineCliTool({ name: "gh", answerExitCode: (code, args) => code === CHECKS_PENDING && args[0] === "pr" && args[1] === "checks", error: (message, exitCode, stderr, end) => new GhError(message, exitCode, stderr, end) });

/** A value that gh reads as an argument (a branch, a tag, a title): it must not start with "-". */
export function ghArg(name: string, value: string): string {
  return gh.arg(name, value);
}

/** The option `--repo owner/name`, when the input gives a repository. */
export function repoArgs(input: GhCommonInput): string[] {
  return input.repo === undefined ? [] : ["--repo", ghArg("repo", input.repo)];
}

/**
 * The options of a gh command. Under a root of the files (`ctx.fsRoot`), `GIT_DIR` is the null
 * device. Then the git commands of gh find no repository, and the configuration of a repository
 * in the root starts no program. On Windows with no `TZ`, `TZ` is `UTC` (ghTimeZoneEnv), so gh starts no
 * `tzutil`. A variable of `env` stays.
 */
function runOptions(input: GhCommonInput, ctx: ProcedureContext, env?: Record<string, string>): CliRunOptions {
  const zone = ghTimeZoneEnv();
  const added = Object.keys(zone).length === 0 ? env : { ...zone, ...env };
  return { cwd: input.cwd, timeout: input.timeoutMs, env: ctx.fsRoot === undefined ? added : { ...added, GIT_DIR: devNull } };
}

/**
 * This function runs `gh <args>` and gives its output. It throws a GhError for a failed command.
 * The `env` variables go to gh in addition to the environment of the host.
 */
export async function runGh(args: string[], input: GhCommonInput, ctx: ProcedureContext, env?: Record<string, string>): Promise<string> {
  return gh.output(args, runOptions(input, ctx, env), ctx);
}

/** This function tells if the output of a gh that failed is an answer. */
export type IsGhAnswer = (stdout: string, exitCode: number) => boolean;

/**
 * This function is `runGh` for a command that can print its answer and then end with a code other than 0. It gives the output when `isAnswer`
 * accepts it. A command that something stopped and a cut output give no answer, so they throw a GhError.
 */
export async function runGhAnswer(args: string[], input: GhCommonInput, ctx: ProcedureContext, isAnswer: IsGhAnswer, env?: Record<string, string>): Promise<string> {
  const result = await gh.call(args, runOptions(input, ctx, env), ctx);
  if (stopWords(result) === undefined && result.truncated?.stdout !== true && (result.success || (result.exitCode !== 0 && isAnswer(result.stdout, result.exitCode)))) return result.stdout;
  const { message, exitCode } = commandFailure(`gh ${args[0] ?? ""} ${args[1] ?? ""} failed`, result, result.stderr.trim() || result.stdout.trim());
  throw new GhError(message, exitCode, result.stderr, outcomeOf(result));
}

/**
 * This function is `runGh` with at most `tries` tries: a read starts again after a time limit, a 5xx status or no link
 * (`retryRead`). A write gets one try. With `isAnswer`, it reads as `runGhAnswer`.
 */
export async function runGhTries(args: string[], tries: number, input: GhCommonInput, ctx: ProcedureContext, env?: Record<string, string>, isAnswer?: IsGhAnswer): Promise<string> {
  const read = (): Promise<string> => (isAnswer === undefined ? runGh(args, input, ctx, env) : runGhAnswer(args, input, ctx, isAnswer, env));
  return retryRead(args, read, { policy: { ...RETRY_DEFAULTS, tries }, signal: ctx.signal });
}

/** This function runs gh with `--json` and gives the parsed value. */
export async function ghJson<T>(args: string[], input: GhCommonInput, ctx: ProcedureContext): Promise<T> {
  return gh.json<T>(args, runOptions(input, ctx), ctx);
}

/** The limit of a list and its search. */
interface GhListInput extends GhCommonInput {
  limit?: number | undefined;
  search?: string | undefined;
}

/**
 * This function runs a list command of gh with its `--json` fields. gh tells nothing about a list that its limit cuts, so the function asks for
 * one item more than the limit. `cut` is true when that item comes, and the item is not in the list.
 */
export async function ghList<T extends Record<string, unknown>>(args: string[], input: GhListInput, ctx: ProcedureContext, defaultLimit = 30): Promise<GhCutListOutput<T>> {
  const limit = input.limit ?? defaultLimit;
  const words = [...args, "--limit", String(limit + 1), ...(input.search === undefined ? [] : ["--search", input.search])];
  const items = await ghJson<T[]>(words, input, ctx);
  return { items: items.slice(0, limit), cut: items.length > limit };
}

/**
 * This function gives the `key=value` argument of a field (`-f`, `-F`). The key cannot be empty,
 * contain "=" or start with "-".
 */
export function fieldArg(name: string, key: string, value: string): string {
  if (key.length === 0 || key.includes("=") || key.startsWith("-")) throw new Error(`Invalid ${name} name (empty, with "=", or starts with "-"): ${key}`);
  return `${key}=${value}`;
}

/**
 * This function gives the words of the fields of `gh api`. A string goes as `-f`, so gh sends it as text. Another value goes as `-F`, and gh
 * converts its type. gh converts whole numbers only: it sends a fraction as text.
 */
export function fieldArgs(fields: Readonly<Record<string, string | number | boolean | null>>): string[] {
  // -F reads a value that starts with "@" from a file. A number, a boolean and null cannot start with "@".
  return Object.entries(fields).flatMap(([key, value]) => [typeof value === "string" ? "-f" : "-F", fieldArg("field", key, String(value))]);
}

/** The last line of an output that is a URL: gh prints the URL of what it made. */
export function urlOf(output: string): string {
  const lines = output.trim().split(/\r?\n/);
  return lines.reverse().find((line) => line.startsWith("https://")) ?? lines[0] ?? "";
}
