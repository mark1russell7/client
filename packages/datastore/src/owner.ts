/**
 * The procedures for the owner of a store. They read the definitions of the full store, and a run changes them. So a host
 * gives such a store only to a caller who can change its definitions: refer to `OwnerHostOptions`.
 */

import { createProcedure, pathToKey, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import type { SchemaChange } from "./catalog/change.js";
import type { Datastore } from "./contract/datastore.js";
import { StoreFault } from "./contract/faults.js";
import { DatastoreRefusal } from "./contract/refusal.js";
import { importCatalog } from "./import/catalog-of.js";
import { driftOf } from "./import/drift.js";
import { planMigration } from "./migrate/plan.js";
import { runMigration } from "./migrate/run.js";
import {
  MigrationPlanInputSchema,
  MigrationPlanOutputSchema,
  MigrationRunInputSchema,
  MigrationRunOutputSchema,
  StoreDriftOutputSchema,
  StoreImportOutputSchema,
  StoreInputSchema,
  type MigrationPlanInput,
  type MigrationPlanOutput,
  type MigrationRunInput,
  type MigrationRunOutput,
  type StoreDriftOutput,
  type StoreImportOutput,
  type StoreInput,
  type StoreRefusal,
} from "./owner-types.js";
import { DATASTORE_ATTRIBUTES as A, observed, type CallReport } from "./telemetry.js";

/** The settings of a host for the owners of its stores. */
export interface OwnerHostOptions {
  /**
   * This function gives an open store by its id, for a caller who can change its definitions. It gives `undefined` for each
   * other caller and for an id with no store. The two cases have one answer. The definitions show each container of the
   * store, so a right to read some of the rows is not sufficient.
   */
  readonly ownerOf?: (id: string, context: ProcedureContext) => Datastore<SchemaChange> | undefined | Promise<Datastore<SchemaChange> | undefined>;
}

/** The effects of a procedure that reads a store and changes nothing. */
const STORE_READ: Effects = { reads: ["datastore"], writes: [], idempotent: true, destructive: false };

/** The effects of a run. A second run of the same plan is refused, and a step can drop a field. */
const STORE_WRITE: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: true };

/** This function does a call on the store of an owner. A refusal and a fault of the connection are answers with a reason for a person. */
async function forOwner<T>({ ownerOf }: OwnerHostOptions, id: string, context: ProcedureContext, call: (store: Datastore<SchemaChange>) => Promise<T>): Promise<T | StoreRefusal> {
  const store = await ownerOf?.(id, context);
  if (store === undefined) return { ok: false, code: "NOT_FOUND", message: "The host gives no store with this id to this caller, or the caller cannot change its definitions", retryable: false };
  try {
    return await call(store);
  } catch (error) {
    if (error instanceof StoreFault) return { ok: false, code: error.code, message: error.message, retryable: error.retryable };
    if (error instanceof DatastoreRefusal) return { ok: false, code: error.code, message: error.message, retryable: false };
    throw error;
  }
}

/** This function gives the report of a call that the store or the host did not do. */
const refusalReport = ({ code }: StoreRefusal): CallReport => ({ outcome: code === "NOT_FOUND" ? "problems" : "refused", spanAttributes: { [A.problemCodes]: [code] } });

/** This function gives the codes of a list, each one time. */
const codesOf = (list: readonly ({ readonly code: string } | undefined)[]): string[] => [...new Set(list.flatMap((one) => (one === undefined ? [] : [one.code])))];

/** This function gives the report of a run: the count of the steps, the outcome of the run and the codes of the failures. */
function runReport(answer: MigrationRunOutput): CallReport {
  if (!("run" in answer)) return refusalReport(answer);
  const { outcome, steps, failure, backFailure } = answer.run;
  return { outcome: answer.ok ? "ok" : "problems", spanAttributes: { [A.changes]: steps.length, [A.run]: outcome, [A.problemCodes]: codesOf([failure, backFailure]) } };
}

