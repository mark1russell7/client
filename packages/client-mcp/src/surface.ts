/**
 * The tool surface of an MCP server: which procedures are tools.
 *
 * A bundle (for example `@procedures/bundle-mcp`) registers procedures when it is imported.
 * Its `register.js` exports `mcpNamespaces` (the first path segments of the tools) and
 * `mcpExclude` (procedure keys of those namespaces that are not tools). The dev-tools server
 * (`impl-mcp-dev`) and `mcp.serve` build their expose rule from these lists.
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { surfaceRule, type ProcedurePath, type ToolSurface } from "@procedures/client";
import type { McpToolContentHook } from "./types.js";

/** The tools of a server: the namespaces, less the excluded procedure keys (the core type). */
export type { ToolSurface };

/** The exports of a bundle's `register.js` that describe its tools. */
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

/** The expose rule of a tool surface: `surfaceRule()` of the core host policy (roadmap 2.3). */
export function exposeRule(surface: ToolSurface): (path: ProcedurePath) => boolean {
  return surfaceRule(surface);
}

/**
 * This function checks the lists of the tools of a bundle and throws for a value that is not a list of texts. The argument
 * `from` names the bundle in the error. A wrong list that the host ignores can open each procedure of the registry.
 */
export function checkSurfaceLists(module: BundleSurfaceModule, from: string = "a bundle"): void {
  for (const name of ["mcpNamespaces", "mcpExclude"] as const) {
    const value: unknown = module[name];
    if (value === undefined) continue;
    if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) throw new TypeError(`${name} of ${from} must be a list of texts`);
  }
}

/**
 * The union of the surfaces of some bundles. Undefined when no bundle has `mcpNamespaces`: such
 * bundles say nothing about their tools. A list with a wrong type is an error.
 */
export function mergeSurfaces(modules: readonly BundleSurfaceModule[]): ToolSurface | undefined {
  let namespaces: Set<string> | undefined;
  const exclude = new Set<string>();
  for (const module of modules) {
    checkSurfaceLists(module);
    if (module.mcpNamespaces !== undefined) {
      namespaces ??= new Set();
      for (const namespace of module.mcpNamespaces) namespaces.add(namespace);
    }
    for (const key of module.mcpExclude ?? []) exclude.add(key);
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

/**
 * The file URL of a bundle's `register.js`, found in the `node_modules` folders from `from`
 * upward. The bundle's `exports` map gives the file. (`require.resolve` cannot do it: a bundle
 * exports `register.js` for `import` only.)
 */
export function resolveBundleRegister(bundle: string, from: string): string {
  let dir = resolve(from);
  for (;;) {
    const folder = join(dir, "node_modules", ...bundle.split("/"));
    const manifestPath = join(folder, "package.json");
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { exports?: Record<string, unknown> };
      const entry = manifest.exports?.["./register.js"];
      const target =
        typeof entry === "string"
          ? entry
          : ((entry as { import?: string; default?: string } | undefined)?.import ??
            (entry as { default?: string } | undefined)?.default ??
            "./dist/register.js");
      return pathToFileURL(join(folder, target)).href;
    }
    const parent = dirname(dir);
    if (parent === dir) throw new Error(`Cannot find ${bundle} from ${from}`);
    dir = parent;
  }
}

/**
 * This function imports the `register.js` of each bundle, which registers its procedures, and
 * returns the modules. With `from`, a bundle resolves from that folder (a project), not from
 * this package.
 */
export async function importBundles(bundles: readonly string[], from?: string): Promise<BundleSurfaceModule[]> {
  const modules: BundleSurfaceModule[] = [];
  for (const bundle of bundles) {
    const target = from ? resolveBundleRegister(bundle, from) : `${bundle}/register.js`;
    modules.push((await import(target)) as BundleSurfaceModule);
  }
  return modules;
}
