/**
 * Module (no side effects): the procedures of this package as data, for `createRegistry()`.
 *
 * An import of this file registers nothing. The `./register` entry registers the procedures, and the
 * field `client.procedures` of package.json names that entry.
 *
 * `fsModule` operates on each path. `createFsModule({ root })` gives the same procedures, and
 * each path of their input must be in the root (roadmap R33, `root.ts`). `confineToRoot()` gives
 * a root to all the procedures of a registry (`confine.ts`).
 */

import { createProcedure, defineModule, pathToKey, type AnyProcedure, type Effects, type ProcedureModule, PROCEDURE_REGISTRY, registerModules, type ProcedureRegistry } from "@procedures/client";
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { HANDLER_NAMES, rootedHandlers } from "./handlers.js";
import { isMissing } from "./link-target.js";
import { confineOtherProcedures, rootDecisionOf, type ConfinedRegistry } from "./confine.js";
import { withPrivateErrors } from "./private-errors.js";
import { checkLimits, withLimits, type FsLimits } from "./limits.js";
import type { StopContext } from "./stop.js";
import { read } from "./procedures/fs/read.js";
import { write } from "./procedures/fs/write.js";
import { exists } from "./procedures/fs/exists.js";
import { mkdir } from "./procedures/fs/mkdir.js";
import { rm } from "./procedures/fs/rm.js";
import { readdir } from "./procedures/fs/readdir.js";
import { stat } from "./procedures/fs/stat.js";
import { copy } from "./procedures/fs/copy.js";
import { move } from "./procedures/fs/move.js";
import { glob } from "./procedures/fs/glob.js";
import { readJson } from "./procedures/fs/json.js";
import {
  ReadInputSchema,
  WriteInputSchema,
  ExistsInputSchema,
  MkdirInputSchema,
  RmInputSchema,
  ReaddirInputSchema,
  StatInputSchema,
  CopyInputSchema,
  MoveInputSchema,
  GlobInputSchema,
  ReadJsonInputSchema,
  ReadOutputSchema,
  WriteOutputSchema,
  ExistsOutputSchema,
  MkdirOutputSchema,
  RmOutputSchema,
  ReaddirOutputSchema,
  StatOutputSchema,
  CopyOutputSchema,
  MoveOutputSchema,
  GlobOutputSchema,
  ReadJsonOutputSchema,
} from "./types.js";
import { fsWriteJson } from "./procedures/fs/write-json.js";
import { fsHash } from "./procedures/fs/hash.js";
import { fsTemp } from "./procedures/fs/temp.js";
import { fsWatch } from "./procedures/fs/watch.js";
import {
  FsWriteJsonInputSchema,
  FsWriteJsonOutputSchema,
  FsHashInputSchema,
  FsHashOutputSchema,
  FsTempInputSchema,
  FsTempOutputSchema,
  FsWatchInputSchema,
  FsWatchOutputSchema,
  type FsHashInput,
  type FsTempInput,
  type FsWatchInput,
} from "./types.js";

// =============================================================================
// Procedure Definitions
// =============================================================================

/** The effects of a procedure that reads the files of the host and changes nothing. */
const READS_FILES: Effects = { reads: ["fs"], writes: [] };

const fsReadProcedure = createProcedure()
  .path(["fs", "read"])
  .input(ReadInputSchema)
  .output(ReadOutputSchema)
  .meta({
    description: "Read file contents. With allowMissing, a missing file gives null and no error.",
    args: ["path"],
    shorts: { encoding: "e" },
    output: "json",
    effects: READS_FILES,
  })
  .handler(read)
  .build();

const fsWriteProcedure = createProcedure()
  .path(["fs", "write"])
  .input(WriteInputSchema)
  .output(WriteOutputSchema)
  .meta({
    description: "Write content to a file. The mode write replaces the file in one step, and the mode create refuses an existing file (EEXIST).",
    args: ["path", "content"],
    shorts: { encoding: "e", mode: "m" },
    output: "json",
    // It replaces the file, or appends to it. A second append adds the content again.
    effects: { reads: [], writes: ["fs"] },
  })
  .handler(write)
  .build();

const fsExistsProcedure = createProcedure()
  .path(["fs", "exists"])
  .input(ExistsInputSchema)
  .output(ExistsOutputSchema)
  .meta({
    description: "Check if a file or directory exists. A path that the system does not let it examine is an error, and not false.",
    args: ["path"],
    shorts: {},
    output: "json",
    effects: READS_FILES,
  })
  .handler(exists)
  .build();

