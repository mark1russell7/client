/**
 * Shell command types
 */

import * as z from "zod";
import type { CommandOutcome } from "./command/outcome.js";
import type { CommandLineRead } from "./command/parse.js";
import type { ProgramCalls, StartEstimate } from "./estimate.js";
import { COMMAND_LINE_REASONS } from "./command/parse.js";
import { LOCK_FREE_REASONS } from "./lock.js";
import type { LockFreeReason, LockOwner } from "./lock.js";
import { commandOutcomeFields } from "./outcome-schema.js";

/** The exit codes that are an answer, for each procedure that runs a command */
const answerExitCodes: z.ZodOptional<z.ZodArray<z.ZodNumber>> = z
  .array(z.number().int())
  .optional()
  .describe("The exit codes that are an answer of the command, and no failure. The telemetry then records no error, and the result stays the same.");

/** The operation of the command, for each procedure that runs a program with arguments */
const operation: z.ZodOptional<z.ZodString> = z
  .string()
  .optional()
  .describe("The operation of the command for its telemetry, for example install. It comes from a small set of words and is never a secret: one to three names, with at most 64 characters. Without it, or with another form, the span has the subcommand of a known program.");

/** The environment of the host for the program, for each procedure that runs a command */
const inheritEnv: z.ZodOptional<z.ZodBoolean> = z
  .boolean()
  .optional()
  .describe("When false, the program gets only the variables of env and the trace context, and no other variable of the host (default: true). A command with no folder then needs PATH in env.");

/** The most characters of a command text that a procedure reads: 1 MiB. A command line of the system is shorter. */
export const MAX_COMMAND_TEXT: number = 1024 * 1024;

// =============================================================================
// shell.run Types
// =============================================================================

