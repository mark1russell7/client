/**
 * The procedures of the program store (roadmap 3.2):
 *
 * - `procedure.store`: write the program of a runtime-defined procedure to the store.
 * - `procedure.load`: define the stored programs again, through `procedure.define`.
 * - `procedure.sync`: push the programs of the registry, pull the stored ones, or both.
 * - `procedure.remote`: the status of the store. A store's backend is fixed when a host makes
 *   it, so `connect` and `disconnect` are NOT_IMPLEMENTED: a procedure that could point the
 *   store at a new endpoint would give a caller network reach.
 *
 * They use the program store of the caller's registry (`attachProgramStore`). A loaded program
 * is a runtime-defined procedure again: data-driven, so a server with an expose rule lets it
 * call only the exposed procedures. Load programs only from a store that you trust: a host with
 * no expose rule runs whatever a program calls.
 *
 * Under an expose rule, `procedure.load` gives each stored program at a hidden path as a
 * conflict, also at a free path. To load such a program, move it to an exposed path, or add its
 * path to the expose rule.
 */

import { isDeepStrictEqual } from "node:util";
import * as z from "zod";
import {
  createProcedure,
  getAllRuntimeProcedures,
  keyToPath,
  typed,
  pathToKey,
  runtimeProgramOf,
  type AnyProcedure,
  type FsRootRules,
  type ProcedureContext,
  type ProcedurePath,
  PRECONDITION_NOT_SUPPORTED,
  versionConflictsOf,
} from "@procedures/client";
import { ProcedureStoreError } from "../errors.js";
import { callerRegistry, getProgramStore, requireProgramStore } from "./attach.js";
import { knownPrograms, type KnownProgram } from "./shared-state.js";
import { BadProgramRecordError, storedProgramVersion, type ProgramStore, type StoredProgram } from "./types.js";

// =============================================================================
// Shared
// =============================================================================

/** The schema of a path: a list of segments, or a dotted key. `createProgramProcedures` uses it too. */
export const pathField: z.ZodUnion<readonly [z.ZodArray<z.ZodString>, z.ZodString]> = z
  .union([z.array(z.string().min(1)).min(1), z.string().min(1)])
  .describe('The path of the procedure: a list of segments, or a dotted key such as "reports.weekly"');

/** This function gives the path of a path field: a dotted key becomes a list of segments. */
export function toPath(path: ProcedurePath | string): ProcedurePath {
  return typeof path === "string" ? keyToPath(path) : path;
}

/**
 * The metadata to store: the procedure's metadata without the program (the store keeps that)
 * and without the effects, its own and those of its body (procedure.define sets them).
 */
function storedMetadata(metadata: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!metadata) return undefined;
  const { aggregation: _aggregation, generatedFrom: _generatedFrom, effects: _effects, inferredEffects: _inferredEffects, ...rest } = metadata;
  return Object.keys(rest).length > 0 ? rest : undefined;
}

/** The record of a runtime-defined procedure, or a NOT_A_PROGRAM error for a code procedure. */
function recordOf(ctx: ProcedureContext, path: ProcedurePath): StoredProgram {
  const key = pathToKey(path);
  const procedure = callerRegistry(ctx).get(path);
  if (!procedure) {
    throw new Error(`Procedure not found: ${key}`);
  }
  const program = runtimeProgramOf(procedure);
  if (!program) {
    throw new ProcedureStoreError(
      "NOT_A_PROGRAM",
      `${key} is a code procedure. Only a procedure that procedure.define made is a program: code lives in a package.`
    );
  }
  return { key, path: [...procedure.path], program, metadata: storedMetadata(procedure.metadata), storedAt: Date.now() };
}

/**
 * What the registry has of a program, as JSON data. A store keeps JSON, so a field with the value undefined is no
 * difference. The name and the description of the record are not here: the registry does not have them.
 */
function contentOf({ program, metadata }: Pick<StoredProgram, "program" | "metadata">): unknown {
  return JSON.parse(JSON.stringify({ program, metadata }, (_key, value: unknown) => (typeof value === "bigint" ? `${value}n` : value)));
}

/** The record of a key in the store. A record that the store cannot read is undefined: a write replaces it. */
async function readableRecord(store: ProgramStore, key: string): Promise<StoredProgram | undefined> {
  try {
    return await store.get(key);
  } catch (error) {
    if (error instanceof BadProgramRecordError) return undefined;
    throw error;
  }
}

/** The record of the registry, with the name and the description of the stored record. Only the store has these fields. */
function withLabels(record: StoredProgram, current: StoredProgram | undefined): StoredProgram {
  return {
    ...record,
    ...(current?.name !== undefined && { name: current.name }),
    ...(current?.description !== undefined && { description: current.description }),
  };
}

