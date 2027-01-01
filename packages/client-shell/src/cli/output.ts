/**
 * The shared output of a CLI tool procedure: the result of `shell.run` with `success` and the
 * time of the call. The schemas are loose, so a field that a schema does not name stays.
 */

import * as z from "zod";
import type { CommandOutcome } from "../command/outcome.js";
import { commandOutcomeFields, type CommandOutcomeFields } from "../outcome-schema.js";

/**
 * The result of one command of a CLI tool: its output, and how it ended (`CommandOutcome`). The exit code is an answer of
 * the program only when the program ended by itself. `stopWords()` gives the reason when it did not.
 */
export interface CliToolOutput extends CommandOutcome {
  /** The exit code of the program (0 is success, 1 when a signal ended the program or when it did not start) */
  exitCode: number;
  /** The standard output */
  stdout: string;
  /** The standard error, or the error message when the program did not start */
  stderr: string;
  /** True when the program ended by itself with the exit code 0 */
  success: boolean;
  /** The time of the command, in milliseconds */
  duration: number;
}

/** The result of a command that writes JSON: `data` is its parsed standard output. */
export interface CliToolJsonOutput extends CliToolOutput {
  /** The parsed JSON of the standard output. It is absent when the output is not JSON. */
  data?: unknown;
  /** The error text of a `parse` function of the caller that failed by itself. An output that is not JSON (a `SyntaxError`) has no such text. */
  dataError?: string;
}

/** The fields of the output schema of a tool, as a shape for `z.looseObject()`. */
export interface CliToolOutputFields extends CommandOutcomeFields {
  exitCode: z.ZodNumber;
  stdout: z.ZodString;
  stderr: z.ZodString;
  success: z.ZodBoolean;
  duration: z.ZodNumber;
}

/** This function gives the fields of the output schema, with descriptions that name the program. */
export function cliToolOutputFields(program: string): CliToolOutputFields {
  return {
    exitCode: z.number().describe(`The exit code of ${program} (0 is success)`),
    stdout: z.string().describe(`The standard output of ${program}`),
    stderr: z.string().describe(`The standard error of ${program}, or the error message when ${program} did not start`),
    success: z.boolean().describe(`True when ${program} ended by itself with the exit code 0`),
    duration: z.number().describe("The time of the command, in milliseconds"),
    ...commandOutcomeFields,
  };
}

/** This function gives the loose output schema of a command of the program. */
export function cliToolOutputSchema(program: string): z.ZodType<CliToolOutput> {
  return z.looseObject(cliToolOutputFields(program));
}

/** This function gives the loose output schema of a command of the program that writes JSON. */
export function cliToolJsonOutputSchema(program: string): z.ZodType<CliToolJsonOutput> {
  return z.looseObject({
    ...cliToolOutputFields(program),
    data: z.unknown().optional().describe("The parsed JSON of the standard output, when it is JSON"),
  });
}
