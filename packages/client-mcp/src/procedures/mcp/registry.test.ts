/** `mcp.list-tools` and `mcp.serve` use the registry of the caller, not the global registry. */

import { describe, it, expect } from "vitest";
import {
  PROCEDURE_REGISTRY,
  ProcedureRegistry,
  defineProcedure,
  invokePath,
  outputValue,
  type AnyProcedure,
} from "@procedures/client";
import * as z from "zod";
import { mcpListToolsProcedure } from "./list-tools.js";
import { prepareServe } from "./serve.js";

const own = defineProcedure({
  path: ["own", "thing"],
  input: z.object({}),
  output: z.string(),
  metadata: { description: "Only in the host's registry", effects: { reads: [], writes: [] } },
  handler: () => "thing",
}) as AnyProcedure;

describe("the MCP procedures of a host with its own registry", () => {
  it("mcp.list-tools lists the tools of the caller's registry", async () => {
    const registry = new ProcedureRegistry();
    registry.register(mcpListToolsProcedure);
    registry.register(own);
    expect(PROCEDURE_REGISTRY.has(["own", "thing"])).toBe(false);
    const path = ["mcp", "list-tools"];
    const result = (await outputValue(await invokePath(path, {}, { registry }), path)) as { tools: Array<{ path: string[] }>; count: number };
    expect(result.tools.map((tool) => tool.path.join("."))).toContain("own.thing");
    expect(result.count).toBe(result.tools.length);
  });

  it("mcp.list-tools has an output schema, which says that a name is the key of the procedure", () => {
    const schema = z.toJSONSchema(mcpListToolsProcedure.output as z.ZodType) as unknown as { required: string[]; properties: { tools: { items: { properties: Record<string, { description: string }> } } } };
    expect(schema.required).toEqual(["tools", "count"]);
    expect(schema.properties.tools.items.properties["name"]?.description).toMatch(/^The key of the procedure/);
  });

  it("prepareServe serves the registry that it gets", async () => {
    const registry = new ProcedureRegistry();
    registry.register(own);
    const { server, expose } = await prepareServe({ namespaces: ["own"] }, process.cwd(), registry);
    expect(server.getRegistry()).toBe(registry);
    expect(expose(["own", "thing"])).toBe(true);
  });
});
