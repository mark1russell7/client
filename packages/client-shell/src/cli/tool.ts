/**
 * `defineCliTool()`: the one runner of the CLI wrapper packages (dedupe review F2).
 *
 * Each command goes as an argument list to the `shell.run` procedure, through `ctx.client`. No
 * shell runs, so a value cannot start a second command. The nested call keeps the rules of the
 * host: the declared calls, the effects, the root of the files and the signal of the call.
 * `packages/documentation/SERVER-LAYERS.md` gives the reason for this run path.
 *
 * With `jobLeaseInterceptor` of `@procedures/client`, a procedure with a resource model gets a lease. The runner then
 * puts the words of the lease before the program, so the lease runs the command. The time limit includes its wait.
 *
 * Each command has telemetry (`telemetry.ts`): a span, a point of the duration histogram and, for a
 * failure, a log record. The nested `shell.run` call runs in the span of the command.
 */

import { context } from "@opentelemetry/api";
import { jobLeaseOf, leasedCommand, type ProcedureContext } from "@procedures/client";
import { cliArg, parseJsonDocument } from "./argv.js";
import { endWords, outcomeOf, stopWords, type CommandOutcome } from "../command/outcome.js";
import type { CliToolJsonOutput, CliToolOutput } from "./output.js";
import { startError, startErrorCode } from "../command/spawn.js";
import { CLI_TOOL_ATTRIBUTES, startCliToolCommand, type CliToolAttributeValue, type CliToolTelemetry } from "./telemetry.js";
import type { CliProgram } from "./program.js";
import type { ShellStreamItem } from "../types.js";

/**
 * The part of the procedure context that a CLI tool uses: the client of the nested call, and the metadata with the lease
 * of the job. A context with no metadata has no lease.
 */
export type CliToolContext = Pick<ProcedureContext, "client"> & Partial<Pick<ProcedureContext, "metadata">>;

/** The options of one command of a CLI tool. */
export interface CliRunOptions {
  /** The working folder of the program */
  cwd?: string | undefined;
  /** The time limit, in milliseconds. At the limit, `shell.run` ends the process tree. 0 is no limit. */
  timeout?: number | undefined;
  /** The environment variables that the program gets in addition to the environment of the host */
  env?: Record<string, string> | undefined;
  /** The text that the program reads from its standard input. Without it, the standard input is empty. */
  stdin?: string | undefined;
}

/** The input of a `shell.run` call that a CLI tool makes. */
export interface CliShellInput {
  command: string;
  args: string[];
  cwd?: string;
  timeout?: number;
  env?: Record<string, string>;
  stdin?: string;
  /** The operation of the command, for the span of the program. */
  operation?: string;
  /** The exit codes that are an answer of the command. The span of the program then has no error. */
  answerExitCodes?: number[];
}

/** The exit codes that the runner asks `answerExitCode` about before the start. A larger code of Windows is a failure in the span of the program. */
const ASKED_EXIT_CODES: readonly number[] = Array.from({ length: 255 }, (_, at) => at + 1);

/** A failed command of a CLI tool: its exit code, its standard error, and how it ended. */
export class CliToolError extends Error {
  /** The exit code. It is never 0 for a command that something stopped. */
  readonly exitCode: number;
  readonly stderr: string;
  /** How the command ended (`CommandOutcome`), for example `timedOut`. A program that ended by itself has no field in it. */
  readonly end: CommandOutcome;

