/**
 * The dev-tools MCP host: its registry, its policy and its server (roadmap 2.3, 3.1).
 *
 * The host builds a registry of its own from the modules of its bundles (`<bundle>/module`), not
 * from the global registry. Its policy comes from `hostPolicy()` of the core:
 * - only the tool surface of the bundles is exposed (`mcpNamespaces` less `mcpExclude`);
 * - `strictCalls`: a procedure of code that declares no nested calls calls only tools;
 * - each tool call has a time limit;
 * - a call of a `pnpm` procedure with `global: true` is refused (`no-global.ts`), at each depth.
 *
 * `server.ts` (the file in the MCP configuration of Claude Code) and `mark mcp` both run the
 * server with `runDevToolsServer()`, under `run()` of `@mark1russell7/service` (CLI-11). The host
 * comes from `createMcpHost()` of `@procedures/mcp-server` (CLI-10): the same factory as
 * `mcp.serve` and the hosts of the apps.
 *
 * `MCP_FS_ROOT` confines the procedures to one folder (`confineToRoot()` of `@procedures/fs`):
 * each tool keeps its paths in it, or the root refuses the tool. The host serves no remote
 * events: its transport carries only MCP, and `events.subscribe` is not a tool.
 *
 * `MCP_PNPM_LEASE` gives a lease to the pnpm tools: a program that runs each install, for example
 * when the memory is free. The host puts `createPnpmModule({ lease })` of `@procedures/pnpm`
 * before its bundles.
 */

import {
  PROCEDURE_REGISTRY,
  ProcedureServer,
  createRegistry,
  moduleClosure,
  registerClientProcedures,
  registerModules,
  type HostPolicy,
  type ProcedureModule,
  type ProcedureRegistry,
  type ToolSurface,
} from "@procedures/client";
import {
  createMcpHost,
  mergeContent,
  mergeInstructions,
  mergeSurfaces,
  redirectConsoleToStderr,
  type BundleSurfaceModule,
  type McpHost,
  type McpHostFaces,
  type McpToolContentHook,
} from "@procedures/mcp-server";
import { programCheckInterceptor } from "@procedures/compiler";
import { errorMessage } from "@mark1russell7/text";
import { createPrinter } from "@mark1russell7/text/print";
import { createServer } from "node:http";
import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ephemeral, localDev, service, type Lifecycle, type Profile, type RunOptions, type ServiceBuilder } from "@mark1russell7/service";
import { httpTransport, type HttpKnobs, type HttpTransport } from "@mark1russell7/service/http";
import { loadConfig, type McpServerConfig } from "./config.js";
import { noPnpmGlobalInterceptor } from "./no-global.js";
import { loadPeers, type PeerState } from "./peers.js";
import { ms, seconds } from "@procedures/client";

/** The exports of a bundle's `module` entry: its module and the lists of its tools. */
interface BundleModuleExports extends BundleSurfaceModule {
  default?: ProcedureModule;
  /**
   * The modules that the host gives to `createRegistry()` before the bundles, for example a module
   * with the host policy of `@procedures/http`. They replace the modules of the bundles with their names.
   */
  mcpHostModules?: readonly ProcedureModule[];
}

/** The modules and the tool lists of some bundles. */
export interface LoadedBundles {
  modules: ProcedureModule[];
  surfaces: BundleSurfaceModule[];
  /**
   * True when a bundle has no `module` entry: the host then imports the `register.js` of each
   * bundle and serves the global registry, as the server did before explicit registries.
   */
  global: boolean;
}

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
function namespacesOf(module: ProcedureModule): string[] {
  return [...new Set(module.procedures.map((procedure) => procedure.path[0]).filter((name): name is string => name !== undefined))].sort();
}

/**
 * This function loads a module file of `MCP_BUNDLES`: a file outside this package, for example
 * the module of the tools of another repository. Its default export is the module. Its
 * `mcpNamespaces` give its tools. Without them, its tools are the namespaces of its own
 * procedures, so the modules in its `requires` add no tool. A file that does not load stops the
 * host: the global registry cannot serve a file.
 */
export async function loadModuleFile(bundle: string, cwd: string = process.cwd()): Promise<BundleModuleExports & { default: ProcedureModule }> {
  let exports: BundleModuleExports;
  try {
    exports = (await import(moduleFileUrl(bundle, cwd))) as BundleModuleExports;
  } catch (error) {
    throw new Error(`MCP_BUNDLES: the module file ${bundle} did not load: ${errorMessage(error)}`, { cause: error });
  }
  const module = exports.default;
  if (typeof module !== "object" || module === null || !Array.isArray(module.procedures)) {
    throw new Error(`MCP_BUNDLES: the module file ${bundle} has no default export with a list of procedures`);
  }
  return { ...exports, default: module, mcpNamespaces: exports.mcpNamespaces ?? namespacesOf(module) };
}

