/**
 * mcp.list-tools Procedure
 *
 * List available MCP tools from the procedure registry.
 */

import * as z from "zod";
import { defineProcedure, PROCEDURE_REGISTRY, REGISTRY_READ_EFFECTS, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { proceduresToMcpTools, type McpToolFilter } from "@procedures/mcp";

const McpListToolsInputSchema = z.object({
  /** Only include procedures with these tags */
  includeTags: z.array(z.string()).optional().describe("Only include procedures with these tags"),
  /** Exclude procedures with these tags */
  excludeTags: z.array(z.string()).optional().describe("Exclude procedures with these tags"),
  /** Exclude internal procedures (default: true) */
  excludeInternal: z.boolean().default(true).describe("Exclude internal procedures (default: true)"),
  /** Only include procedures under this path prefix */
  pathPrefix: z.array(z.string()).optional().describe("Only include procedures under this path prefix"),
});

type McpListToolsInput = z.infer<typeof McpListToolsInputSchema>;

const McpToolInfoSchema = z.object({
  /** The key of the procedure. A host with `toolName` or with the search listing gives the tool another name. */
  name: z.string().describe("The key of the procedure, the default name of its tool. A host can give the tool another name."),
  description: z.string().optional().describe("What the tool does"),
  path: z.array(z.string()).describe("The path of the procedure"),
  streaming: z.boolean().optional().describe("True: the tool gives a stream"),
  tags: z.array(z.string()).optional().describe("The tags of the procedure"),
});

const McpListToolsOutputSchema = z.object({
  tools: z.array(McpToolInfoSchema).describe("The procedures that the caller can use as tools"),
  count: z.number().int().min(0).describe("The count of the tools"),
});

type McpToolInfo = z.infer<typeof McpToolInfoSchema>;
type McpListToolsOutput = z.infer<typeof McpListToolsOutputSchema>;

export const mcpListToolsProcedure: AnyProcedure = defineProcedure({
  path: ["mcp", "list-tools"],
  input: McpListToolsInputSchema,
  output: McpListToolsOutputSchema,
  metadata: {
    description: "List available MCP tools from the procedure registry",
    tags: ["mcp", "introspection"],
    effects: REGISTRY_READ_EFFECTS,
  },
  handler: async (input: McpListToolsInput, ctx?: ProcedureContext): Promise<McpListToolsOutput> => {
    // Build filter, only adding defined values
    const filter: McpToolFilter = {
      excludeInternal: input.excludeInternal,
    };
    if (input.includeTags !== undefined) {
      filter.includeTags = input.includeTags;
    }
    if (input.excludeTags !== undefined) {
      filter.excludeTags = input.excludeTags;
    }
    if (input.pathPrefix !== undefined) {
      filter.pathPrefix = input.pathPrefix;
    }

    // The registry of the caller: a host with its own registry lists its own tools
    // Only the procedures that the host exposes (roadmap R17)
    const procedures = (ctx?.registry ?? PROCEDURE_REGISTRY).getAll().filter((procedure) => !ctx?.expose || ctx.expose(procedure.path));
    const mcpTools = proceduresToMcpTools(procedures, filter);

    const tools: McpToolInfo[] = mcpTools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      path: tool.procedurePath,
      streaming: tool.streaming,
      tags: tool.tags,
    }));

    return {
      tools,
      count: tools.length,
    };
  },
});
