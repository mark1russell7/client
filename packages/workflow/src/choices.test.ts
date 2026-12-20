/**
 * The gate of `workflow.outputChoices`: it gives the list of `outputChoices` of `@mark1russell7/workflow`, with the
 * catalog of the call, and `workflow.takeOutput` takes each label that it gives.
 */

import { describe, expect, it } from "vitest";
import { outputChoices, type OutputChoice } from "@mark1russell7/workflow";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { CATALOG, CHOICES_AT, DOC, stepsAt } from "../test/fixtures.js";
import { createWorkflowModule } from "./module.js";
import type { WorkflowChoicesOutput } from "./types.js";

const registry = createRegistry(createWorkflowModule({ catalog: CATALOG }));
const call = async <T>(name: string, input: unknown): Promise<T> => (await outputValue(await invokePath(["workflow", name], input, { registry }))) as T;

describe("workflow.outputChoices", () => {
  it("gives the choices of the home, with each field of each choice", async () => {
    const direct = outputChoices(DOC, CHOICES_AT, CATALOG);
    // The document gives a typed value of a step of another job, with the two edits that bring it into scope
    expect(direct.map((choice) => [choice.label, choice.type?.kind, choice.edits.map((edit) => edit.kind)])).toContainEqual(["needs.main.outputs.folder", "text", ["output", "need"]]);
    const { choices } = await call<WorkflowChoicesOutput>("outputChoices", { doc: DOC, at: CHOICES_AT });
    expect(choices).toEqual(direct);
    expect(JSON.stringify(choices)).toBe(JSON.stringify(direct));
  });

  it("gives labels that takeOutput takes", async () => {
    const { choices } = await call<{ readonly choices: readonly OutputChoice[] }>("outputChoices", { doc: DOC, at: CHOICES_AT });
    expect(choices.length).toBeGreaterThan(0);
    for (const { label } of choices) expect(await call("takeOutput", { doc: DOC, at: CHOICES_AT, label }), label).toMatchObject({ ok: true });
  });

  it("gives no choice at a path with no value of another job, and refuses a bad input", async () => {
    expect(await call("outputChoices", { doc: DOC, at: ["value", "name"] })).toEqual({ choices: [] });
    expect(await call("outputChoices", { doc: {}, at: stepsAt("test") })).toEqual({ choices: [] });
    await expect(call("outputChoices", { doc: 3, at: CHOICES_AT })).rejects.toThrow();
    await expect(call("outputChoices", { doc: DOC })).rejects.toThrow();
    await expect(call("outputChoices", { doc: DOC, at: "value" })).rejects.toThrow();
    await expect(call("outputChoices", { doc: DOC, at: CHOICES_AT, label: "x" })).rejects.toThrow();
  });
});