/** This function loads the module entry of each bundle and each module file (it registers nothing). */
export async function loadBundles(bundles: readonly string[]): Promise<LoadedBundles> {
  const modules: ProcedureModule[] = [];
  const hostModules: ProcedureModule[] = [];
  const surfaces: BundleSurfaceModule[] = [];
  const files = bundles.filter(isModuleFile);
  for (const bundle of bundles) {
    if (isModuleFile(bundle)) {
      const exports = await loadModuleFile(bundle);
      modules.push(exports.default);
      hostModules.push(...(exports.mcpHostModules ?? []));
      surfaces.push(exports);
      continue;
    }
    let exports: BundleModuleExports;
    try {
      // The import resolves from this package, which depends on its bundles
      exports = (await import(`${bundle}/module`)) as BundleModuleExports;
    } catch {
      return loadBundlesGlobally(bundles, files);
    }
    if (!exports.default) return loadBundlesGlobally(bundles, files);
    modules.push(exports.default);
    hostModules.push(...(exports.mcpHostModules ?? []));
    surfaces.push(exports);
  }
  // In one createRegistry() call, the first module of a name counts: the host modules replace the
  // modules of the bundles with their names (audit pass 2, O55)
  return { modules: [...hostModules, ...modules], surfaces, global: false };
}

/** The old way, for a bundle without a module entry: import each `register.js`. */
async function loadBundlesGlobally(bundles: readonly string[], files: readonly string[]): Promise<LoadedBundles> {
  if (files.length > 0) {
    throw new Error(`MCP_BUNDLES: the module file ${files[0]} needs the module entry of each bundle, and a bundle has none`);
  }
  // The global registry gets the control flow only from this call (ARCHITECTURE-PROPOSALS-2026-10, P9)
  registerClientProcedures();
  const surfaces: BundleSurfaceModule[] = [];
  for (const bundle of bundles) {
    surfaces.push((await import(`${bundle}/register.js`)) as BundleSurfaceModule);
  }
  return { modules: [], surfaces, global: true };
}

/**
 * This function gives the modules of the host for the lease of the pnpm tools (`MCP_PNPM_LEASE`).
 * With a lease, the module of `@procedures/pnpm` with the lease goes before the modules of the
 * bundles. In one createRegistry() call, the first module of a name counts, so it replaces the
 * module of the bundles. Bundles with no pnpm module stay as they are.
 *
 * The global registry cannot take the lease. Thus a lease with a bundle that has no `module` entry
 * stops the host: an install with no lease does not start by mistake.
 */
export async function withPnpmLease(loaded: LoadedBundles, lease: readonly string[] | undefined): Promise<{ modules: ProcedureModule[]; leased: boolean }> {
  if (lease === undefined) return { modules: loaded.modules, leased: false };
  if (loaded.global) throw new Error("MCP_PNPM_LEASE needs the module entry of each bundle, and a bundle has none");
  if (!moduleClosure(loaded.modules).some((module) => module.name === "@procedures/pnpm")) return { modules: loaded.modules, leased: false };
  const { createPnpmModule } = await import("@procedures/pnpm/module");
  return { modules: [createPnpmModule({ lease }), ...loaded.modules], leased: true };
}

/** The registry, the surface, the policy and the server of the dev-tools host. */
export interface DevToolsHost {
  registry: ProcedureRegistry;
  surface: ToolSurface | undefined;
  /** The instructions of the server for the model: the joined `mcpInstructions` of the bundles, or undefined. */
  instructions?: string | undefined;
  /**
   * The content hook of the server: the joined `mcpContent` of the bundles, or undefined. The hook of
   * a module file gives the text blocks of its own tools only.
   */
  content?: McpToolContentHook | undefined;
  policy: HostPolicy;
  server: ProcedureServer;
  /** The absolute path of the root of the files (`MCP_FS_ROOT`), or undefined. */
  fsRoot?: string | undefined;
  /** With a root: the keys of the procedures that the root refuses. Some of them are tools. */
  refusedUnderRoot?: string[] | undefined;
  /** The MCP host: `mcp.start()` starts its face (stdio, or Streamable HTTP with `config.http`). */
  mcp: McpHost;
  /** The state of each peer of `config.peers`: its count of forwarded procedures, or its error. */
  peers: PeerState[];
  /** The lease that runs the pnpm tools (`MCP_PNPM_LEASE`), or undefined for no lease or no pnpm module. */
  pnpmLease?: readonly string[] | undefined;
}

