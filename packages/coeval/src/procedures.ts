/**
 * The hand-written procedures of `@procedures/coeval`: `coeval.formula.evaluate` and
 * `coeval.formula.check`. A function of the home that evaluates or checks a document takes a machine,
 * and a machine holds functions. Here the machine is the standard formula kit of the home, and a
 * formula is a text of the standard syntax or its document.
 */

import {
  check,
  context,
  encodeValue,
  evaluate,
  factsOf,
  formulaMachine,
  parse,
  STD_OPS,
  STD_SYNTAX,
  type Json,
  type Machine,
} from "@mark1russell7/coeval";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";

/** The machine of the standard formula kit: the constructs, and the operations of the standard syntax. */
const MACHINE: Machine = formulaMachine(STD_OPS);

const key = z.union([z.string(), z.number()]);
const formulaFields = {
  text: z.string().max(100_000).optional().describe("The formula as a text of the standard syntax, for example price * (1 + rate)."),
  doc: z.unknown().optional().describe("The formula as a document, as coeval.parse gives it. Give the text or the document, and not the two."),
};
const ONE_FORMULA = { message: "Give the text or the document of the formula, and not the two" };
const hasOneFormula = (input: { readonly text?: string | undefined; readonly doc?: unknown }): boolean => (input.text === undefined) !== (input.doc === undefined);

const issues = z
  .array(z.object({ offset: z.number().describe("The start in the text."), length: z.number().describe("The length of the part."), message: z.string().describe("The problem and its cure.") }))
  .optional()
  .describe("The problems of the text, when the parser refuses it.");
const doc = z.unknown().optional().describe("The document of the formula, when the text has no problem.");

const EvaluateInputSchema = z
  .object({
    ...formulaFields,
    names: z.record(z.string(), z.unknown()).optional().describe("The value of each name of the formula. The default is no names."),
  })
  .refine(hasOneFormula, ONE_FORMULA);

const EvaluateOutputSchema = z.object({
  ok: z.boolean().describe("True when the formula gave a value."),
  value: z.unknown().optional().describe("The value, as JSON. A value with no JSON form of its own, for example a value with the keys type and value, is a document of coeval.encodeValue."),
  error: z
    .object({
      code: z.string().describe("The code of the error, for example #NAME?."),
      reason: z.string().describe("The reason."),
      place: z.array(key).optional().describe("The keys from the document of the formula to the part that failed."),
    })
    .optional()
    .describe("The error of the evaluation."),
  issues,
  doc,
});

const CheckInputSchema = z
  .object({
    ...formulaFields,
    names: z.array(z.string()).optional().describe("The names that the formula can read. Without them, the check does not check the names."),
  })
  .refine(hasOneFormula, ONE_FORMULA);

const CheckOutputSchema = z.object({
  ok: z.boolean().describe("True when the check found no problem."),
  issues,
  problems: z
    .array(z.object({ code: z.string().describe("The code of the problem."), reason: z.string().describe("The reason."), place: z.array(key).describe("The keys from the document of the formula to the part with the problem.") }))
    .describe("The problems of the document."),
  reads: z.array(z.string()).describe("The names that the formula reads, each one time, in the order of the formula."),
  doc,
});

type Formula = { readonly text?: string | undefined; readonly doc?: unknown };

/** This function gives the document of a formula, or the issues of its text. */
function documentOf({ text, doc: given }: Formula): ReturnType<typeof parse> {
  return text === undefined ? { ok: true, doc: given as Json } : parse(STD_SYNTAX, text);
}

/** This function gives a value of the machine as JSON. A value that is not JSON, for example a function, gives the error `#VALUE!`. */
function jsonOf(value: unknown): { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly error: { readonly code: string; readonly reason: string } } {
  try {
    return { ok: true, value: encodeValue(MACHINE, value) };
  } catch {
    return { ok: false, error: { code: "#VALUE!", reason: "The value of the formula is not JSON, for example it is a function." } };
  }
}

const evaluateProcedure: AnyProcedure = createProcedure()
  .path(["coeval", "formula", "evaluate"])
  .input(EvaluateInputSchema)
  .output(EvaluateOutputSchema)
  .meta({ description: "Evaluate a formula of the standard formula language with the values of its names", output: "json", effects: { reads: [], writes: [] } })
  .handler(async (input: z.infer<typeof EvaluateInputSchema>): Promise<z.infer<typeof EvaluateOutputSchema>> => {
    const parsed = documentOf(input);
    if (!parsed.ok) return { ok: false, issues: parsed.issues.map((issue) => ({ ...issue })) };
    const { result } = evaluate(MACHINE, parsed.doc, context({ names: input.names ?? {} }));
    if (result.ok) return { ...jsonOf(result.value), doc: parsed.doc };
    const { code, reason, place } = result.error;
    return { ok: false, error: { code, reason, ...(place === undefined ? {} : { place: [...place] }) }, doc: parsed.doc };
  })
  .build();

const checkProcedure: AnyProcedure = createProcedure()
  .path(["coeval", "formula", "check"])
  .input(CheckInputSchema)
  .output(CheckOutputSchema)
  .meta({ description: "Find the problems of a formula and the names that it reads, with no evaluation", output: "json", effects: { reads: [], writes: [] } })
  .handler(async (input: z.infer<typeof CheckInputSchema>): Promise<z.infer<typeof CheckOutputSchema>> => {
    const parsed = documentOf(input);
    if (!parsed.ok) return { ok: false, issues: parsed.issues.map((issue) => ({ ...issue })), problems: [], reads: [] };
    const problems = check(MACHINE, parsed.doc, { names: input.names ?? "any" }).map(({ code, reason, place }) => ({ code, reason, place: [...place] }));
    const reads = factsOf(MACHINE, parsed.doc).reads.flatMap(({ root, keys }) => (root === "names" && keys.length > 0 ? [String(keys[0])] : []));
    return { ok: problems.length === 0, problems, reads: [...new Set(reads)], doc: parsed.doc };
  })
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [evaluateProcedure, checkProcedure];