/** What the registry knows after a load or a write of a record. */
const knownAs = (stored: StoredProgram, ofRegistry: StoredProgram): KnownProgram => ({ version: storedProgramVersion(stored), content: contentOf(ofRegistry) });

interface Conflict {
  path: ProcedurePath;
  reason: string;
}

interface LoadResult {
  loaded: number;
  conflicts: Conflict[];
}

/** Define each program again in the caller's registry, through procedure.define. */
async function definePrograms(ctx: ProcedureContext, store: ProgramStore, programs: StoredProgram[]): Promise<LoadResult> {
  const registry = callerRegistry(ctx);
  const known = knownPrograms(registry, store);
  const result: LoadResult = { loaded: 0, conflicts: [] };
  for (const stored of programs) {
    try {
      await ctx.client.call(["procedure", "define"], {
        path: stored.path,
        aggregation: stored.program,
        ...(stored.metadata ? { metadata: stored.metadata } : {}),
        // A stored program replaces a runtime-defined procedure. procedure.define never replaces
        // a code procedure: that is a conflict.
        replace: true,
      });
      result.loaded++;
    } catch (error) {
      result.conflicts.push({ path: stored.path, reason: error instanceof Error ? error.message : String(error) });
      continue;
    }
    // The next sync compares the program of the registry with this state, and the store with this version
    if (registry.get(stored.path)) known.set(stored.key, knownAs(stored, recordOf(ctx, stored.path)));
  }
  return result;
}

/** The records that the store cannot read, as conflicts: a load cannot define them. */
async function badConflicts(store: ProgramStore, prefix?: string): Promise<Conflict[]> {
  const bad = (await store.badRecords?.(prefix)) ?? [];
  return bad.map(({ key, reason }) => ({ path: keyToPath(key), reason: `The store cannot read this record: ${reason}` }));
}

// =============================================================================
// procedure.store
// =============================================================================

interface StoreInput {
  path: ProcedurePath | string;
}

interface StoreOutput {
  stored: true;
  path: ProcedurePath;
  storedAt: number;
}

/**
 * The rule of `procedure.store`, `procedure.load` and `procedure.sync` under a root of the files
 * (roadmap R33, tracker item O36). No input names a file: the program store of the host holds the
 * programs, and the host chooses its file. So a root has no path to examine. A loaded program
 * runs its nested calls with their own rules.
 */
const STORE_OF_THE_HOST: FsRootRules = Object.freeze({});

export const procedureStoreProcedure: AnyProcedure = createProcedure()
  .path(["procedure", "store"])
  .input(z.object({ path: pathField }))
  .output(
    z.object({
        stored: z.literal(true).describe("True: the store has the program"),
        path: z.array(z.string()).describe("The path of the procedure"),
        storedAt: z.number().describe("When the store got the program, in milliseconds since 1970"),
      })
  )
  .meta({
    description: "Write the program of a procedure that procedure.define made to the program store",
    tags: ["procedure", "registry", "storage"],
    // It replaces a stored program of the same key. A FileProgramStore keeps the programs in a file.
    effects: { reads: ["registry"], writes: ["fs", "programs"] },
    fsRoot: STORE_OF_THE_HOST,
    args: ["path"],
  })
  .handler(async (input: StoreInput, ctx: ProcedureContext): Promise<StoreOutput> => {
    const store = requireProgramStore(ctx, "procedure.store");
    const ofRegistry = recordOf(ctx, toPath(input.path));
    const record = withLabels(ofRegistry, await readableRecord(store, ofRegistry.key));
    const written = await store.put(record);
    knownPrograms(callerRegistry(ctx), store).set(record.key, knownAs(written, ofRegistry));
    return { stored: true, path: record.path, storedAt: record.storedAt };
  })
  .build();

// =============================================================================
// procedure.load
// =============================================================================

interface LoadInput {
  path?: ProcedurePath | string | undefined;
  prefix?: ProcedurePath | string | undefined;
  all?: boolean | undefined;
}

interface LoadOutput {
  /** The number of programs that the load defined */
  loaded: number;
  /** The paths of the stored programs that matched */
  paths: ProcedurePath[];
  /** The programs that the load could not define (a code procedure at the path, an invalid program, a bad record) */
  conflicts: Conflict[];
  message: string;
}

const conflictsField = z
  .array(z.object({ path: z.array(z.string()), reason: z.string() }))
  .describe("The programs that could not be defined or written, with the reason");