export const ShellRunInputSchema: z.ZodObject<{
  command: z.ZodString;
  args: z.ZodDefault<z.ZodArray<z.ZodString>>;
  cwd: z.ZodOptional<z.ZodString>;
  env: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  timeout: z.ZodOptional<z.ZodNumber>;
  encoding: z.ZodDefault<z.ZodString>;
  stdin: z.ZodOptional<z.ZodString>;
  inheritEnv: z.ZodOptional<z.ZodBoolean>;
  operation: z.ZodOptional<z.ZodString>;
  answerExitCodes: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
}> = z.object({
  /** Command to run */
  command: z.string().describe("Command to run"),
  /** Arguments to pass */
  args: z.array(z.string()).default([]).describe("Arguments to pass"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
  /** Environment variables to set */
  env: z.record(z.string(), z.string()).optional().describe("Environment variables to set"),
  /** Timeout in milliseconds. At the timeout, the program and its children end. 0 is no limit. */
  timeout: z.number().min(0).optional().describe("Timeout in milliseconds. At the timeout, the program and its children end. 0 is no limit."),
  /** Encoding for output (default: utf8). An encoding that `Buffer` does not know is refused. */
  encoding: z
    .string()
    // Before, an unknown encoding threw in the listener of the child and ended the host (audit O56)
    .refine((encoding) => Buffer.isEncoding(encoding), {
      error: (issue) => `Unknown encoding: ${JSON.stringify(issue.input)}. Use an encoding of Buffer, for example utf8, latin1, base64 or hex`,
    })
    .default("utf8")
    .describe("Encoding for output (default: utf8)"),
  /** Text to write to stdin. Without it, stdin is empty. */
  stdin: z.string().optional().describe("Text to write to stdin. Without it, stdin is empty."),
  /** When false, the program gets no variable of the host */
  inheritEnv,
  /** The operation of the command, for the name of its span */
  operation,
  /** The exit codes that are an answer of the command, and no failure */
  answerExitCodes,
});

export type ShellRunInput = z.infer<typeof ShellRunInputSchema>;

/** The result of shell.run: the output, and how the command ended (`CommandOutcome`). */
export interface ShellRunOutput extends CommandOutcome {
  /** Exit code. It is 1 when a signal ended the program, or when the program did not start. */
  exitCode: number;
  /** Standard output */
  stdout: string;
  /** Standard error */
  stderr: string;
  /** True when the program ended by itself with the exit code 0 */
  success: boolean;
  /** Duration in milliseconds */
  duration: number;
}

// =============================================================================
// shell.exec Types (more options)
// =============================================================================

export const ShellExecInputSchema: z.ZodObject<{
  command: z.ZodString;
  cwd: z.ZodOptional<z.ZodString>;
  env: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  timeout: z.ZodOptional<z.ZodNumber>;
  shell: z.ZodDefault<z.ZodUnion<readonly [z.ZodBoolean, z.ZodString]>>;
  maxBuffer: z.ZodOptional<z.ZodNumber>;
  stdin: z.ZodOptional<z.ZodString>;
  inheritEnv: z.ZodOptional<z.ZodBoolean>;
  answerExitCodes: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
}> = z.object({
  /** Full command string to execute via shell */
  command: z.string().describe("Full command string to execute via shell"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
  /** Environment variables */
  env: z.record(z.string(), z.string()).optional().describe("Environment variables"),
  /** Timeout in milliseconds. At the timeout, the shell and the programs that it started end. 0 is no limit. */
  timeout: z.number().min(0).optional().describe("Timeout in milliseconds. At the timeout, the shell and the programs that it started end. 0 is no limit."),
  /** Shell to use: a path, or `true` for the system shell (`cmd.exe` or `/bin/sh`). `false` is the same as `true`. */
  shell: z.union([z.boolean(), z.string()]).default(true).describe("Shell to use: a path, or `true` for the system shell (`cmd.exe` or `/bin/sh`). `false` is the same as `true`."),
  /** The most bytes kept of each output stream (default: 64 MiB). The procedure drops the rest. */
  maxBuffer: z.number().optional().describe("The most bytes kept of each output stream (default: 64 MiB). The procedure drops the rest."),
  /** Text to write to stdin. Without it, stdin is empty. */
  stdin: z.string().optional().describe("Text to write to stdin. Without it, stdin is empty."),
  /** When false, the program gets no variable of the host */
  inheritEnv,
  /** The exit codes that are an answer of the command, and no failure */
  answerExitCodes,
});

export type ShellExecInput = z.infer<typeof ShellExecInputSchema>;

/** The result of shell.exec: the output, and how the command ended (`CommandOutcome`). */
export interface ShellExecOutput extends CommandOutcome {
  exitCode: number;
  stdout: string;
  stderr: string;
  success: boolean;
  duration: number;
}

// =============================================================================
// shell.which Types
// =============================================================================

export const ShellWhichInputSchema: z.ZodObject<{
  command: z.ZodString;
}> = z.object({
  /** Command to find */
  command: z.string().describe("Command to find"),
});

export type ShellWhichInput = z.infer<typeof ShellWhichInputSchema>;

export interface ShellWhichOutput {
  /** Full path to command, or null if not found */
  path: string | null;
  /** Whether command was found */
  found: boolean;
}

// =============================================================================
// shell.stream Types - Run a command and stream each output line as it arrives
// =============================================================================

export const ShellStreamInputSchema: z.ZodObject<{
  command: z.ZodString;
  args: z.ZodDefault<z.ZodArray<z.ZodString>>;
  cwd: z.ZodOptional<z.ZodString>;
  env: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  timeout: z.ZodOptional<z.ZodNumber>;
  stdin: z.ZodOptional<z.ZodString>;
  inheritEnv: z.ZodOptional<z.ZodBoolean>;
  operation: z.ZodOptional<z.ZodString>;
  answerExitCodes: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
}> = z.object({
  command: z.string().describe("The program to start (no shell: arguments go in args)"),
  args: z.array(z.string()).default([]).describe("The arguments of the program"),
  cwd: z.string().optional().describe("Working directory"),
  env: z.record(z.string(), z.string()).optional().describe("Environment variables (added to the environment of the host)"),
  timeout: z.number().min(0).optional().describe("Timeout in milliseconds. At the timeout, the program and its children end. 0 is no limit."),
  stdin: z.string().optional().describe("Text to write to stdin. Without it, stdin is empty."),
  inheritEnv,
  operation,
  answerExitCodes,
});

export type ShellStreamInput = z.infer<typeof ShellStreamInputSchema>;

/** One item of shell.stream: an output line, or the exit of the command (the last item). */
export type ShellStreamItem =
  | { type: "stdout" | "stderr"; line: string }
  | ({ type: "exit"; exitCode: number; duration: number } & CommandOutcome);

// =============================================================================
// shell.parse Types - Read a command line into argument lists, with no shell
// =============================================================================

export const ShellParseInputSchema: z.ZodObject<{
  command: z.ZodString;
}> = z.object({
  command: z.string().max(MAX_COMMAND_TEXT).describe("The command line of a POSIX shell, for example a script of a package.json. It does not run."),
});

export type ShellParseInput = z.infer<typeof ShellParseInputSchema>;

/** The result of shell.parse: the words of each command, or the reason why there are none. */
export type ShellParseOutput = CommandLineRead;

// =============================================================================
// shell.estimate Types - Estimate the process starts of a command text
// =============================================================================

export const ShellEstimateInputSchema: z.ZodObject<{
  command: z.ZodString;
}> = z.object({
  command: z.string().max(MAX_COMMAND_TEXT).describe("The text of a bash command. It does not run."),
});

export type ShellEstimateInput = z.infer<typeof ShellEstimateInputSchema>;

/** The result of shell.estimate. */
export type ShellEstimateOutput = StartEstimate;

export const ShellEstimateOutputSchema: z.ZodType<ShellEstimateOutput> = z.looseObject({
  starts: z.number().describe("The estimated process starts: two for each program, and one for each other fork"),
  programs: z.number().describe("The runs of programs that are not bash builtins"),
  forks: z.number().describe("The forks of builtins only: pipeline stages, substitutions, subshells and background jobs"),
  exact: z.boolean().describe("False when the text has a form that the reader does not know. The counts can then be too high"),
});

// =============================================================================
// shell.words Types - Read the words of each call of a program in a command text
// =============================================================================

export const ShellWordsInputSchema: z.ZodObject<{
  command: z.ZodString;
  program: z.ZodString;
}> = z.object({
  command: z.string().max(MAX_COMMAND_TEXT).describe("The text of a bash command. It does not run."),
  program: z.string().min(1).describe("The base name of the program, for example git"),
});

export type ShellWordsInput = z.infer<typeof ShellWordsInputSchema>;

/** The result of shell.words. */
export type ShellWordsOutput = ProgramCalls;

export const ShellWordsOutputSchema: z.ZodType<ShellWordsOutput> = z.looseObject({
  calls: z.array(z.array(z.string())).describe("The words of each call after the name of the program, in the order of the text"),
  exact: z.boolean().describe("False when the text has a form that the reader does not know, or a name that bash makes at run time. Some of the calls are then no call of the program. It is also false after too many nested wrappers, and then a call can be absent"),
});

// =============================================================================
// shell.lock.read Types - Read the owner and the state of a lock file
// =============================================================================

export const ShellLockReadInputSchema: z.ZodObject<{
  path: z.ZodString;
  staleMs: z.ZodDefault<z.ZodNumber>;
}> = z.object({
  path: z.string().describe("The path of the lock file"),
  staleMs: z.number().nonnegative().default(120_000).describe("The age in milliseconds after which a waiter removes the lock, also when its owner runs (default: 120000)"),
});

export type ShellLockReadInput = z.infer<typeof ShellLockReadInputSchema>;

/** The result of shell.lock.read: no file, a lock that a waiter respects, or a lock that a waiter removes. */
export type ShellLockReadOutput =
  | { state: "none" }
  | { state: "held"; ageMs: number; owner?: LockOwner | undefined }
  | { state: "free"; ageMs: number; owner?: LockOwner | undefined; reason: LockFreeReason; why: string };

// =============================================================================
// Output schemas (roadmap 2.1)
// =============================================================================

// Loose objects: a field that a schema does not name stays in the result (a strict schema would
// remove it when the output is validated).

const commandResult = {
  exitCode: z.number().describe("The exit code (0 is success, 1 when a signal ended the program or when it did not start)"),
  stdout: z.string().describe("The standard output"),
  stderr: z.string().describe("The standard error"),
  success: z.boolean().describe("True when the program ended by itself with the exit code 0"),
  duration: z.number().describe("The time of the command, in milliseconds"),
  ...commandOutcomeFields,
};

export const ShellRunOutputSchema: z.ZodType<ShellRunOutput> = z.looseObject(commandResult);

export const ShellExecOutputSchema: z.ZodType<ShellExecOutput> = z.looseObject(commandResult);

export const ShellWhichOutputSchema: z.ZodType<ShellWhichOutput> = z.looseObject({
  path: z.string().nullable().describe("The full path of the program, or null when it is not found"),
  found: z.boolean().describe("True when the program is found"),
});

export const ShellParseOutputSchema: z.ZodType<ShellParseOutput> = z.discriminatedUnion("read", [
  z.looseObject({
    read: z.literal(true).describe("True when the line has one exact reading"),
    commands: z.array(z.array(z.string())).describe("The argument list of each command of the && list, in order. The first word is the program."),
  }),
  z.looseObject({
    read: z.literal(false).describe("False when the line has a form that the reader refuses"),
    reason: z
      .enum(COMMAND_LINE_REASONS)
      .describe("The form that stopped the reader"),
    at: z.number().describe("The index of the first character of that form"),
    message: z.string().describe("The reason as a sentence, with no part of the line"),
  }),
]);

const lockOwner = z
  .looseObject({
    pid: z.number().describe("The process ID of the holder"),
    start: z.number().describe("The start time of the holder, in milliseconds after the epoch"),
    host: z.string().describe("The name of the computer of the holder"),
    at: z.string().describe("The time of the write of the lock, as an ISO text"),
  })
  .optional()
  .describe("The owner record. A lock with another text has none.");

const lockAge = z.number().describe("The age of the lock file, in milliseconds");

export const ShellLockReadOutputSchema: z.ZodType<ShellLockReadOutput> = z.discriminatedUnion("state", [
  z.looseObject({ state: z.literal("none").describe("There is no lock file") }),
  z.looseObject({ state: z.literal("held").describe("A waiter respects the lock"), ageMs: lockAge, owner: lockOwner }),
  z.looseObject({
    state: z.literal("free").describe("A waiter removes the lock at once"),
    ageMs: lockAge,
    owner: lockOwner,
    reason: z.enum(LOCK_FREE_REASONS).describe("The class of the reason"),
    why: z.string().describe("The reason as a text"),
  }),
]);

export const ShellStreamItemSchema: z.ZodType<ShellStreamItem> = z.union([
  z.looseObject({
    type: z.enum(["stdout", "stderr"]).describe("The stream of the line"),
    line: z.string().describe("One line of output, without its line end"),
  }),
  z.looseObject({
    type: z.literal("exit").describe("The end of the stream (the last item)"),
    exitCode: z.number().describe("The exit code (1 when a signal ended the program)"),
    duration: z.number().describe("The time of the command, in milliseconds"),
    ...commandOutcomeFields,
  }),
]);
