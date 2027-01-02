/**
 * The tool surface of an MCP server: which procedures are tools.
 *
 * A bundle (for example `@procedures/bundle-mcp`) registers procedures when it is imported.
 * Its `register` entry exports `mcpNamespaces` (the first path segments of the tools) and
 * `mcpExclude` (procedure keys of those namespaces that are not tools). The dev-tools server
 * (`impl-mcp-dev`) and `mcp.serve` build their expose rule from these lists.
 */

import { surfaceRule, type ProcedurePath, type ProcedureRegistry, type ToolSurface } from "@procedures/client";
import { bundleFile, isNotExported, isNotFound } from "./bundle-files.js";
import { jsonText } from "./json.js";
import { log } from "./log.js";
import type { McpToolContentHook } from "./types.js";

/** The tools of a server: the namespaces, less the excluded procedure keys (the core type). */
export type { ToolSurface };

/** The exports of the `register` entry of a bundle that describe its tools. */
export interface BundleSurfaceModule {
  mcpNamespaces?: readonly string[];
  mcpExclude?: readonly string[];
  /**
   * The instructions of the tools of the bundle for the model, for example the tool to read first.
   * The server joins the instructions of its bundles (`mergeInstructions`).
   */
  mcpInstructions?: string;
  /**
   * The content hook of the tools of the bundle: it gives the text blocks of a result, for example
   * the text from web pages in a block of its own. The server joins the hooks of its bundles (`mergeContent`).
   */
  mcpContent?: McpToolContentHook;
}

/**
 * The expose rule of a tool surface: `surfaceRule()` of `@procedures/client`.
 *
 * @deprecated Use `surfaceRule()` of `@procedures/client`, the same function. This name goes away in 0.79.0.
 */
export function exposeRule(surface: ToolSurface): (path: ProcedurePath) => boolean {
  return surfaceRule(surface);
}

/**
 * A list of a bundle, or undefined. Another value is an error. Without the error, a text in
 * place of a list hides nothing, or it gives no surface, and then each procedure is a tool.
 */
export function stringList(value: unknown, name: "mcpNamespaces" | "mcpExclude"): readonly string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    throw new TypeError(`The ${name} of a bundle is a list of texts, and not ${jsonText(value, "compact") ?? String(value)}`);
  }
  return value;
}

/**
 * The union of the surfaces of some bundles. Undefined when no bundle has `mcpNamespaces`: such
 * bundles say nothing about their tools. A value that is not a list of texts is an error.
 */
export function mergeSurfaces(modules: readonly BundleSurfaceModule[]): ToolSurface | undefined {
  let namespaces: Set<string> | undefined;
  const exclude = new Set<string>();
  for (const module of modules) {
    const own = stringList(module.mcpNamespaces, "mcpNamespaces");
    if (own) {
      namespaces ??= new Set();
      for (const namespace of own) namespaces.add(namespace);
    }
    for (const key of stringList(module.mcpExclude, "mcpExclude") ?? []) exclude.add(key);
  }
  return namespaces ? { namespaces: [...namespaces].sort(), exclude: [...exclude].sort() } : undefined;
}

/**
 * This function joins the instructions of some bundles in their order, with a blank line between two.
 * A text that comes two times counts one time. It gives undefined when no bundle has instructions.
 */
export function mergeInstructions(modules: readonly BundleSurfaceModule[]): string | undefined {
  const texts: string[] = [];
  for (const module of modules) {
    const text = typeof module.mcpInstructions === "string" ? module.mcpInstructions.trim() : "";
    if (text !== "" && !texts.includes(text)) texts.push(text);
  }
  return texts.length > 0 ? texts.join("\n\n") : undefined;
}

/**
 * This function joins the content hooks of some bundles into one hook. The hook of a bundle with
 * `mcpNamespaces` gives the content of the tools in these namespaces only. For each result, the first
 * hook that gives content counts. The function gives undefined when no bundle has a hook.
 */