export const procedureLoadProcedure: AnyProcedure = createProcedure()
  .path(["procedure", "load"])
  .input(
    z.object({
        path: pathField.optional(),
        prefix: pathField.optional().describe("Load the programs of this path and under it"),
        all: z.boolean().optional().describe("Load every stored program"),
      })
  )
  .output(
    z.object({
        loaded: z.number().describe("The number of programs that the load defined"),
        paths: z.array(z.array(z.string())).describe("The paths of the stored programs that matched"),
        conflicts: conflictsField,
        message: z.string(),
      })
  )
  .meta({
    description: "Define the stored programs again (procedure.define), after a restart",
    tags: ["procedure", "registry", "storage"],
    calls: ["procedure.define"],
    // A loaded program replaces a runtime-defined procedure of the same path
    effects: { reads: ["fs", "programs", "registry"], writes: ["registry"] },
    fsRoot: STORE_OF_THE_HOST,
  })
  .handler(async (input: LoadInput, ctx: ProcedureContext): Promise<LoadOutput> => {
    const chosen = [input.path !== undefined, input.prefix !== undefined, input.all === true].filter(Boolean).length;
    if (chosen !== 1) {
      throw new Error("procedure.load needs exactly one of `path`, `prefix` or `all: true`");
    }
    const store = requireProgramStore(ctx, "procedure.load");
    let programs: StoredProgram[];
    let bad: Conflict[] = [];
    let what: string;
    if (input.path !== undefined) {
      what = pathToKey(toPath(input.path));
      const program = await store.get(what);
      programs = program ? [program] : [];
    } else if (input.prefix !== undefined) {
      const prefix = pathToKey(toPath(input.prefix));
      what = `${prefix}.*`;
      programs = await store.list(prefix);
      bad = await badConflicts(store, prefix);
    } else {
      what = "all programs";
      programs = await store.list();
      bad = await badConflicts(store);
    }
    const result = await definePrograms(ctx, store, programs);
    return {
      loaded: result.loaded,
      paths: programs.map((p) => p.path),
      conflicts: [...result.conflicts, ...bad],
      message: `Loaded ${result.loaded} of ${programs.length} stored program(s) for ${what}${bad.length > 0 ? `. The store cannot read ${bad.length} record(s)` : ""}`,
    };
  })
  .build();

// =============================================================================
// procedure.sync
// =============================================================================

interface SyncInput {
  direction?: "push" | "pull" | "both" | undefined;
}

interface SyncOutput {
  pushed: number;
  pulled: number;
  /** The programs that the sync did not write or define */
  conflicts: Conflict[];
  message: string;
}

/** The text of a conflict of a push. The registry and the store keep their programs. */
const CONFLICT_HELP = "procedure.load takes the program of the store, and procedure.store writes the program of the registry.";

/**
 * This function writes the program of one procedure to the store. It gives true for a write, false for no change, and the
 * reason of a conflict. A program goes over a stored program only when the registry loaded or wrote that version: a
 * newer program of another host stays.
 */
async function pushOne(store: ProgramStore, known: Map<string, KnownProgram>, ofRegistry: StoredProgram): Promise<boolean | string> {
  const { key } = ofRegistry;
  const content = contentOf(ofRegistry);
  const base = known.get(key);
  let current: StoredProgram | undefined;
  try {
    current = await store.get(key);
  } catch (error) {
    if (!(error instanceof BadProgramRecordError)) throw error;
    return `The store cannot read its record: ${error.message}. procedure.store replaces it.`;
  }
  const version = current && storedProgramVersion(current);
  if (current && isDeepStrictEqual(contentOf(current), content)) {
    known.set(key, { version, content });
    return false;
  }
  if (base === undefined ? current !== undefined : current === undefined || version !== base.version) {
    if (current === undefined) return `The program is not in the store any more. ${CONFLICT_HELP}`;
    return base === undefined
      ? `The store has another program at this path, and this registry did not load it. ${CONFLICT_HELP}`
      : `The store has a newer program. ${CONFLICT_HELP}`;
  }
  // The load of a program can add a default description to its metadata. Thus no change of the registry is no write
  if (base !== undefined && isDeepStrictEqual(base.content, content)) return false;
  const record = withLabels(ofRegistry, current);
  // The store tests the version again in one step with the write: another host can write after the read
  const expectedVersion = current === undefined ? null : version;
  let written: StoredProgram;
  try {
    written = await store.put(record, expectedVersion === undefined ? undefined : { expectedVersion });
  } catch (error) {
    if (versionConflictsOf(error) !== undefined) return `Another host wrote the program at the same time. ${CONFLICT_HELP}`;
    // A storage with no versions cannot do the test
    if ((error as { code?: unknown } | null)?.code !== PRECONDITION_NOT_SUPPORTED) throw error;
    written = await store.put(record);
  }
  known.set(key, { version: storedProgramVersion(written), content });
  return true;
}