/** This function makes the procedures `datastore.store.*` and `datastore.migration.*` for the stores of a host. */
export function ownerProcedures(options: OwnerHostOptions): AnyProcedure[] {
  const [IMPORT, DRIFT, PLAN, RUN] = [["datastore", "store", "import"], ["datastore", "store", "drift"], ["datastore", "migration", "plan"], ["datastore", "migration", "run"]] as const;
  const definitions = async (store: Datastore<SchemaChange>) => ({ system: store.system, definitions: await store.definitions() });
  return [
    createProcedure()
      .path([...IMPORT])
      .input(StoreInputSchema)
      .output(StoreImportOutputSchema)
      .meta({
        description: "Read the definitions of a store that exists: its tables or collections, with their fields, keys and indexes. The answer is the change that adds them to the catalog. It changes nothing. A field that comes from documents has its share",
        tags: ["datastore", "store", "import", "catalog"],
        args: ["store"],
        shorts: {},
        output: "json",
        effects: STORE_READ,
      })
      .handler(async (input: StoreInput, context: ProcedureContext) =>
        observed(
          pathToKey([...IMPORT]),
          () =>
            forOwner(options, input.store, context, async (store): Promise<StoreImportOutput> => {
              const read = await definitions(store);
              const { changes, inferred, notes } = importCatalog(read.definitions, { workspace: store.catalog.workspace, base: store.catalog });
              return { ok: true, system: read.system, changes, inferred, notes };
            }),
          (answer) => (answer.ok ? { outcome: "ok", spanAttributes: { [A.system]: answer.system, [A.changes]: answer.changes.length } } : refusalReport(answer)),
        ),
      )
      .build(),
    createProcedure()
      .path([...DRIFT])
      .input(StoreInputSchema)
      .output(StoreDriftOutputSchema)
      .meta({
        description: "Compare the catalog of a store with the definitions in the store. Each difference has the value of the catalog and the value of the store, so a change from outside is visible. It changes nothing",
        tags: ["datastore", "store", "drift", "catalog"],
        args: ["store"],
        shorts: {},
        output: "json",
        effects: STORE_READ,
      })
      .handler(async (input: StoreInput, context: ProcedureContext) =>
        observed(
          pathToKey([...DRIFT]),
          () =>
            forOwner(options, input.store, context, async (store): Promise<StoreDriftOutput> => {
              const read = await definitions(store);
              return { ok: true, system: read.system, drift: driftOf(store.catalog, read.definitions, { capabilities: store.capabilities }) };
            }),
          // A difference is the answer of the check, and not a problem of the call.
          (answer) => (answer.ok ? { outcome: "ok", spanAttributes: { [A.system]: answer.system, [A.problems]: answer.drift.length } } : refusalReport(answer)),
        ),
      )
      .build(),
    createProcedure()
      .path([...PLAN])
      .input(MigrationPlanInputSchema)
      .output(MigrationPlanOutputSchema)
      .meta({
        description: "Make the plan of typed changes for a live store. Each step has its words, the rows that it touches, the count of the values that it loses, its locks and the way back. It changes nothing",
        tags: ["datastore", "migration", "plan", "change"],
        args: ["store", "changes"],
        shorts: {},
        output: "json",
        effects: STORE_READ,
      })
      .handler(async (input: MigrationPlanInput, context: ProcedureContext) =>
        observed(
          pathToKey([...PLAN]),
          () => forOwner(options, input.store, context, (store): Promise<MigrationPlanOutput> => planMigration(store, input.changes)),
          (answer) => {
            const own = { [A.changes]: input.changes.length };
            if (answer.ok) return { outcome: "ok", spanAttributes: { ...own, [A.system]: answer.plan.system } };
            return "problems" in answer ? { outcome: "problems", spanAttributes: { ...own, [A.problems]: answer.problems.length, [A.problemCodes]: codesOf(answer.problems) } } : refusalReport(answer);
          },
        ),
      )
      .build(),
    createProcedure()
      .path([...RUN])
      .input(MigrationRunInputSchema)
      .output(MigrationRunOutputSchema)
      .meta({
        description: "Do the steps of a plan of datastore.migration.plan, one commit for each step. A plan of old definitions is refused. After a failure the answer has the state of each step, the changes that are left and the changes that go back",
        tags: ["datastore", "migration", "run", "change"],
        args: ["store", "plan"],
        shorts: {},
        output: "json",
        effects: STORE_WRITE,
      })
      .handler(async (input: MigrationRunInput, context: ProcedureContext) =>
        observed(
          pathToKey([...RUN]),
          () =>
            forOwner(options, input.store, context, async (store): Promise<MigrationRunOutput> => {
              const run = await runMigration(store, input.plan, { signal: context.signal, atStop: input.atStop });
              return { ok: run.outcome === "done", run };
            }),
          runReport,
        ),
      )
      .build(),
  ];
}