const fsMkdirProcedure = createProcedure()
  .path(["fs", "mkdir"])
  .input(MkdirInputSchema)
  .output(MkdirOutputSchema)
  .meta({
    description: "Create directory",
    args: ["path"],
    shorts: { recursive: "r" },
    output: "json",
    // It creates only a missing folder. An existing folder gives `created: false`.
    effects: { reads: ["fs"], writes: ["fs"], destructive: false, idempotent: true },
  })
  .handler(mkdir)
  .build();

const fsRmProcedure = createProcedure()
  .path(["fs", "rm"])
  .input(RmInputSchema)
  .output(RmOutputSchema)
  .meta({
    description: "Remove file or directory",
    args: ["path"],
    shorts: { recursive: "r", force: "f" },
    output: "json",
    effects: { reads: ["fs"], writes: ["fs"], idempotent: true },
  })
  .handler(rm)
  .build();

const fsReaddirProcedure = createProcedure()
  .path(["fs", "readdir"])
  .input(ReaddirInputSchema)
  .output(ReaddirOutputSchema)
  .meta({
    description: "Read directory contents",
    args: ["path"],
    shorts: { recursive: "r", includeStats: "s" },
    output: "json",
    effects: READS_FILES,
  })
  .handler(readdir)
  .build();

const fsStatProcedure = createProcedure()
  .path(["fs", "stat"])
  .input(StatInputSchema)
  .output(StatOutputSchema)
  .meta({
    description: "Get file or directory stats",
    args: ["path"],
    shorts: {},
    output: "json",
    effects: READS_FILES,
  })
  .handler(stat)
  .build();

const fsCopyProcedure = createProcedure()
  .path(["fs", "copy"])
  .input(CopyInputSchema)
  .output(CopyOutputSchema)
  .meta({
    description: "Copy file or directory. The links, the times and the modes stay the same. Without overwrite, it refuses an existing destination (EEXIST). With overwrite, it replaces the destination as a whole.",
    args: ["src", "dest"],
    shorts: { recursive: "r", overwrite: "o" },
    output: "json",
    // With `overwrite`, it replaces the destination as a whole
    effects: { reads: ["fs"], writes: ["fs"], idempotent: true },
  })
  .handler(copy)
  .build();

const fsMoveProcedure = createProcedure()
  .path(["fs", "move"])
  .input(MoveInputSchema)
  .output(MoveOutputSchema)
  .meta({
    description: "Move or rename file/directory. Without overwrite, it refuses an existing destination (EEXIST). With overwrite, it replaces the destination as a whole.",
    args: ["src", "dest"],
    shorts: { overwrite: "o" },
    output: "json",
    // With `overwrite`, it replaces the destination. A second call finds no source and changes nothing.
    effects: { reads: ["fs"], writes: ["fs"], idempotent: true },
  })
  .handler(move)
  .build();

const fsGlobProcedure = createProcedure()
  .path(["fs", "glob"])
  .input(GlobInputSchema)
  .output(GlobOutputSchema)
  .meta({
    description: "Find files matching a glob pattern. The output names the folders and links that it could not read in skipped.",
    args: ["pattern"],
    shorts: { cwd: "c", absolute: "a", dot: "d" },
    output: "json",
    effects: READS_FILES,
  })
  .handler(glob)
  .build();

const fsReadJsonProcedure = createProcedure()
  .path(["fs", "read", "json"])
  .input(ReadJsonInputSchema)
  .output(ReadJsonOutputSchema)
  .meta({
    description: "Read and parse JSON file",
    args: ["path"],
    shorts: {},
    output: "json",
    effects: READS_FILES,
  })
  .handler(readJson)
  .build();

// fs.write.json, fs.hash, fs.temp and fs.watch (roadmap R44)

const fsWriteJsonProcedure = createProcedure()
  .path(["fs", "write", "json"])
  .input(FsWriteJsonInputSchema)
  .output(FsWriteJsonOutputSchema)
  .meta({
    description: "Write a value as a JSON file, with a rename at the end",
    args: ["path"],
    shorts: {},
    output: "json",
    // It replaces the file: destructive, and the same input gives the same file
    effects: { reads: [], writes: ["fs"], destructive: true, idempotent: true },
  })
  .handler(fsWriteJson)
  .build();

const fsHashProcedure = createProcedure()
  .path(["fs", "hash"])
  .input(FsHashInputSchema)
  .output(FsHashOutputSchema)
  .meta({
    description: "The hash of a file",
    args: ["path"],
    shorts: { algorithm: "a" },
    output: "json",
    effects: READS_FILES,
  })
  .handler((input: FsHashInput, ctx?: StopContext) => fsHash(input, ctx))
  .build();