/** Write each changed runtime-defined procedure of the caller's registry to the store. */
async function push(ctx: ProcedureContext, store: ProgramStore): Promise<{ pushed: number; conflicts: Conflict[] }> {
  const registry = callerRegistry(ctx);
  const known = knownPrograms(registry, store);
  const result: { pushed: number; conflicts: Conflict[] } = { pushed: 0, conflicts: [] };
  for (const procedure of getAllRuntimeProcedures(registry)) {
    const answer = await pushOne(store, known, recordOf(ctx, procedure.path));
    if (answer === true) result.pushed++;
    else if (answer !== false) result.conflicts.push({ path: [...procedure.path], reason: answer });
  }
  return result;
}

export const procedureSyncProcedure: AnyProcedure = createProcedure()
  .path(["procedure", "sync"])
  .input(
    z.object({
        direction: z
          .enum(["push", "pull", "both"])
          .optional()
          .describe(
            "push: write the changed programs of the registry to the store. A newer program of the store stays, and is a conflict. " +
              "pull: define the stored programs. " +
              "both (the default): push, then pull the stored programs that the registry does not have"
          ),
      })
  )
  .output(
    z.object({
        pushed: z.number().describe("The number of programs written to the store. A program with no change is not written"),
        pulled: z.number().describe("The number of stored programs defined in the registry"),
        conflicts: conflictsField,
        message: z.string(),
      })
  )
  .meta({
    description: "Synchronize the runtime-defined procedures of the registry with the program store",
    tags: ["procedure", "registry", "storage"],
    calls: ["procedure.define"],
    effects: { reads: ["fs", "programs", "registry"], writes: ["fs", "programs", "registry"] },
    fsRoot: STORE_OF_THE_HOST,
  })
  .handler(async (input: SyncInput, ctx: ProcedureContext): Promise<SyncOutput> => {
    const direction = input.direction ?? "both";
    const store = requireProgramStore(ctx, "procedure.sync");
    const { pushed, conflicts } = direction === "pull" ? { pushed: 0, conflicts: [] as Conflict[] } : await push(ctx, store);
    let pulled = 0;
    if (direction !== "push") {
      const registry = callerRegistry(ctx);
      const stored = await store.list();
      // With "both", a program that the registry has was pushed or is a conflict, and is not pulled back
      const toPull = direction === "pull" ? stored : stored.filter((p) => !registry.get(p.path));
      const result = await definePrograms(ctx, store, toPull);
      pulled = result.loaded;
      const named = new Set(conflicts.map((conflict) => pathToKey(conflict.path)));
      const bad = (await badConflicts(store)).filter((conflict) => !named.has(pathToKey(conflict.path)));
      conflicts.push(...result.conflicts, ...bad);
    }
    return { pushed, pulled, conflicts, message: `Sync ${direction}: pushed ${pushed}, pulled ${pulled}` };
  })
  .build();

// =============================================================================
// procedure.remote
// =============================================================================

interface RemoteInput {
  action: "status" | "connect" | "disconnect";
}

interface RemoteOutput {
  /** True when the caller's registry has a program store */
  configured: boolean;
  /** The kind of the store: memory, file, collection */
  kind?: string | undefined;
  message: string;
}

export const procedureRemoteProcedure: AnyProcedure = createProcedure()
  .path(["procedure", "remote"])
  .input(
    z.object({
        action: z
          .enum(["status", "connect", "disconnect"])
          .describe("status: the store of the registry. connect and disconnect: not implemented (the host makes the store)"),
      })
  )
  .output(typed<RemoteOutput>())
  .meta({
    description: "The status of the program store of the registry",
    tags: ["procedure", "registry", "storage"],
    // It gives the kind of the store. `connect` and `disconnect` change nothing: they fail.
    effects: { reads: ["programs"], writes: [] },
    args: ["action"],
  })
  .handler(async (input: RemoteInput, ctx: ProcedureContext): Promise<RemoteOutput> => {
    if (input.action === "status") {
      const store = getProgramStore(callerRegistry(ctx));
      return store
        ? { configured: true, kind: store.kind, message: `The registry has a ${store.kind} program store` }
        : { configured: false, message: "The registry has no program store" };
    }
    throw new ProcedureStoreError(
      "NOT_IMPLEMENTED",
      `procedure.remote ${input.action} cannot change the store of a registry at run time. A host makes the store, ` +
        "for example new CollectionProgramStore(new ApiStorage(client, { collection: \"programs\" })), and gives it " +
        "to the registry with attachProgramStore()."
    );
  })
  .build();

/** The procedures of the program store. */
export const programStoreProcedures: AnyProcedure[] = [
  procedureStoreProcedure,
  procedureLoadProcedure,
  procedureSyncProcedure,
  procedureRemoteProcedure,
];
