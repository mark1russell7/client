/** The tools of a transport: their names, and the list that follows a registry. */

import type { ProcedureRegistry } from "@procedures/client";
import { proceduresToMcpTools, type McpTool, type McpToolFilter } from "@procedures/mcp";

/**
 * The tools with the names of a `toolName` function. Without the function, the tools keep the
 * default names.
 */
export function namedTools(tools: readonly McpTool[], toolName?: ((path: readonly string[]) => string) | undefined): McpTool[] {
  return toolName ? tools.map((tool) => ({ ...tool, name: toolName(tool.procedurePath) })) : [...tools];
}

/** A function that gets a tool name and the paths of its procedures. */
export type ToolNameReport = (name: string, paths: readonly (readonly string[])[]) => void;

/**
 * The tools whose name no other tool has (CLI-28). A join of the segments can give two
 * procedures one name, for example `["a_b", "c"]` and `["a", "b_c"]` with `path.join("_")`. Then
 * the function leaves out the two tools, so a call does not reach the wrong procedure.
 * `onCollision` gets each such name and the paths of its procedures.
 */
export function distinctTools(tools: readonly McpTool[], onCollision?: ToolNameReport | undefined): McpTool[] {
  const byName = new Map<string, McpTool[]>();
  for (const tool of tools) {
    const named = byName.get(tool.name);
    if (named) named.push(tool);
    else byName.set(tool.name, [tool]);
  }
  const result: McpTool[] = [];
  for (const [name, named] of byName) {
    if (named.length === 1) result.push(named[0]!);
    else onCollision?.(name, named.map((tool) => tool.procedurePath));
  }
  return result;
}

/** What a tool list needs besides its registry. */
export interface ToolListOptions {
  readonly toolFilter?: McpToolFilter | undefined;
  readonly toolName?: ((path: readonly string[]) => string) | undefined;
  /** The names that the transport answers itself. A tool with such a name stays in the list, and `onReserved` gets it. */
  readonly reserved?: ReadonlySet<string> | undefined;
  /** This function gets each new name of two or more procedures, one time. */
  readonly onCollision: ToolNameReport;
  /** This function gets each new tool with a name of `reserved`, one time. */
  readonly onReserved?: ToolNameReport | undefined;
}

/**
 * The tools of a registry by their names. A change of the registry only marks the list as old
 * (`invalidate`), and the next read makes it again. Thus a burst of registrations makes it one time.
 */
export class ToolList {
  private tools: ReadonlyMap<string, McpTool> = new Map();
  private old = false;
  /** The names that the list reported already: a name that stays wrong gives one report. */
  private reported: ReadonlySet<string> = new Set();

  private readonly registry: ProcedureRegistry;
  private readonly options: ToolListOptions;

  constructor(registry: ProcedureRegistry, options: ToolListOptions) {
    this.registry = registry;
    this.options = options;
  }

  /** This method marks the list as old. */
  invalidate(): void {
    this.old = true;
  }

  /** The tools by their names. */
  current(): ReadonlyMap<string, McpTool> {
    if (!this.old) return this.tools;
    this.old = false;
    const reported = new Set<string>();
    const once =
      (report: ToolNameReport | undefined): ToolNameReport =>
      (name, paths) => {
        reported.add(name);
        if (!this.reported.has(name)) report?.(name, paths);
      };
    const tools = new Map<string, McpTool>();
    const onReserved = once(this.options.onReserved);
    const named = namedTools(proceduresToMcpTools(this.registry.getAll(), this.options.toolFilter), this.options.toolName);
    for (const tool of distinctTools(named, once(this.options.onCollision))) {
      tools.set(tool.name, tool);
      if (this.options.reserved?.has(tool.name)) onReserved(tool.name, [tool.procedurePath]);
    }
    this.reported = reported;
    this.tools = tools;
    return tools;
  }

  /** The tool names and descriptions: a change of this text is a change of the tool list. */
  signature(): string {
    const entries = Array.from(this.current().values(), (tool) => [tool.name, tool.description ?? ""]);
    return JSON.stringify(entries.sort((a, b) => (a[0]! < b[0]! ? -1 : a[0]! > b[0]! ? 1 : 0)));
  }
}
