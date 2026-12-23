/**
 * The hand-written procedure of `@procedures/render-dsl`: `render.dsl.evaluate`. The home evaluates an
 * expression with a registry of operations, and an operation is a function. Here the registry has the
 * standard operations of coeval, also with the signs `+`, `-`, `*` and `/` of the formula language.
 */

import { encodeValue, STD_OPS } from "@mark1russell7/coeval";
import { evaluateIn, machineOf, parseExpr, type Expr, type EvalIssue, type Ops } from "@mark1russell7/render-dsl";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";

const standard = STD_OPS.ops as unknown as Ops;

/** The operations of the procedure: the standard operations, and the four signs of the formula language. */
const OPS: Ops = { ...standard, "+": standard["add"]!, "-": standard["sub"]!, "*": standard["mul"]!, "/": standard["div"]! };

const EvaluateInputSchema = z
  .object({
    text: z.string().max(100_000).optional().describe("The formula as a text, for example box.width * 2."),
    expr: z
      .object({ type: z.unknown(), value: z.unknown() })
      .optional()
      .describe("The formula as a document, as render.dsl.parseExpr gives it. Give the text or the document, and not the two."),
    world: z.record(z.string(), z.unknown()).optional().describe("The values that the paths of the formula read. The default is no values."),
  })
  .refine(({ text, expr }) => (text === undefined) !== (expr === undefined), { message: "Give the text or the document of the formula, and not the two" });

const EvaluateOutputSchema = z.object({
  ok: z.boolean().describe("True when the formula gave a value."),
  value: z.unknown().optional().describe("The value, as JSON. A value with no JSON form of its own, for example NaN, is a document of coeval.encodeValue."),
  issues: z
    .array(
      z.object({
        code: z.enum(["bad-text", "no-json", "unknown-op", "path-miss", "arg-none", "op-threw", "bad-form", "bad-expr"]).describe("The kind of the problem. The first issue is the cause."),
        op: z.string().optional().describe("The name of the operation or of the form."),
        path: z.array(z.string()).optional().describe("The path that has no value."),
        message: z.string().optional().describe("The reason."),
        offset: z.number().optional().describe("The place in the text, for the code bad-text."),
      }),
    )
    .describe("The problems. The list is empty when the formula gave a value."),
  expr: z.unknown().optional().describe("The document of the formula, when the text has no problem."),
});

type Output = z.infer<typeof EvaluateOutputSchema>;

/** This function gives the value of a document, or its issues. */
function evaluateDocument(expr: Expr, world: Readonly<Record<string, unknown>>): Output {
  const issues: EvalIssue[] = [];
  const result = evaluateIn(expr, world, OPS, issues);
  if (result.tag === "none") return { ok: false, issues: issues.map(({ path, ...issue }) => ({ ...issue, ...(path === undefined ? {} : { path: [...path] }) })), expr };
  try {
    return { ok: true, value: encodeValue(machineOf(OPS), result.value), issues: [], expr };
  } catch {
    return { ok: false, issues: [{ code: "no-json", message: "The value of the formula is not JSON, for example it is a function." }], expr };
  }
}

const evaluateProcedure: AnyProcedure = createProcedure()
  .path(["render", "dsl", "evaluate"])
  .input(EvaluateInputSchema)
  .output(EvaluateOutputSchema)
  .meta({ description: "Evaluate a formula of render with the values that its paths read and the standard operations", output: "json", effects: { reads: [], writes: [] } })
  .handler(async ({ text, expr, world = {} }: z.infer<typeof EvaluateInputSchema>): Promise<Output> => {
    if (text === undefined) return evaluateDocument(expr as Expr, world);
    const parsed = parseExpr(text);
    return parsed.ok ? evaluateDocument(parsed.expr, world) : { ok: false, issues: [{ code: "bad-text", message: parsed.message, offset: parsed.offset }] };
  })
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [evaluateProcedure];