const fsTempProcedure = createProcedure()
  .path(["fs", "temp"])
  .input(FsTempInputSchema)
  .output(FsTempOutputSchema)
  .meta({
    description: "Make a temporary folder. The caller removes it with fs.rm.",
    args: [],
    shorts: {},
    output: "json",
    // It makes a new folder each time, and changes nothing that exists
    effects: { reads: [], writes: ["fs"], destructive: false, idempotent: false },
  })
  .handler((input: FsTempInput, ctx?: StopContext) => fsTemp(input, undefined, ctx))
  .build();

const fsWatchProcedure = createProcedure()
  .path(["fs", "watch"])
  .input(FsWatchInputSchema)
  .output(FsWatchOutputSchema)
  .meta({
    description: "The changes of a file or folder, as a stream",
    args: ["path"],
    shorts: { recursive: "r" },
    output: "streaming",
    effects: READS_FILES,
    // The stream has no end: it stops when the reader stops (roadmap R15)
    stream: { unbounded: true },
  })
  .handler((input: FsWatchInput, ctx?: StopContext) => fsWatch(input, ctx?.signal))
  .build();

// =============================================================================
// Registration
// =============================================================================

// The root for all the procedures of a registry (roadmap R33)
export { rootDecisionOf, rootHoldOf, rootRulesOf, type ConfinedRegistry, type RootDecision, type RootKind } from "./confine.js";

/**
 * The module of this package, for `createRegistry()`: its procedures as data. Importing this
 * file registers nothing. (`register.ts` registers the same procedures in the global registry.)
 */
export const fsModule: ProcedureModule = defineModule("@procedures/fs", [
    fsReadProcedure,
    fsWriteProcedure,
    fsExistsProcedure,
    fsMkdirProcedure,
    fsRmProcedure,
    fsReaddirProcedure,
    fsStatProcedure,
    fsCopyProcedure,
    fsMoveProcedure,
    fsGlobProcedure,
    fsReadJsonProcedure,
    fsWriteJsonProcedure,
    fsHashProcedure,
    fsTempProcedure,
    fsWatchProcedure,
  ].map((procedure): AnyProcedure => ({ ...procedure, handler: withPrivateErrors(procedure.handler as NonNullable<AnyProcedure["handler"]>) })));

export default fsModule;

export type { FsLimits } from "./limits.js";

/** The options of `createFsModule()`. */
export interface FsModuleOptions {
  /**
   * The folder that confines each path of the procedures (roadmap R33). A relative path of an
   * input starts at the root. A path outside the root gives `FORBIDDEN` with the reason
   * `outside-root`. A relative root starts at the working folder of the process. Without a root,
   * the procedures operate on each path, as `fsModule` does.
   */
  root?: string | undefined;
  /**
   * The longest wait of a call for the hold of the root, in milliseconds (`root-hold.ts`). At the
   * limit, the call gives `TIMEOUT`. The default is 60,000. The option has an effect only with `root`.
   */
  waitMs?: number | undefined;
  /**
   * The limits of the host: the bytes of a read, of a hash and of a write, and the entries of a list (`limits.ts`). A caller
   * can ask for less, and not for more. Without them, a caller selects each limit.
   */
  limits?: FsLimits | undefined;
}

/** The options of `confineToRoot()` and `confineFsProcedures()`. */
export type ConfineOptions = Pick<FsModuleOptions, "waitMs" | "limits">;

/**
 * This function gives the module of this package. Without options, it gives `fsModule`. With
 * `limits`, no call gets more than the host permits. With `root`, it gives a module with the same name and procedures, whose handlers confine each path
 * of the input to the root. A host gives it to `createRegistry()` before its bundles, so it
 * replaces the `fsModule` that the bundles require (the first module of a name counts).
 */
export function createFsModule(options: FsModuleOptions = {}): ProcedureModule {
  const { root } = options;
  // A copy, so a later change of the object of the host does not go around the check
  const limits = options.limits === undefined ? undefined : { ...options.limits };
  if (limits !== undefined) checkLimits(limits);
  if (root === undefined && limits === undefined) return fsModule;
  const handlers = root === undefined ? undefined : rootedHandlers(root, { waitMs: options.waitMs });
  const procedures = fsModule.procedures.map((procedure): AnyProcedure => {
    const key = pathToKey(procedure.path);
    const name = HANDLER_NAMES[key];
    // A procedure without a rooted handler would operate outside the root
    if (name === undefined) throw new Error(`The root of @procedures/fs has no handler for ${key}: add it to rootedHandlers()`);
    const handler = (handlers?.[name] ?? procedure.handler) as NonNullable<AnyProcedure["handler"]>;
    return { ...procedure, handler: withPrivateErrors(limits === undefined ? handler : withLimits(key, handler, limits)) };
  });
  return defineModule("@procedures/fs", procedures);
}

