/**
 * The lean MCP server: the bin `procedures-mcp` of this package. It serves the procedures of
 * `MCP_BUNDLES`, and it has no bundle of its own.
 *
 * `@procedures/mcp-dev-tools` depends on its default bundle and on the compiler, so a first start
 * from npm installs some hundreds of packages. An MCP client stops a start that takes too long. This
 * server depends only on the packages of the host, so a package of tools can start it from npm.
 *
 * - An entry of `MCP_BUNDLES` is a bundle package (its `module` entry) or a module file. With no
 *   entry, the server does not start.
 * - The policy is the policy of `createMcpHost()`: strict calls, the time limit, and `readOnly`.
 * - The settings that need more packages belong to `@procedures/mcp-dev-tools`. This server refuses
 *   them at the start. A root of the files that has no effect would open each path.
 * - The server runs under `run()` of `@mark1russell7/service`. The end of the stdio input stops it.
 */

import { createRegistry, ms, seconds, type ProcedureModule } from "@procedures/client";
import { ephemeral, service, type Lifecycle, type RunOptions } from "@mark1russell7/service";
import { createMcpHost, redirectConsoleToStderr, type McpHost, type McpHostFaces } from "./host.js";
import { isModuleFile, loadBundleModule, loadModuleFile, type LoadedModuleExports } from "./module-file.js";
import { parseListing, parseTimeout } from "./server-config.js";
import { mergeContent, mergeInstructions, mergeSurfaces } from "./surface.js";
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

/** The text of `procedures-mcp --help`. */
export const LEAN_SERVER_HELP: string = [
  "procedures-mcp: an MCP server over stdio for the procedures of your bundles.",
  "",
  "Settings, from the environment:",
  "  MCP_BUNDLES          the bundles, with a comma between them: a package with a module entry or the path of a module file",
  "  MCP_LISTING          the form of the tool list",
  "  MCP_READ_ONLY        true: only the procedures that change nothing",
  "  MCP_TOOL_TIMEOUT_MS  the time limit of one call, in milliseconds",
  "  MCP_SERVER_NAME      the name of the server in the handshake",
  "  MCP_SERVER_VERSION   the version of the server in the handshake",
  "  MCP_DEBUG            true: more messages on stderr",
].join("\n");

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
  const on = (name: string): boolean => env[name] === "true" || env[name] === "1";
  return {
    bundles,
    serverName: env["MCP_SERVER_NAME"] ?? "procedures-mcp",
    serverVersion: env["MCP_SERVER_VERSION"] ?? "1.0.0",
    toolTimeoutMs: parseTimeout(env["MCP_TOOL_TIMEOUT_MS"]),
    readOnly: on("MCP_READ_ONLY"),
    debug: on("MCP_DEBUG"),
    ...(listing ? { listing } : {}),
  };
}

/** This function builds the host of the bundles. It starts no face. A test gives its own faces. */
export async function createLeanHost(config: LeanServerConfig, faces: McpHostFaces = { stdio: true }): Promise<McpHost> {
  const loaded: LoadedModuleExports[] = [];
  for (const bundle of config.bundles) loaded.push(isModuleFile(bundle) ? await loadModuleFile(bundle) : await loadBundleModule(bundle));
  // In one createRegistry() call, the first module of a name counts: the host modules replace the modules of the bundles
  const modules: ProcedureModule[] = [...loaded.flatMap((exports) => exports.mcpHostModules ?? []), ...loaded.map((exports) => exports.default)];
  const surface = mergeSurfaces(loaded);
  const instructions = mergeInstructions(loaded);
  const content = mergeContent(loaded);
  return createMcpHost({
    registry: createRegistry(...modules),
    ...(surface ? { surface } : {}),
    readOnly: config.readOnly,
    policy: { strictCalls: true, timeout: ms(config.toolTimeoutMs) },
    name: config.serverName,
    version: config.serverVersion,
    ...(instructions !== undefined ? { instructions } : {}),
    ...(content !== undefined ? { content } : {}),
    ...(config.listing ? { listing: config.listing } : {}),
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
  if (!ephemeral.readiness) svc.readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 });
  if (!ephemeral.liveness) svc.liveness({ type: "window", failAfter: seconds(45) });
  if (!ephemeral.startup) svc.startup(seconds(30));
  return { host, life: await svc.run(run) };
}
