/**
 * The parity gate of the workflow builder: each operation of the builder on a document is a procedure and a tool of the
 * dev-tools MCP server.
 *
 * The list of the operations is data: `workflow.create`, one entry for each operation of the table `OPERATIONS` of
 * `@mark1russell7/workflow`, `workflow.outputChoices` and `workflow.check`. `createWorkflowProcedures()` of `@procedures/workflow` gives one
 * procedure for each entry, so this test reads the list from it and keeps no second copy.
 *
 * For each entry, the gate asks for:
 * 1. a procedure in the registry of the bundle, with a handler;
 * 2. a tool of the surface of the bundle (`mcpNamespaces` less `mcpExclude`);
 * 3. a line in `tools.snapshot.txt` and in `effects.snapshot.txt`, and a schema in `schemas.snapshot.json`.
 *
 * `tools.test.ts` compares these files with the tools of the real server. Thus a new operation of the table does not
 * ship without its tool: this gate fails until the snapshots list it.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PROCEDURE_REGISTRY, pathToKey } from "@procedures/client";
import { exposeRule, mergeSurfaces } from "@procedures/mcp-server";
import { createWorkflowProcedures, type WorkflowHostOptions } from "@procedures/workflow";
import * as bundle from "@procedures/bundle-mcp/register.js";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The lines of a snapshot file. */
function lines(file: string): string[] {
  return readFileSync(join(packageDir, file), "utf8").trim().split(/\r?\n/);
}

/** The pinned facts of the tools of the server. */
interface Pins {
  readonly tools: ReadonlySet<string>;
  readonly effects: ReadonlySet<string>;
  readonly schemas: ReadonlySet<string>;
}

function pins(): Pins {
  return {
    tools: new Set(lines("tools.snapshot.txt")),
    effects: new Set(lines("effects.snapshot.txt").map((line) => line.slice(0, line.indexOf(":")))),
    schemas: new Set(Object.keys(JSON.parse(readFileSync(join(packageDir, "schemas.snapshot.json"), "utf8")) as Record<string, unknown>)),
  };
}

/** The keys of the operations of the builder: one for each procedure of `@procedures/workflow`. */
function operationKeys(options: WorkflowHostOptions = {}): string[] {
  return createWorkflowProcedures(options).map((procedure) => pathToKey(procedure.path));
}

/** Each gap of the parity: an operation with no procedure, no tool or no pin. An empty list is a pass. */
function parityGaps(keys: readonly string[], facts: Pins): string[] {
  const expose = exposeRule(mergeSurfaces([bundle])!);
  const gaps: string[] = [];
  for (const key of keys) {
    const path = key.split(".");
    if (!PROCEDURE_REGISTRY.get(path)?.handler) gaps.push(`${key}: no procedure in the registry of the bundle`);
    if (!expose(path)) gaps.push(`${key}: not a tool of the bundle (mcpNamespaces less mcpExclude)`);
    if (!facts.tools.has(key)) gaps.push(`${key}: not in tools.snapshot.txt`);
    if (!facts.effects.has(key)) gaps.push(`${key}: not in effects.snapshot.txt`);
    if (!facts.schemas.has(key)) gaps.push(`${key}: not in schemas.snapshot.json`);
  }
  return gaps;
}

describe("the parity of the workflow builder and the MCP tools", () => {
  it("lists the operations of the builder: create, each entry of OPERATIONS, and check", () => {
    const keys = operationKeys();
    expect(keys[0]).toBe("workflow.create");
    expect(keys.at(-1)).toBe("workflow.check");
    // The operations that the item names: add a job, edit a step, add an edge (a need)
    expect(keys).toEqual(expect.arrayContaining(["workflow.addJob", "workflow.set", "workflow.addStep", "workflow.setNeed"]));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("gives each operation of the builder its procedure, its tool and its pins", () => {
    expect(parityGaps(operationKeys(), pins())).toEqual([]);
  });

  it("keeps the workflow tools of the snapshot equal to the operations", () => {
    const pinned = [...pins().tools].filter((key) => key.startsWith("workflow."));
    expect(pinned.sort()).toEqual(operationKeys().sort());
  });

  it("fails for a new operation of the table with no tool", () => {
    const spec = { summary: "This operation is new.", input: { type: "object", properties: {}, additionalProperties: false }, apply: (doc: unknown) => ({ ok: true as const, doc }) };
    const keys = operationKeys({ operations: { addJob: spec, newOperation: spec } });
    expect(parityGaps(keys, pins())).toEqual([
      "workflow.newOperation: no procedure in the registry of the bundle",
      "workflow.newOperation: not in tools.snapshot.txt",
      "workflow.newOperation: not in effects.snapshot.txt",
      "workflow.newOperation: not in schemas.snapshot.json",
    ]);
  });
});