  override readonly name: string = "CliToolError";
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

/**
 * This function makes the error of a failed command from its result. `what` starts the message, for example `ps failed`. The
 * message then tells how the command ended (`endWords`), with the text of the failure (default: the standard error).
 */
export function commandFailure(what: string, result: CliToolOutput, text: string = result.stderr.trim()): CliToolError {
  return new CliToolError(`${what} (${endWords(result)}): ${text}`.trim(), result.exitCode || 1, result.stderr, outcomeOf(result));
}

/** The definition of a CLI tool. */
export interface CliToolOptions {
  /** The name of the program in the error messages. Without `resolve`, it is also the program. */
  readonly name: string;
  /**
   * This function gives the program at each command: a command name, or a program with the first
   * arguments. A throw is the error of the command (the program was not found).
   */
  readonly resolve?: (() => CliProgram | string) | undefined;
  /**
   * This function makes the error of a failed command for `output()` and `json()` (default: `CliToolError`). `end` tells how
   * the command ended, for example `timedOut`.
   */
  readonly error?: ((message: string, exitCode: number, stderr: string, end: CommandOutcome) => Error) | undefined;
  /**
   * This function gives the operation of a command from its arguments, for example `install`. The
   * name of the span and each metric point get it, so it must come from a small set of words, and
   * it must never be a value of the caller. Without it, a command has no operation.
   */
  readonly operation?: ((args: readonly string[]) => string | undefined) | undefined;
  /**
   * This function gives true when an exit code other than 0 is an answer of the command, not a
   * failure. Example: `pnpm outdated` exits with 1 when a package is outdated. The telemetry then
   * records no error. It does not change the result of the command. A program that something stopped gave no answer, so
   * the runner does not ask about it.
   *
   * `stdout` is the output of the command, for a program whose output tells an answer from a failure. It is absent
   * before the start, and for a stream.
   */
  readonly answerExitCode?: ((exitCode: number, args: readonly string[], stdout?: string) => boolean) | undefined;
  /**
   * The attributes of the span and of each metric point of each command, for example the lease of
   * a host. Each value comes from a small set.
   */
  readonly attributes?: Readonly<Record<string, CliToolAttributeValue>> | undefined;
}

/** The runner of a CLI tool: the members that read a command after its end. */
export interface CliTool {
  /** The name of the program */
  readonly name: string;
  /** This function gives a value that the program reads as an argument. It throws for a value that starts with "-". */
  arg(name: string, value: string): string;
  /** This function gives the `shell.run` input of a command. It throws when the program is not found. */
  shellInput(args: readonly string[], options?: CliRunOptions): CliShellInput;
  /** This function runs a command and gives its result. It throws when the program is not found or `shell.run` fails. */
  call(args: readonly string[], options: CliRunOptions, ctx: CliToolContext): Promise<CliToolOutput>;
  /** This function runs a command and gives its result. It does not throw: an error gives exit code 1 and its message as `stderr`. */
  run(args: readonly string[], options: CliRunOptions, ctx: CliToolContext): Promise<CliToolOutput>;
  /** This function runs a command that writes JSON, and gives `data` when `parse` reads the output. A stopped command, a cut output and an output at which `parse` throws give no `data`. `dataError` has the error of a `parse` that fails for another reason than a `SyntaxError`. It does not throw. */
  runJson(args: readonly string[], options: CliRunOptions, ctx: CliToolContext, parse?: (stdout: string) => unknown): Promise<CliToolJsonOutput>;
  /** This function runs a command and gives its standard output. It throws the tool error for an exit code other than 0, for a stopped command and for a cut output. */
  output(args: readonly string[], options: CliRunOptions, ctx: CliToolContext): Promise<string>;
  /** This function runs a command that writes JSON and gives the parsed value. It throws the tool error for a failure or for output that is not JSON. */
  json<T>(args: readonly string[], options: CliRunOptions, ctx: CliToolContext): Promise<T>;
}

/** The runner that `defineCliTool()` gives. It also reads a command while it runs. */
export interface StreamingCliTool extends CliTool {
  /**
   * This function runs a command and gives each output line while the command runs, then one `exit` item. It uses
   * `shell.stream`, so the host of the context must stream. The command ends when the reader stops. It throws when the
   * program is not found. A failure of the command is in the `exit` item.
   */
  stream(args: readonly string[], options: CliRunOptions, ctx: CliToolContext): AsyncGenerator<ShellStreamItem, void, undefined>;
}

/** The first two words of a command, for an error message. */
function commandWords(name: string, args: readonly string[]): string {
  return `${name} ${args[0] ?? ""} ${args[1] ?? ""}`;
}

/**
 * This function defines the runner of a CLI tool. The wrapper package keeps its procedures, its
 * schemas and its own argument rules. The runner gives the run, the JSON, the argument guard
 * and the shared result.
 */
export function defineCliTool(options: CliToolOptions): StreamingCliTool {
  const { name } = options;
  const makeError = options.error ?? ((message: string, exitCode: number, stderr: string, end: CommandOutcome) => new CliToolError(message, exitCode, stderr, end));

  const shellInput = (args: readonly string[], run: CliRunOptions = {}): CliShellInput => {
    const resolved = options.resolve?.() ?? name;
    const program: CliProgram = typeof resolved === "string" ? { command: resolved, prefix: [] } : resolved;
    const input: CliShellInput = { command: program.command, args: [...program.prefix, ...args] };
    if (run.cwd !== undefined) input.cwd = run.cwd;
    if (run.timeout !== undefined) input.timeout = run.timeout;
    if (run.env !== undefined) input.env = run.env;
    if (run.stdin !== undefined) input.stdin = run.stdin;
    return input;
  };

  /** This function starts the telemetry of a command and gives the input of its nested call. A program that is not found is a failure of the command. */
  const launch = (args: readonly string[], run: CliRunOptions, ctx: CliToolContext): { telemetry: CliToolTelemetry; input: CliShellInput } => {
    const lease = jobLeaseOf(ctx.metadata);
    const attributes = lease === undefined ? options.attributes : { ...options.attributes, [CLI_TOOL_ATTRIBUTES.leased]: true };
    const operation = options.operation?.(args);
    const telemetry = startCliToolCommand(name, operation, attributes);
    try {
      const direct = shellInput(args, run);
      const answers = ASKED_EXIT_CODES.filter((code) => options.answerExitCode?.(code, args) === true);
      const input: CliShellInput = { ...direct, ...leasedCommand(lease, direct.command, direct.args), ...(operation === undefined ? {} : { operation }), ...(answers.length === 0 ? {} : { answerExitCodes: answers }) };
      telemetry.launched(input.command);
      return { telemetry, input };
    } catch (error) {
      telemetry.failed(error);
      throw error;
    }
  };

  /** This function tells if the exit code of a command is an answer and no failure. */
  const isAnswer = (result: CommandOutcome & { readonly exitCode: number; readonly stdout?: string }, args: readonly string[]): boolean =>
    stopWords(result) === undefined && result.exitCode !== 0 && options.answerExitCode?.(result.exitCode, args, result.stdout) === true;

  const call = async (args: readonly string[], run: CliRunOptions, ctx: CliToolContext): Promise<CliToolOutput> => {
    const startTime = Date.now();
    const { telemetry, input } = launch(args, run, ctx);
    let result: Omit<CliToolOutput, "success" | "duration"> & { success?: boolean };
    try {
      result = await context.with(telemetry.context, () => ctx.client.call<CliShellInput, typeof result>(["shell", "run"], input));
    } catch (error) {
      telemetry.failed(error);
      throw error;
    }
    const alone = stopWords(result) === undefined;
    telemetry.exited(result, isAnswer(result, args));
    return {
      exitCode: result.exitCode,
      stdout: result.stdout,
      stderr: result.stderr,
      success: alone && result.exitCode === 0 && result.success !== false,
      duration: Date.now() - startTime,
      ...outcomeOf(result),
    };
  };

  async function* stream(args: readonly string[], run: CliRunOptions, ctx: CliToolContext): AsyncGenerator<ShellStreamItem, void, undefined> {
    const { telemetry, input } = launch(args, run, ctx);
    // A reader that stops ends the generator at a yield. The command then did not end by itself
    let end: () => void = () => telemetry.exited({ exitCode: 1, aborted: true }, false);
    try {
      if (ctx.client.stream === undefined) throw new TypeError(`${name} gives its lines as a stream, and the client of this host cannot stream`);
      const items = ctx.client.stream<CliShellInput, ShellStreamItem>(["shell", "stream"], input)[Symbol.asyncIterator]();
      try {
        for (;;) {
          // The nested call runs in the context of each read, so each read is in the span of the command
          const next = await context.with(telemetry.context, () => items.next());
          if (next.done === true) break;
          const item = next.value;
          if (item.type === "exit") end = () => telemetry.exited(item, isAnswer(item, args));
          yield item;
        }
      } finally {
        await items.return?.(undefined);
      }
    } catch (error) {
      end = () => telemetry.failed(error);
      throw error;
    } finally {
      end();
    }
  }

  const runCommand = async (args: readonly string[], run: CliRunOptions, ctx: CliToolContext): Promise<CliToolOutput> => {
    const startTime = Date.now();
    try {
      return await call(args, run, ctx);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      const errorCode = startErrorCode(error);
      return { exitCode: 1, stdout: "", stderr: text, success: false, duration: Date.now() - startTime, error: text, ...(errorCode === undefined ? {} : { errorCode }) };
    }
  };

  const output = async (args: readonly string[], run: CliRunOptions, ctx: CliToolContext): Promise<string> => {
    const result = await call(args, run, ctx);
    const cut = result.truncated?.stdout === true;
    if (!result.success || cut) {
      const text = result.stderr.trim() || (cut ? "" : result.stdout.trim());
      const why = result.success ? "its output is longer than the limit" : endWords(result);
      throw makeError(`${commandWords(name, args)} failed (${why}): ${text}`.trim(), result.exitCode || 1, result.stderr, outcomeOf(result));
    }
    return result.stdout;
  };

  return {
    name,
    arg: cliArg,
    shellInput,
    call,
    stream,
    run: runCommand,
    async runJson(args, run, ctx, parse = parseJsonDocument) {
      const result: CliToolJsonOutput = await runCommand(args, run, ctx);
      // The output of a stopped command, and a cut output, are not whole
      if (stopWords(result) !== undefined || result.truncated?.stdout === true) return result;
      try {
        const data = parse(result.stdout);
        if (data !== undefined) result.data = data;
      } catch (error) {
        // An output that is not JSON is an answer. Another error is a fault of the function, and the caller must see it
        if (!(error instanceof SyntaxError)) result.dataError = startError(error);
      }
      return result;
    },
    output,
    async json<T>(args: readonly string[], run: CliRunOptions, ctx: CliToolContext): Promise<T> {
      const stdout = await output(args, run, ctx);
      try {
        return JSON.parse(stdout) as T;
      } catch {
        throw makeError(`${commandWords(name, args)} gave no JSON: ${stdout.slice(0, 200)}`, 0, "", {});
      }
    },
  };
}
