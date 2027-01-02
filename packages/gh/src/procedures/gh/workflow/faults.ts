/**
 * gh.workflow.faults procedure
 *
 * The faults of a workflow file that cost runner minutes, or that let a gate pass by skip. It reads the text only.
 */

import type { GroupExpressionReader } from "../../../dispatch-group.js";
import type { GhWorkflowFaultsInput, GhWorkflowFaultsOutput, GhWorkflowRule } from "../../../types.js";
import { lockFilterFaults, paidRunFaults, pathFilterFaults } from "../../../workflow-rules.js";

/** The rules of a call that names none. The two other rules are for a gate with known files, and for a private repository. */
const DEFAULT_RULES: readonly GhWorkflowRule[] = ["lock"];

/**
 * This function gives the reader of the expressions of GitHub. `@mark1russell7/conventions` is an optional peer dependency. Without it, the
 * rule `paid` reads the usual text forms of a condition only.
 */
async function expressions(): Promise<GroupExpressionReader | undefined> {
  try {
    return (await import("@mark1russell7/conventions")).evaluateExpression;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ERR_MODULE_NOT_FOUND") return undefined;
    throw error;
  }
}

/** This function gives the faults of a workflow text against the rules of the input. The YAML parser loads at the first call. */
export async function ghWorkflowFaults(input: GhWorkflowFaultsInput): Promise<GhWorkflowFaultsOutput> {
  const { parseYaml } = await import("@procedures/json");
  const parse = (text: string): unknown => parseYaml(text);
  const rules = [...new Set(input.rules ?? DEFAULT_RULES)];
  const evaluate = rules.includes("paid") ? await expressions() : undefined;
  const check: Record<GhWorkflowRule, () => string[]> = {
    path: () => pathFilterFaults(input.text, input.paths ?? [], parse),
    lock: () => lockFilterFaults(input.text, parse, input.lock),
    paid: () => paidRunFaults(input.text, parse, { offInputs: input.offInputs, mutationRunners: input.mutationRunners, evaluate }),
  };
  return { faults: rules.flatMap((rule) => check[rule]().map((text) => ({ rule, text }))) };
}
