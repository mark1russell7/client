/**
 * gh.workflow.faults procedure
 *
 * The faults of a workflow file that cost runner minutes, or that let a gate pass by skip. It reads the text only.
 */

import type { GhWorkflowFaultsInput, GhWorkflowFaultsOutput, GhWorkflowRule } from "../../../types.js";
import { lockFilterFaults, paidRunFaults, pathFilterFaults } from "../../../workflow-rules.js";

/** The rules of a call that names none. The two other rules are for a gate with known files, and for a private repository. */
const DEFAULT_RULES: readonly GhWorkflowRule[] = ["lock"];

/** This function gives the faults of a workflow text against the rules of the input. The YAML parser loads at the first call. */
export async function ghWorkflowFaults(input: GhWorkflowFaultsInput): Promise<GhWorkflowFaultsOutput> {
  const { parseYaml } = await import("@procedures/json/yaml");
  const parse = (text: string): unknown => parseYaml(text);
  const check: Record<GhWorkflowRule, () => string[]> = {
    path: () => pathFilterFaults(input.text, input.paths ?? [], parse),
    lock: () => lockFilterFaults(input.text, parse, input.lock),
    paid: () => paidRunFaults(input.text, parse, { offInputs: input.offInputs, mutationRunners: input.mutationRunners }),
  };
  const rules = [...new Set(input.rules ?? DEFAULT_RULES)];
  return { faults: rules.flatMap((rule) => check[rule]().map((text) => ({ rule, text }))) };
}
