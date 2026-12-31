/** The schema fields of the end of a command (`CommandOutcome`), for the output schemas of the procedures and of the CLI tools. */

import * as z from "zod";

/** The fields of the schema of `CommandOutcome`, as a shape for `z.looseObject()`. */
export interface CommandOutcomeFields {
  signal: z.ZodOptional<z.ZodString>;
  timedOut: z.ZodOptional<z.ZodBoolean>;
  timeLimitMs: z.ZodOptional<z.ZodNumber>;
  aborted: z.ZodOptional<z.ZodBoolean>;
  truncated: z.ZodOptional<z.ZodObject<{ stdout: z.ZodBoolean; stderr: z.ZodBoolean }>>;
  stoppedAtLimit: z.ZodOptional<z.ZodBoolean>;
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
  error: z.string().optional().describe("The error that kept the program from starting or from ending"),
  errorCode: z.string().optional().describe("The code of that error, for example ENOENT"),
};
