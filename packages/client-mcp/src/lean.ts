/**
 * The lean MCP server: the bin `procedures-mcp` of this package. It serves the procedures of
 * `MCP_BUNDLES`, and it has no bundle of its own.
 *
 * `@procedures/mcp-dev-tools` depends on its default bundle and on the compiler, so a first start
 * from npm installs some hundreds of packages. An MCP client stops a start that takes too long. This
 * package has no dependency, so npx installs only it and the packages of the tools.
 *
 * - An entry of `MCP_BUNDLES` is a bundle package (its `module` entry) or a module file. With no
 *   entry, the server does not start.
 * - The policy is the policy of `createMcpHost()`: strict calls, the time limit, and `readOnly`.
 * - The settings that need more packages belong to `@procedures/mcp-dev-tools`. This server refuses
 *   them at the start. A root of the files that has no effect would open each path.
 * - The server runs under `run()` of `@mark1russell7/service`. The end of the stdio input stops it.
 */

import { createRegistry, ms, type ProcedureModule } from "@procedures/client";
import { ephemeral, service, type Lifecycle, type RunOptions } from "@mark1russell7/service";
import { createMcpHost, redirectConsoleToStderr, type McpHost, type McpHostFaces } from "./host.js";
import { isModuleFile, loadBundleModule, loadModuleFile, type LoadedModuleExports } from "./module-file.js";
import { DEFAULT_LEAN_NAME, DEFAULT_SERVER_VERSION, parseListing, textSetting, timeoutSetting } from "./server-config.js";
import { mergeContent, mergeInstructions, mergeSurfaces, surfaceGaps, warnOfGaps } from "./surface.js";
import type { McpToolListing } from "./transport/search-listing.js";

/** The configuration of the lean server. */
export interface LeanServerConfig {
  /** The bundle packages and the module files, one or more. */
  readonly bundles: readonly string[];
  /** The name of the server in the MCP handshake. */
  readonly serverName: string;
  /** The version of the server in the MCP handshake. */
  readonly serverVersion: string;
  /** The time limit of each tool call, in milliseconds. 0: no limit. */
  readonly toolTimeoutMs: number;
  /** True: the tools are only the procedures that change nothing. */
  readonly readOnly: boolean;
  /** How the server lists its tools. The default is each tool. */
  readonly listing?: McpToolListing | undefined;
  /** True: debug lines go to stderr. */
  readonly debug: boolean;
}

/** The settings of `@procedures/mcp-dev-tools` that this server does not have. */
export const FULL_SERVER_SETTINGS = [
  "MCP_FS_ROOT",
  "MCP_PEERS",
  "MCP_PNPM_LEASE",
  "MCP_PROGRAM_CHECK",
  "MCP_HTTP_PORT",
  "MCP_HTTP_HOST",
  "MCP_HTTP_TOKEN",
  "MCP_HTTP_MAX_SESSIONS",
] as const;

/** This function reads the configuration from the environment. A wrong or a missing value is an error. */
export function leanConfig(env: Readonly<Record<string, string | undefined>> = process.env): LeanServerConfig {
  const refused = FULL_SERVER_SETTINGS.filter((name) => env[name] !== undefined);
  if (refused.length > 0) {
    throw new Error(`procedures-mcp does not have ${refused.join(", ")}: start @procedures/mcp-dev-tools for it, or unset it`);
  }
  const bundles = (env["MCP_BUNDLES"] ?? "").split(",").map((bundle) => bundle.trim()).filter(Boolean);
  if (bundles.length === 0) {
    throw new Error("MCP_BUNDLES names no bundle: give a package with a module entry or the path of a module file, for example MCP_BUNDLES=./tools.mjs");
  }
  const listing = parseListing(env["MCP_LISTING"]);
  const on = (name: string): boolean => ["true", "1"].includes(textSetting(env[name], ""));
  return {
    bundles,
    serverName: textSetting(env["MCP_SERVER_NAME"], DEFAULT_LEAN_NAME),
    serverVersion: textSetting(env["MCP_SERVER_VERSION"], DEFAULT_SERVER_VERSION),
    toolTimeoutMs: timeoutSetting(env["MCP_TOOL_TIMEOUT_MS"]),
    readOnly: on("MCP_READ_ONLY"),
    debug: on("MCP_DEBUG"),
    ...(listing ? { listing } : {}),
  };
}

/** The time limit of the load of one bundle, in milliseconds. */
const BUNDLE_LOAD_LIMIT_MS = 30_000;

/** This function loads one bundle. A load that does not end is an error with the name of the bundle, and not a silent start. */
async function loadWithin(bundle: string, limitMs: number): Promise<LoadedModuleExports> {
  const late = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    late.reject(new Error(`MCP_BUNDLES: the bundle ${bundle} did not finish its load in ${String(limitMs / 1000)} s`));
  }, limitMs);
  try {
    return await Promise.race([isModuleFile(bundle) ? loadModuleFile(bundle) : loadBundleModule(bundle), late.promise]);
  } finally {
    clearTimeout(timer);
  }
}

/** This function builds the host of the bundles. It starts no face. A test gives its own faces and load limit. */
export async function createLeanHost(config: LeanServerConfig, faces: McpHostFaces = { stdio: true }, loadLimitMs: number = BUNDLE_LOAD_LIMIT_MS): Promise<McpHost> {
  const loaded: LoadedModuleExports[] = [];
  for (const bundle of config.bundles) loaded.push(await loadWithin(bundle, loadLimitMs));
  // In one createRegistry() call, the first module of a name counts: the host modules replace the modules of the bundles
  const modules: ProcedureModule[] = [...loaded.flatMap((exports) => exports.mcpHostModules ?? []), ...loaded.map((exports) => exports.default)];
  const surface = mergeSurfaces(loaded);
  const instructions = mergeInstructions(loaded);
  const content = mergeContent(loaded);
  const registry = createRegistry(...modules);
  if (surface) warnOfGaps(surfaceGaps(surface, registry));
  return createMcpHost({
    registry,
    ...(surface ? { surface } : {}),
    readOnly: config.readOnly,
    policy: { strictCalls: true, timeout: ms(config.toolTimeoutMs) },
    name: config.serverName,
    version: config.serverVersion,
    ...(instructions !== undefined ? { instructions } : {}),
    ...(content !== undefined ? { content } : {}),
    ...(config.listing ? { listing: config.listing } : {}),
    // A long tool of a module file runs as an MCP task, as on its own server
    tasks: { normalCalls: true },
    debug: config.debug,
    faces,
  });
}

/** A lean server that runs: its host and its lifecycle. `life.done` resolves with the exit code. */
export interface RunningLeanServer {
  readonly host: McpHost;
  readonly life: Lifecycle;
}

/** This function runs the lean server over stdio. The runner owns the signals, the staged stop and the exit. */
export async function runLeanServer(config: LeanServerConfig = leanConfig(), run?: RunOptions, faces?: McpHostFaces): Promise<RunningLeanServer> {
  // stdout carries the protocol, also while a bundle loads
  redirectConsoleToStderr();
  const host = await createLeanHost(config, faces);
  const svc = host.declare(service("procedures-mcp").profile(ephemeral));
  return { host, life: await svc.run(run) };
}
