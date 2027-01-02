/** The fakes that the tests of this package share: a procedure, a print that records, and a program. */

import * as z from "zod";
import { createProcedure, outputSchema, type AnyProcedure } from "@procedures/client";
import { createProcedureCli, type ProcedureCli, type ProcedureCliOptions } from "../src/cli.js";
import type { CLIMeta } from "../src/fields.js";
import type { Print } from "../src/format.js";

/** A procedure with an input schema, CLI metadata and a handler. The default handler gives the input back. */
export function procedure(path: string[], schema: z.ZodTypeAny, meta: CLIMeta = {}, handler: (input: never) => unknown = (input) => input): AnyProcedure {
  return createProcedure()
    .path(path)
    .input(schema)
    .output(outputSchema<unknown>())
    .meta(meta as Record<string, unknown>)
    .handler(async (input: unknown) => handler(input as never))
    .build() as unknown as AnyProcedure;
}

/** A print that records each message: `out` has the texts of stdout, and `err` has the texts of stderr. */
export function recorder(): { print: Print; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const print: Print = {
    info: (m) => out.push(m),
    success: (m) => out.push(m),
    warning: (m) => err.push(m),
    error: (m) => err.push(m),
    table: (rows) => out.push(rows.map((row) => row.join("|")).join("\n")),
    spin: (m) => ({ stop: () => {}, succeed: () => {}, fail: () => {}, text: m }),
  };
  return { print, out, err };
}

/** A terminal where no person types. */
export const NO_TERMINAL = { stdinIsTTY: false, stdoutIsTTY: false, env: {} };
/** A terminal where a person types. */
export const TERMINAL = { stdinIsTTY: true, stdoutIsTTY: true, env: {} };

/** A program `tool` with a recorded output, no terminal and no files. */
export function fakeCli(options: Partial<ProcedureCliOptions> & Pick<ProcedureCliOptions, "procedures">): { program: ProcedureCli; out: string[]; err: string[] } {
  const { print, out, err } = recorder();
  const readFile = (): string => {
    throw new Error("no file");
  };
  return { program: createProcedureCli({ name: "tool", version: "1.2.3", print, terminal: NO_TERMINAL, readFile, ...options }), out, err };
}
