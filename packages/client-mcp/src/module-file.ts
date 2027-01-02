/**
 * The entries of `MCP_BUNDLES` that are module files, and the module of one bundle package.
 *
 * A module entry has a default export: a `ProcedureModule`. It can also have the exports of
 * `BundleSurfaceModule`: the namespaces of its tools, its instructions and its content hook. To load
 * an entry registers nothing.
 */

import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { errorMessage } from "@mark1russell7/text";
import type { ProcedureModule } from "@procedures/client";
import { BundleFileError, bundleFile, isNotFound } from "./bundle-files.js";
import { stringList, type BundleSurfaceModule } from "./surface.js";

/** The exports of a bundle's `module` entry: its module and the lists of its tools. */
export interface BundleModuleExports extends BundleSurfaceModule {
  default?: ProcedureModule;
  /**
   * The modules that the host gives to `createRegistry()` before the bundles, for example a module
   * with the host policy of `@procedures/http`. They replace the modules of the bundles with their names.
   */
  mcpHostModules?: readonly ProcedureModule[];
}

/** The exports of an entry that has a module. */
export type LoadedModuleExports = BundleModuleExports & { default: ProcedureModule };

/**
 * This function tells if an entry of `MCP_BUNDLES` names a module file. A module file is a `file:`
 * URL, an absolute path, or a path that starts with `./` or `../`. Each other entry names a bundle package.
 */
export function isModuleFile(bundle: string): boolean {
  return bundle.startsWith("file:") || isAbsolute(bundle) || /^\.\.?[\\/]/.test(bundle);
}

/** This function gives the URL of a module file. A relative path starts from `cwd`. */
export function moduleFileUrl(bundle: string, cwd: string = process.cwd()): string {
  return bundle.startsWith("file:") ? bundle : pathToFileURL(resolve(cwd, bundle)).href;
}

/** The first segment of each path of the own procedures of a module, not of its `requires`. */
export function namespacesOf(module: ProcedureModule): string[] {
  return [...new Set(module.procedures.map((procedure) => procedure.path[0]).filter((name): name is string => name !== undefined))].sort();
}

/**
 * The exports with a module. Without `mcpNamespaces`, the tools are the namespaces of the own
 * procedures. A list of tools with a wrong type is an error that names the entry.
 */
function withModule(exports: BundleModuleExports, entry: string): LoadedModuleExports {
  const module = exports.default;
  if (typeof module !== "object" || module === null || !Array.isArray(module.procedures)) {
    throw new Error(`MCP_BUNDLES: ${entry} has no default export with a list of procedures`);
  }
  try {
    stringList(exports.mcpExclude, "mcpExclude");
    return { ...exports, default: module, mcpNamespaces: stringList(exports.mcpNamespaces, "mcpNamespaces") ?? namespacesOf(module) };
  } catch (error) {
    throw new TypeError(`MCP_BUNDLES: ${entry}: ${errorMessage(error)}`, { cause: error });
  }
}

/**
 * This function loads a module file of `MCP_BUNDLES`: a file outside this package, for example
 * the module of the tools of another repository. Its default export is the module. Its
 * `mcpNamespaces` give its tools. Without them, its tools are the namespaces of its own
 * procedures, so the modules in its `requires` add no tool. A file that does not load is an error.
 */
export async function loadModuleFile(bundle: string, cwd: string = process.cwd()): Promise<LoadedModuleExports> {
  let exports: BundleModuleExports;
  try {
    exports = (await import(moduleFileUrl(bundle, cwd))) as BundleModuleExports;
  } catch (error) {
    throw new Error(`MCP_BUNDLES: the module file ${bundle} did not load: ${errorMessage(error)}`, { cause: error });
  }
  return withModule(exports, `the module file ${bundle}`);
}

/** The name of this package. As a bundle, it gives its own module, also when nothing else is installed. */
const OWN_PACKAGE = "@procedures/mcp-server";

/** The file of the `module` entry of a bundle in the packages of `cwd`, after an import that did not find it. */
function moduleEntryFile(bundle: string, cwd: string, error: unknown): string {
  try {
    return bundleFile(bundle, ["./module"], cwd);
  } catch (second) {
    // A package with no such entry has its own message. For a package that is not there, the first error names the entry
    if (second instanceof BundleFileError && second.found) throw new BundleFileError(second.message, true, { cause: error });
    throw error;
  }
}

/**
 * This function loads the `module` entry of a bundle package. The import starts from this package:
 * `npx -p` puts the bundle next to it. A bundle that is not there comes from the packages of `cwd`,
 * the project that starts the server. A bundle that does not load is an error.
 */
export async function loadBundleModule(bundle: string, cwd: string = process.cwd()): Promise<LoadedModuleExports> {
  if (bundle === OWN_PACKAGE) return withModule(await import("./module.js"), `the bundle ${bundle}`);
  const entry = `${bundle}/module`;
  let exports: BundleModuleExports;
  try {
    exports = await import(entry).catch(async (error: unknown) => {
      if (!isNotFound(error)) throw error;
      return (await import(moduleEntryFile(bundle, cwd, error))) as BundleModuleExports;
    }) as BundleModuleExports;
  } catch (error) {
    throw new Error(`MCP_BUNDLES: the bundle ${bundle} did not load its module entry: ${errorMessage(error)}`, { cause: error });
  }
  return withModule(exports, `the bundle ${bundle}`);
}