/** What `confineFsProcedures()` changed. */
export interface ConfinedFs {
  /** The absolute path of the root. */
  root: string;
  /** The keys of the `fs.*` procedures whose handlers now confine each path to the root. */
  procedures: string[];
}

/**
 * This function confines only the `fs.*` procedures of a registry to a root (roadmap R33). A host
 * starts it after it builds its registry. It replaces the handler of each `fs.*` procedure of the
 * registry with the handler of `createFsModule({ root })`, and it adds no procedure.
 *
 * A nested call of another procedure (`lib.scan` calls `fs.readdir`) finds the procedure in the
 * registry, so the root confines that call too. The root must be a folder that exists. An `fs.*`
 * procedure that this package does not have is an error, because the root cannot confine it.
 *
 * @deprecated Use `confineToRoot()`. It also keeps the paths of the other procedures in the root, or it refuses them.
 */
export function confineFsProcedures(registry: ProcedureRegistry, root: string, options: ConfineOptions = {}): ConfinedFs {
  const folder = rootFolder(root);
  const rooted = rootedFsProcedures(registry, folder, options);
  for (const procedure of rooted) registry.register(procedure, { override: true });
  return { root: folder, procedures: rooted.map((procedure) => pathToKey(procedure.path)) };
}

/** The absolute path of a root. It throws when the root does not exist or is not a folder. */
function rootFolder(root: string): string {
  const folder = resolve(root);
  let isFolder: boolean;
  try {
    isFolder = statSync(folder).isDirectory();
  } catch (error) {
    const text = isMissing(error) ? `The root of the file procedures does not exist: ${folder}` : `The root of the file procedures cannot be read: ${(error as Error).message}`;
    throw new Error(text, { cause: error });
  }
  if (!isFolder) throw new Error(`The root of the file procedures is not a folder: ${folder}`);
  return folder;
}

/** The procedures with a root for the `fs.*` procedures of a registry. An unknown `fs.*` procedure is an error. */
function rootedFsProcedures(registry: ProcedureRegistry, folder: string, options: ConfineOptions): AnyProcedure[] {
  const rooted = new Map(createFsModule({ ...options, root: folder }).procedures.map((procedure) => [pathToKey(procedure.path), procedure]));
  const present = registry.getAll().filter((procedure) => procedure.path[0] === "fs");
  return present.map((procedure) => {
    const key = pathToKey(procedure.path);
    const replacement = rooted.get(key);
    if (!replacement) throw new Error(`The root of the file procedures cannot confine ${key}: @procedures/fs has no such procedure`);
    return replacement;
  });
}

/**
 * This function confines each procedure of a registry to a root (roadmap R33). A host starts it
 * after the last registration: `mark --fs-root`, `procedure-server --fs-root` and `MCP_FS_ROOT`.
 *
 * - Each `fs.*` procedure gets the handler of `createFsModule({ root })`, as with
 *   `confineFsProcedures()`.
 * - Each other procedure gets the decision of `rootDecisionOf()`: the host examines its path
 *   inputs (`metadata.fsRoot`), or it refuses the procedure. A procedure that reaches no file
 *   stays as it is.
 *
 * The function adds no procedure, and the names of the tools do not change. It changes nothing
 * when it throws: for a root that does not exist, an unknown `fs.*` procedure, or rules that are
 * not correct.
 */
export function confineToRoot(registry: ProcedureRegistry, root: string, options: ConfineOptions = {}): ConfinedRegistry {
  const folder = rootFolder(root);
  const rooted = rootedFsProcedures(registry, folder, options);
  // Each decision before a change: rules that are not correct throw here
  for (const procedure of registry.getAll()) rootDecisionOf(procedure);
  for (const procedure of rooted) registry.register(procedure, { override: true });
  const others = confineOtherProcedures(registry, folder, options.waitMs);
  return { root: folder, fs: rooted.map((procedure) => pathToKey(procedure.path)), ...others };
}

/**
 * This function registers the procedures of @procedures/fs, and of the modules that it requires, in
 * a registry. The default is the global registry. Importing this file registers nothing: the
 * `./register` entry starts this function (ARCHITECTURE-PROPOSALS-2026-10, P9). With
 * `options.root`, each path of an input must be in the root.
 */
export function registerFsProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY, options: FsModuleOptions = {}): void {
  registerModules(registry, [createFsModule(options)]);
}