/**
 * The face of the configuration: Streamable HTTP with `config.http`, else stdio. The HTTP face has
 * no listener of its own: the listener of the service answers for it (CLI-11). Without
 * `maxSessions`, the face keeps its default limit of 256 sessions (CLI-51). The token is the
 * token of the policy: the server admits each HTTP request one time (CLI-2b).
 */
function facesOf(config: McpServerConfig): McpHostFaces {
  if (!config.http) return { stdio: true };
  const { maxSessions } = config.http;
  return { http: { ...(maxSessions !== undefined ? { maxSessions } : {}) } };
}

/** This function builds the host. It starts no transport. */
export async function createDevToolsHost(config: McpServerConfig = loadConfig()): Promise<DevToolsHost> {
  const loaded = await loadBundles(config.bundles);
  // MCP_PEERS: a stub for each procedure of each running peer. A path of a
  // peer that the host already has stops the start, with the error of the registry.
  const peers = await loadPeers(config.peers ?? []);
  // MCP_PNPM_LEASE: the pnpm module with the lease replaces the pnpm module of the bundles
  const { modules, leased } = await withPnpmLease(loaded, config.pnpmLease);
  const registry = loaded.global ? registerModules(PROCEDURE_REGISTRY, peers.modules) : createRegistry(...modules, ...peers.modules);
  // MCP_FS_ROOT (roadmap R33): each procedure of the registry keeps its paths in the root, also
  // in the nested calls, or the root refuses it. It adds no procedure: the tools stay the same.
  let fsRoot: string | undefined;
  let refusedUnderRoot: string[] | undefined;
  if (config.fsRoot !== undefined) {
    const { confineToRoot } = await import("@procedures/fs/module");
    ({ root: fsRoot, refused: refusedUnderRoot } = confineToRoot(registry, config.fsRoot));
  }
  // Bundles without mcpNamespaces say nothing about their tools: then every procedure is a tool,
  // also each stub of a peer. Else the namespaces of each peer add to the tools of the bundles.
  const bundleSurface = mergeSurfaces(loaded.surfaces);
  const peerSurfaces = peers.modules.map((module) => ({ mcpNamespaces: namespacesOf(module) }));
  const surface = bundleSurface && peerSurfaces.length > 0 ? mergeSurfaces([...loaded.surfaces, ...peerSurfaces]) : bundleSurface;
  // The instructions of the bundles and module files: a module file of the tools of
  // another repository keeps the instructions of its own server, for example the tool to read first
  const instructions = mergeInstructions(loaded.surfaces);
  // The content hooks of the bundles and module files: a module file of the tools of another
  // repository keeps the text blocks of its own server, for example the text of web pages in a block of its own
  const content = mergeContent(loaded.surfaces);
  // Read only: the tools are the procedures that the capability permits, so the list shows only
  // what a call can start (CAPABILITIES-2026-10). The check before the run (roadmap R22): a
  // program with an error does not start, so a refusal in step 3 comes before the write of step 1.
  const mcp = createMcpHost({
    registry,
    ...(surface ? { surface } : {}),
    readOnly: config.readOnly === true,
    // The token of the HTTP face is the token of the server: one admission for each HTTP request (CLI-2b)
    policy: { strictCalls: true, timeout: ms(config.toolTimeoutMs), ...(config.http?.token ? { token: config.http.token } : {}) },
    // The refusal of a global pnpm change comes first: it holds at each depth, and it has no switch
    interceptors: ({ expose }) => [noPnpmGlobalInterceptor(), ...(config.programCheck === false ? [] : [programCheckInterceptor({ registry, expose })])],
    name: config.serverName,
    version: config.serverVersion,
    ...(instructions !== undefined ? { instructions } : {}),
    ...(content !== undefined ? { content } : {}),
    debug: config.debug,
    faces: facesOf(config),
    ...(config.listing ? { listing: config.listing } : {}),
  });
  return {
    registry,
    surface,
    ...(instructions !== undefined ? { instructions } : {}),
    ...(content !== undefined ? { content } : {}),
    policy: mcp.policy,
    server: mcp.server,
    mcp,
    peers: peers.states,
    ...(leased ? { pnpmLease: config.pnpmLease } : {}),
    ...(fsRoot !== undefined ? { fsRoot, refusedUnderRoot } : {}),
  };
}