export function mergeContent(modules: readonly BundleSurfaceModule[]): McpToolContentHook | undefined {
  const hooks: { hook: McpToolContentHook; namespaces: ReadonlySet<string> | undefined }[] = [];
  for (const module of modules) {
    if (typeof module.mcpContent !== "function") continue;
    hooks.push({ hook: module.mcpContent, namespaces: Array.isArray(module.mcpNamespaces) ? new Set(module.mcpNamespaces) : undefined });
  }
  if (hooks.length === 0) return undefined;
  return (result) => {
    const namespace = result.tool.procedurePath[0];
    for (const { hook, namespaces } of hooks) {
      if (namespaces !== undefined && (namespace === undefined || !namespaces.has(namespace))) continue;
      const content = hook(result);
      if (content !== undefined) return content;
    }
    return undefined;
  };
}

/** The entries of a bundle that register its procedures, in the order of the search. */
const REGISTER_ENTRIES = ["./register", "./register.js"] as const;

/**
 * The file URL of the register entry of a bundle, found in the `node_modules` folders from `from`
 * upward. The `exports` map of the bundle gives the file: `./register`, else `./register.js`. A
 * bundle without the two entries can have the file `dist/register.js`.
 */
export function resolveBundleRegister(bundle: string, from: string): string {
  return bundleFile(bundle, REGISTER_ENTRIES, from, ["dist/register.js"]);
}

/** This function imports the register entry of a bundle that Node.js finds from this package. */
async function importRegister(bundle: string): Promise<BundleSurfaceModule> {
  try {
    return (await import(`${bundle}/register`)) as BundleSurfaceModule;
  } catch (error) {
    if (!isNotFound(error)) throw error;
    try {
      return (await import(`${bundle}/register.js`)) as BundleSurfaceModule;
    } catch (second) {
      // A package that is not there, or a file that the entry imports: the first error names it
      throw isNotFound(second) && !isNotExported(error) ? error : second;
    }
  }
}

/**
 * This function imports the register entry of each bundle, which registers its procedures, and
 * returns the modules. With `from`, a bundle resolves from that folder (a project), not from
 * this package.
 */
export async function importBundles(bundles: readonly string[], from?: string): Promise<BundleSurfaceModule[]> {
  const modules: BundleSurfaceModule[] = [];
  for (const bundle of bundles) {
    modules.push(from ? ((await import(resolveBundleRegister(bundle, from))) as BundleSurfaceModule) : await importRegister(bundle));
  }
  return modules;
}

/** What a host says of a tool surface that does not fit its procedures. */
export interface SurfaceGaps {
  /** The namespaces without a procedure. */
  readonly namespaces: readonly string[];
  /** The exclude patterns that hide no procedure of the registry. */
  readonly exclude: readonly string[];
}

/** This function finds the namespaces and the exclude patterns of a surface that match no procedure of a registry. */
export function surfaceGaps(surface: ToolSurface, registry: ProcedureRegistry): SurfaceGaps {
  const paths = registry.getAll().map((procedure) => procedure.path);
  const used = new Set(paths.map((path) => path[0]));
  const hides = (pattern: string): boolean => paths.some((path) => path[0] !== undefined && !surfaceRule({ namespaces: [path[0]], exclude: [pattern] })(path));
  return {
    namespaces: surface.namespaces.filter((namespace) => !used.has(namespace)),
    exclude: (surface.exclude ?? []).filter((pattern) => !hides(pattern)),
  };
}

/** This function writes a warning for each part of a surface that matches no procedure: a wrong name hides nothing. */
export function warnOfGaps(gaps: SurfaceGaps): void {
  if (gaps.namespaces.length > 0) log.warn("A namespace of the tools has no procedure", { "mcp.namespaces": gaps.namespaces.join(", ") });
  if (gaps.exclude.length > 0) log.warn("An excluded key matches no procedure, so it hides nothing", { "mcp.exclude": gaps.exclude.join(", ") });
}
