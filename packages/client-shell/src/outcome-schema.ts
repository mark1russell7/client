/** The schema fields of the end (`CommandOutcome`) and of the result (`ProgramResult`) of a command, for the output schemas of the procedures and of the CLI tools. */

import * as z from "zod";

/** The fields of the schema of `CommandOutcome`, as a shape for `z.looseObject()`. */
export interface CommandOutcomeFields {
  signal: z.ZodOptional<z.ZodString>;
  timedOut: z.ZodOptional<z.ZodBoolean>;
  timeLimitMs: z.ZodOptional<z.ZodNumber>;
  aborted: z.ZodOptional<z.ZodBoolean>;
  truncated: z.ZodOptional<z.ZodObject<{ stdout: z.ZodBoolean; stderr: z.ZodBoolean }>>;
  stoppedAtLimit: z.ZodOptional<z.ZodBoolean>;
  inputError: z.ZodOptional<z.ZodString>;
  error: z.ZodOptional<z.ZodString>;
  errorCode: z.ZodOptional<z.ZodString>;
}

/** The schema fields of the end of a command. A program that ended by itself has none of them. */
export const commandOutcomeFields: CommandOutcomeFields = {
  signal: z.string().optional().describe("The signal that ended the program, for example at the time limit"),
  timedOut: z.boolean().optional().describe("True when the time limit stopped the command"),
  timeLimitMs: z.number().optional().describe("The time limit that stopped the command, in milliseconds"),
  aborted: z.boolean().optional().describe("True when an abort stopped the command"),
  truncated: z.object({ stdout: z.boolean(), stderr: z.boolean() }).optional().describe("Present when an output stream lost bytes: which one"),
  stoppedAtLimit: z.boolean().optional().describe("True when an output stream passed its limit and that stopped the command"),
  inputError: z.string().optional().describe("The error of the stream of the standard input, which stopped the command"),
  error: z.string().optional().describe("The error that kept the program from starting or from ending"),
  errorCode: z.string().optional().describe("The code of that error, for example ENOENT"),
};

/** The fields of the schema of `ProgramResult`, as a shape for `z.looseObject()`. */
export interface ProgramResultFields extends CommandOutcomeFields {
  exitCode: z.ZodNumber;
  stdout: z.ZodString;
  stderr: z.ZodString;
  success: z.ZodBoolean;
  duration: z.ZodNumber;
}

/** This function gives the schema fields of the result of a command, with descriptions that name the program. */
export function programResultFields(program: string): ProgramResultFields {
  return {
    exitCode: z.number().describe(`The exit code of ${program} (0 is success, 1 when a signal ended it or when it did not start)`),
    stdout: z.string().describe(`The standard output of ${program}`),
    stderr: z.string().describe(`The standard error of ${program}, or the error message when ${program} did not start`),
    success: z.boolean().describe(`True when ${program} ended by itself with the exit code 0`),
    duration: z.number().describe("The time of the command, in milliseconds"),
    ...commandOutcomeFields,
  };
}