/** The knobs of the HTTP listener on the computer of a developer, as data (as the procedures host gives them). */
const LISTENER_KNOBS: HttpKnobs = Object.freeze({
  server_idle_close: seconds(5),
  server_idle_sweep_interval: seconds(1),
  server_retry_after: seconds(1),
});

/** A dev-tools server that runs under `run()`: the host, its service, the lifecycle and the URL of HTTP. */
export interface RunningDevToolsServer {
  readonly host: DevToolsHost;
  readonly service: ServiceBuilder;
  /** The lifecycle: `life.done` resolves with the exit code after the stop. */
  readonly life: Lifecycle;
  /** The URL of the Streamable HTTP endpoint, with `config.http`. */
  readonly url?: string | undefined;
}

/**
 * This function runs the dev-tools MCP server under `run()` of `@mark1russell7/service` (CLI-11).
 * The runner owns the signals, the stop in stages and the exit of the process.
 *
 * - Over stdio, the profile is `ephemeral`, and the end of the input is the trigger `stdin-close`.
 *   stdout carries the protocol, so `console.log` goes to stderr from here on (BUGS-2026-07 Bug5).
 * - With `config.http`, the profile is `localDev`. An `httpTransport` of the service listens on the
 *   port, and the Streamable HTTP face mounts on it at `/mcp`. The address is loopback by default.
 *
 * After a startup that failed, `life.errors` tells why, and the process exits with the code 1.
 */
export async function runDevToolsServer(config: McpServerConfig = loadConfig(), run?: RunOptions): Promise<RunningDevToolsServer> {
  // Defense-in-depth for the stdio transport: a stray console.log would corrupt the protocol
  redirectConsoleToStderr();
  // Over stdio, stdout carries the protocol: each line for the person goes to stderr
  const printer = createPrinter({ out: process.stderr });
  if (config.debug) {
    const shown = config.http?.token === undefined ? config : { ...config, http: { ...config.http, token: "(set)" } };
    printer.line(`[mcp-server] Starting with config: ${JSON.stringify(shown, null, 2)}`);
  }

  const host = await createDevToolsHost(config);
  const profile: Profile = config.http ? localDev : ephemeral;
  const svc = host.mcp.declare(service("mcp-dev-tools").profile(profile));
  // A profile without policies leaves them to the service (as runProcedureHost does)
  if (!profile.readiness) svc.readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 });
  if (!profile.liveness) svc.liveness({ type: "window", failAfter: seconds(45) });
  if (!profile.startup) svc.startup(seconds(30));

  let listener: HttpTransport | undefined;
  if (config.http) {
    const address = config.http.host ?? "127.0.0.1";
    listener = httpTransport(createServer(), LISTENER_KNOBS, { listen: { port: config.http.port, host: address } });
    // The handler gives the stage of its mount (CLI-74): the face stays through the drain, so a call
    // in progress gets the answer of an elicitation and its cancel. A wrapper function loses it.
    listener.mount(host.mcp.handleHttp);
    svc.server("mcp-dev-tools.listen", listener.knobs, listener);
  }

  const life = await svc.run(run);
  const face = host.mcp.state().faces[0];
  if (config.debug) printer.line(`[mcp-server] Started with ${face?.toolCount ?? 0} tools`);
  // A peer that did not answer gives no tools: the line tells why, so the gap is not silent
  for (const peer of host.peers) {
    if ("error" in peer) printer.line(`[mcp-server] The peer ${peer.name} (${peer.source}) gives no tools until the next start: ${peer.error}`);
    else if (config.debug) printer.line(`[mcp-server] The peer ${peer.name} gives ${peer.procedures} procedures${peer.hidden ? `, and its tools list hides ${peer.hidden}` : ""}`);
  }
  if (host.pnpmLease !== undefined) printer.line(`[mcp-server] The lease ${host.pnpmLease[0]} runs pnpm.install, pnpm.add, pnpm.remove and pnpm.update`);
  if (host.fsRoot !== undefined) printer.line(`[mcp-server] Each tool refuses a path outside ${host.fsRoot}. Refused under the root: ${String(host.refusedUnderRoot)}`);
  let url: string | undefined;
  const bound = listener?.server.address();
  if (config.http && bound && typeof bound === "object") {
    const shown = bound.address === "0.0.0.0" || bound.address === "::" ? "localhost" : bound.address.includes(":") ? `[${bound.address}]` : bound.address;
    url = `http://${shown}:${bound.port}/mcp`;
    printer.line(`[mcp-server] Streamable HTTP at ${url}${config.http.token ? " (send Authorization: Bearer <token>)" : ""}`);
  }
  return { host, service: svc, life, ...(url ? { url } : {}) };
}
