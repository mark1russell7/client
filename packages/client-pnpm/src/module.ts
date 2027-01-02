/**
 * Module (no side effects): the procedures of this package as data, for `createRegistry()`.
 *
 * Procedure Registration for pnpm operations
 *
 * Provides the twelve pnpm procedures.
 *
 * `createPnpmModule({ lease })` gives the module of a host with a lease. The lease runs the
 * commands that change the dependencies: install, add, remove and update.
 */


import { checkJobLease, defineModule, definePackage, createProcedure, type AnyProcedure, type Effects, type FsRootRules, type JobModel, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { pnpmInstall, pnpmAdd, pnpmRemove, pnpmLink, pnpmRun, pnpmStorePath } from "./procedures/pnpm/index.js";
import {
  PnpmInstallInputSchema,
  PnpmAddInputSchema,
  PnpmRemoveInputSchema,
  PnpmLinkInputSchema,
  PnpmRunInputSchema,
  type PnpmInstallInput,
  type PnpmAddInput,
  type PnpmRemoveInput,
  type PnpmLinkInput,
  type PnpmRunInput,
  type PnpmCommandOutput,
  PnpmStorePathInputSchema,
  type PnpmStorePathInput,
  type PnpmStorePathOutput,
  PnpmCommandOutputSchema,
  PnpmStorePathOutputSchema,
} from "./types.js";
import type { ProcedureContext } from "@procedures/client";
import { pnpmExec } from "./procedures/pnpm/exec.js";
import { pnpmList } from "./procedures/pnpm/list.js";
import { pnpmWhy } from "./procedures/pnpm/why.js";
import { pnpmOutdated } from "./procedures/pnpm/outdated.js";
import { pnpmUpdate } from "./procedures/pnpm/update.js";
import { pnpmPack } from "./procedures/pnpm/pack.js";
import type { PnpmHostOptions } from "./procedures/pnpm/shared.js";
import {
  PnpmExecInputSchema,
  PnpmExecOutputSchema,
  type PnpmExecInput,
  type PnpmExecOutput,
  PnpmListInputSchema,
  PnpmListOutputSchema,
  type PnpmListInput,
  type PnpmListOutput,
  PnpmWhyInputSchema,
  PnpmWhyOutputSchema,
  type PnpmWhyInput,
  type PnpmWhyOutput,
  PnpmOutdatedInputSchema,
  PnpmOutdatedOutputSchema,
  type PnpmOutdatedInput,
  type PnpmOutdatedOutput,
  PnpmUpdateInputSchema,
  PnpmUpdateOutputSchema,
  type PnpmUpdateInput,
  type PnpmUpdateOutput,
  PnpmPackInputSchema,
  PnpmPackOutputSchema,
  type PnpmPackInput,
  type PnpmPackOutput,
} from "./types.js";

// =============================================================================
// Procedures
// =============================================================================

/**
 * These are the effects of each pnpm command, also of a command that only reads, for example
 * `pnpm list`. Before each command, pnpm reads the configuration of the working folder. Then it
 * installs the config dependencies of the project from the registry, and it loads the
 * `.pnpmfile.cjs` of the project. It can also start the pnpm that the field `packageManager` names.
 * These steps are code of the project, so each command writes `process` (rule 12 of
 * CAPABILITIES-2026-10).
 */
const PNPM_COMMAND: Effects = { reads: ["fs", "network"], writes: ["fs", "process"] };

/** The inputs that do not change the memory of a command, and the filter, which has its own place in the model. */
const NOT_IN_THE_MODEL: readonly string[] = ["cwd", "filter", "failIfNoMatch", "timeout"];

/** This function gives the resource model of a command that changes the dependencies. Its inputs come from the schema, so a new input is in the key of the runs. */
function installJob(schema: { readonly shape: Readonly<Record<string, unknown>> }): JobModel {
  const names = Object.keys(schema.shape);
  return { kind: "install", inputs: names.filter((name) => !NOT_IN_THE_MODEL.includes(name)), ...(names.includes("filter") ? { filter: "filter" } : {}) };
}

// The four commands that change the dependencies take the settings of the host: the lease runs them

const pnpmInstallProcedure = (settings: PnpmHostOptions) => createProcedure()
  .path(["pnpm", "install"])
  .input(PnpmInstallInputSchema)
  .output(PnpmCommandOutputSchema)
  .meta({
    description: "Install the dependencies of a project with pnpm install",
    calls: ["shell.run"],
    // pnpm reads the npm registry, rewrites node_modules and the lockfile, and runs the
    // lifecycle scripts and the pnpmfile of the project
    effects: PNPM_COMMAND,
    job: installJob(PnpmInstallInputSchema),
    shorts: { cwd: "C", dev: "D", frozen: "F" },
    output: "json",
  })
  .handler(async (input: PnpmInstallInput, ctx: ProcedureContext): Promise<PnpmCommandOutput> => {
    return pnpmInstall(input, ctx, settings);
  })
  .build();

const pnpmAddProcedure = (settings: PnpmHostOptions) => createProcedure()
  .path(["pnpm", "add"])
  .input(PnpmAddInputSchema)
  .output(PnpmCommandOutputSchema)
  .meta({
    description: "Add dependencies to a project with pnpm add",
    calls: ["shell.run"],
    effects: PNPM_COMMAND,
    job: installJob(PnpmAddInputSchema),
    args: ["packages"],
    shorts: { cwd: "C", dev: "D", global: "g" },
    output: "json",
  })
  .handler(async (input: PnpmAddInput, ctx: ProcedureContext): Promise<PnpmCommandOutput> => {
    return pnpmAdd(input, ctx, settings);
  })
  .build();

const pnpmRemoveProcedure = (settings: PnpmHostOptions) => createProcedure()
  .path(["pnpm", "remove"])
  .input(PnpmRemoveInputSchema)
  .output(PnpmCommandOutputSchema)
  .meta({
    description: "Remove dependencies from a project with pnpm remove: it uninstalls them",
    calls: ["shell.run"],
    // pnpm resolves the remaining dependencies again, so it can read the npm registry
    effects: PNPM_COMMAND,
    job: installJob(PnpmRemoveInputSchema),
    args: ["packages"],
    shorts: { cwd: "C", global: "g" },
    output: "json",
  })
  .handler(async (input: PnpmRemoveInput, ctx: ProcedureContext): Promise<PnpmCommandOutput> => {
    return pnpmRemove(input, ctx, settings);
  })
  .build();

const pnpmLinkProcedure = createProcedure()
  .path(["pnpm", "link"])
  .input(PnpmLinkInputSchema)
  .output(PnpmCommandOutputSchema)
  .meta({
    description: "Link packages using pnpm",
    calls: ["shell.run"],
    effects: PNPM_COMMAND,
    // pnpm installs the project after it writes the link
    job: installJob(PnpmLinkInputSchema),
    shorts: { cwd: "C", global: "g" },
    output: "json",
  })
  .handler(async (input: PnpmLinkInput, ctx: ProcedureContext): Promise<PnpmCommandOutput> => {
    return pnpmLink(input, ctx);
  })
  .build();

const pnpmRunProcedure = createProcedure()
  .path(["pnpm", "run"])
  .input(PnpmRunInputSchema)
  .output(PnpmCommandOutputSchema)
  .meta({
    description: "Run package scripts using pnpm",
    calls: ["shell.run"],
    // A package script is code of the project: it can do anything
    effects: PNPM_COMMAND,
    args: ["script"],
    shorts: { cwd: "C" },
    output: "json",
  })
  .handler(async (input: PnpmRunInput, ctx: ProcedureContext): Promise<PnpmCommandOutput> => {
    return pnpmRun(input, ctx);
  })
  .build();

const pnpmStorePathProcedure = createProcedure()
  .path(["pnpm", "store", "path"])
  .input(PnpmStorePathInputSchema)
  .output(PnpmStorePathOutputSchema)
  .meta({
    description: "Get pnpm store path for snapshot/restore",
    calls: ["shell.run"],
    // `pnpm store path` reads the configuration of the working folder, as each pnpm command does
    effects: PNPM_COMMAND,
    args: [],
    shorts: { cwd: "C" },
    output: "json",
  })
  .handler(async (input: PnpmStorePathInput, ctx: ProcedureContext): Promise<PnpmStorePathOutput> => {
    return pnpmStorePath(input, ctx);
  })
  .build();

// =============================================================================
// Roadmap R41: exec, list, why, outdated, update, pack
// =============================================================================

const pnpmExecProcedure = createProcedure()
  .path(["pnpm", "exec"])
  .input(PnpmExecInputSchema)
  .output(PnpmExecOutputSchema)
  .meta({
    description: "Run a program of the dependencies (node_modules/.bin) with pnpm exec",
    calls: ["shell.run"],
    // The program is any program of the dependencies: it can do anything, as pnpm.run
    effects: PNPM_COMMAND,
    args: ["command", "args"],
    shorts: { cwd: "C", recursive: "r" },
    output: "json",
  })
  .handler(async (input: PnpmExecInput, ctx: ProcedureContext): Promise<PnpmExecOutput> => pnpmExec(input, ctx))
  .build();

const pnpmListProcedure = createProcedure()
  .path(["pnpm", "list"])
  .input(PnpmListInputSchema)
  .output(PnpmListOutputSchema)
  .meta({
    description: "List the installed dependencies of a project: data is the JSON of pnpm list --json",
    calls: ["shell.run"],
    // It reads package.json, the lockfile and node_modules
    effects: PNPM_COMMAND,
    args: ["packages"],
    shorts: { cwd: "C", depth: "d", recursive: "r" },
    output: "json",
  })
  .handler(async (input: PnpmListInput, ctx: ProcedureContext): Promise<PnpmListOutput> => pnpmList(input, ctx))
  .build();

const pnpmWhyProcedure = createProcedure()
  .path(["pnpm", "why"])
  .input(PnpmWhyInputSchema)
  .output(PnpmWhyOutputSchema)
  .meta({
    description: "Show why a dependency is installed, with the dependencies that need it: data is the JSON of pnpm why --json",
    calls: ["shell.run"],
    effects: PNPM_COMMAND,
    args: ["packages"],
    shorts: { cwd: "C", depth: "d", recursive: "r" },
    output: "json",
  })
  .handler(async (input: PnpmWhyInput, ctx: ProcedureContext): Promise<PnpmWhyOutput> => pnpmWhy(input, ctx))
  .build();

const pnpmOutdatedProcedure = createProcedure()
  .path(["pnpm", "outdated"])
  .input(PnpmOutdatedInputSchema)
  .output(PnpmOutdatedOutputSchema)
  .meta({
    description: "List the dependencies of a project that have a newer version: data is the JSON of pnpm outdated",
    calls: ["shell.run"],
    // pnpm reads the versions of the npm registry
    effects: PNPM_COMMAND,
    args: ["packages"],
    shorts: { cwd: "C", recursive: "r" },
    output: "json",
  })
  .handler(async (input: PnpmOutdatedInput, ctx: ProcedureContext): Promise<PnpmOutdatedOutput> => pnpmOutdated(input, ctx))
  .build();

const pnpmUpdateProcedure = (settings: PnpmHostOptions) => createProcedure()
  .path(["pnpm", "update"])
  .input(PnpmUpdateInputSchema)
  .output(PnpmUpdateOutputSchema)
  .meta({
    description: "Update packages to their newest versions in the ranges, or with latest to the latest versions",
    calls: ["shell.run"],
    // As pnpm.install: the registry, node_modules, the lockfile and the lifecycle scripts
    effects: PNPM_COMMAND,
    job: installJob(PnpmUpdateInputSchema),
    args: ["packages"],
    shorts: { cwd: "C", latest: "L", recursive: "r" },
    output: "json",
  })
  .handler(async (input: PnpmUpdateInput, ctx: ProcedureContext): Promise<PnpmUpdateOutput> => pnpmUpdate(input, ctx, settings))
  .build();

const pnpmPackProcedure = createProcedure()
  .path(["pnpm", "pack"])
  .input(PnpmPackInputSchema)
  .output(PnpmPackOutputSchema)
  .meta({
    description: "Make a tarball of the package: data gives its file name and files",
    calls: ["shell.run"],
    // It writes the tarball (it replaces a tarball of the same name), and pnpm runs the prepack,
    // prepare and postpack scripts of the package
    effects: PNPM_COMMAND,
    args: [],
    shorts: { cwd: "C", destination: "d", dryRun: "n" },
    output: "json",
  })
  .handler(async (input: PnpmPackInput, ctx: ProcedureContext): Promise<PnpmPackOutput> => pnpmPack(input, ctx))
  .build();

// =============================================================================
// The rule under a root of the files (roadmap R33)
// =============================================================================

/**
 * The rule of each pnpm procedure under a root of the files: a host with a root refuses it.
 * - pnpm reads the workspace and the configuration (`.npmrc`) in the folders above the working
 *   folder, and the store is outside the project.
 * - install, add, update, run and exec start the scripts of the project, and `.pnpmfile.cjs` is
 *   code. A client with `fs.write` in the root can write them.
 */
const REFUSED_UNDER_A_ROOT: FsRootRules = {
  refuse: "pnpm reads the workspace, the store and the configuration outside the working folder, and the scripts of a project start programs",
};

/** The procedure with the rule of a root. */
function underARoot(procedure: AnyProcedure): AnyProcedure {
  return { ...procedure, metadata: { ...procedure.metadata, fsRoot: REFUSED_UNDER_A_ROOT } };
}

// =============================================================================
// Registration
// =============================================================================

/** This function gives the procedures of the package for the settings of a host. */
function createPnpmProcedures(settings: PnpmHostOptions = {}): AnyProcedure[] {
  return [
    pnpmInstallProcedure(settings),
    pnpmAddProcedure(settings),
    pnpmRemoveProcedure(settings),
    pnpmLinkProcedure,
    pnpmRunProcedure,
    pnpmStorePathProcedure,
    pnpmExecProcedure,
    pnpmListProcedure,
    pnpmWhyProcedure,
    pnpmOutdatedProcedure,
    pnpmUpdateProcedure(settings),
    pnpmPackProcedure,
  ].map(underARoot);
}

const pnpmPackage: PackageDefinition = definePackage("@procedures/pnpm", createPnpmProcedures(), [shellModule]);

/**
 * The module of this package, for `createRegistry()`: its procedures as data. Importing this
 * file registers nothing. (`register.ts` registers the same procedures in the global registry.)
 */
export const pnpmModule: ProcedureModule = pnpmPackage.module;

export default pnpmModule;

/**
 * This function gives the module with the settings of the host. Without a lease, it gives
 * `pnpmModule`. With a lease, the lease runs `pnpm.install`, `pnpm.add`, `pnpm.remove` and
 * `pnpm.update`. The function throws for a lease with no program.
 *
 * ```ts
 * // Each install waits for memory, then runs: lease run -- <pnpm> install
 * createRegistry(createPnpmModule({ lease: ["lease", "run", "--"] }));
 * ```
 */
export function createPnpmModule(options: PnpmHostOptions = {}): ProcedureModule {
  if (options.lease === undefined) return pnpmModule;
  return defineModule("@procedures/pnpm", createPnpmProcedures({ lease: checkJobLease(options.lease) }), [shellModule]);
}

/**
 * This function registers the procedures of @procedures/pnpm, and of the modules that it requires, in
 * a registry. The default is the global registry. Importing this file registers nothing: the
 * `./register` entry starts this function (ARCHITECTURE-PROPOSALS-2026-10, P9).
 */
export const registerPnpmProcedures: PackageDefinition["register"] = pnpmPackage.register;
