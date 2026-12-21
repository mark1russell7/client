/**
 * bundle-mcp/pnpm - the pnpm tools alone, for a session that needs only the dependencies of a project
 *
 * The full bundle gives about 123 tools, and its server holds the modules of docker, mongo, sqlite,
 * vitest and the other namespaces in memory. A session that installs and adds packages needs none
 * of them. This bundle has the pnpm module (and the shell module that it requires) and no other.
 * Its tools are the same six as the full bundle: `pnpm.install`, `pnpm.add`, `pnpm.remove`,
 * `pnpm.list`, `pnpm.why` and `pnpm.outdated`. The exclusions are the same list (`pnpm-exclude.ts`).
 *
 * Start the server with `MCP_BUNDLES=@procedures/bundle-mcp/pnpm`. `MCP_PNPM_LEASE` works as with
 * the full bundle, and the host refuses `global: true` in both. The README of the package
 * gives the memory of the two servers at start.
 *
 * This file has no side effects. `register.ts` registers the same modules in the global registry.
 */

import { definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import pnpmModule from "@procedures/pnpm/module";
import { pnpmExclude } from "../pnpm-exclude.js";

/** The modules of the bundle, for `createRegistry()`. The pnpm module brings the shell module with it. */
export const bundlePnpmModules: readonly ProcedureModule[] = [pnpmModule];

const bundlePnpmPackage: PackageDefinition = definePackage("@procedures/bundle-mcp-pnpm", [], bundlePnpmModules);

/** The bundle as one module: no procedures of its own, and the pnpm module as a requirement. */
export const bundlePnpmModule: ProcedureModule = bundlePnpmPackage.module;

export default bundlePnpmModule;

/** The namespaces of the tools of this bundle: only `pnpm`. */
export const mcpNamespaces: readonly string[] = ["pnpm"];

/** The procedures of `pnpm` that are not tools: the same list as the full bundle. */
export const mcpExclude: readonly string[] = pnpmExclude;

/**
 * This function registers the procedures of the bundle in a registry. The default is the global
 * registry. Importing this file registers nothing: the `./register` entry starts this function.
 */
export const registerBundlePnpmProcedures: PackageDefinition["register"] = bundlePnpmPackage.register;
