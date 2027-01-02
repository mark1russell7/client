/**
 * The shared output of a CLI tool procedure: the result of `shell.run` with `success` and the
 * time of the call. The schemas are loose, so a field that a schema does not name stays.
 */

import * as z from "zod";
import type { ProgramResult } from "../command/outcome.js";
import { programResultFields, type ProgramResultFields } from "../outcome-schema.js";

/** The result of one command of a CLI tool. */
export type CliToolOutput = ProgramResult;

/** The result of a command that writes JSON: `data` is its parsed standard output. */
export interface CliToolJsonOutput extends CliToolOutput {
  /** The parsed JSON of the standard output. It is absent when the output is not JSON. */
  data?: unknown;
  /** The error text of a `parse` function of the caller that failed by itself. An output that is not JSON (a `SyntaxError`) has no such text. */
  dataError?: string;
}

/** The fields of the output schema of a tool, as a shape for `z.looseObject()`. */
export type CliToolOutputFields = ProgramResultFields;

/** This function gives the fields of the output schema, with descriptions that name the program. */
export const cliToolOutputFields: (program: string) => CliToolOutputFields = programResultFields;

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
