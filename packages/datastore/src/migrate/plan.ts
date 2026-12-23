/**
 * The plan of a migration as data. Each typed change of a live store becomes a step. A step has its words, the rows that it
 * touches, the data that it loses, its locks and the way back. A person reads the plan before the first step starts.
 */

import type { SchemaChange } from "../catalog/change.js";
import { changeText } from "../catalog/algebra.js";
import { applyEach, undoOne } from "../catalog/changes.js";
import type { Catalog, CatalogRecord } from "../catalog/records.js";
import { containersOf, type CollectionName, type ContainerView } from "../catalog/shapes.js";
import type { CapabilityId, CapabilityLine } from "../contract/capabilities.js";
import type { Datastore } from "../contract/datastore.js";
import { catalogHash, changedRecords, changeNeeds, formProblems, shapesWithNoData, type ChangedRecord } from "../contract/definitions.js";
import { DatastoreRefusal, isDatastoreRefusal } from "../contract/refusal.js";
import { definitionsHash } from "../import/definitions.js";
import { countsOf, lostParts, type StepLoss, type StepRows } from "./count.js";
import { STORE_LOCKS, type LockTable, type StepLock } from "./locks.js";

/** The format of a plan. */
export const MIGRATION_FORMAT = "migration/1";

/** A capability that a step needs, with the program that does the work. */
export interface StepNeed {
  readonly capability: CapabilityId;
  readonly level: CapabilityLine["level"];
}

/** One step of a plan. The store does one step in one commit. */
export interface MigrationStep {
  readonly change: SchemaChange;
  /** The words of the change for a person. */
  readonly words: string;
  readonly needs: readonly StepNeed[];
  /** The containers whose rows the store or the core reads or writes for the step. A rename has none. */
  readonly touches: readonly StepRows[];
  /** This field is `false` when a table has too many rows for the check of the plan. The store then finds a bad row in the step itself. */
  readonly checked: boolean;
  /** The data that goes away from the people. The store keeps it until a write replaces the row, so the way back gives it again. */
  readonly loses: readonly StepLoss[];
  /** The locks of the step in this store. `null` tells that no table of locks knows the store. */
  readonly locks: readonly StepLock[] | null;
  /** The change that undoes the step. */
  readonly back: SchemaChange;
}

/** A plan. It is JSON, so a person can keep it, send it and run it later. */
export interface MigrationPlan {
  readonly format: typeof MIGRATION_FORMAT;
  /** The kind of the store, for example `sqlite`. */
  readonly system: string;
  /** The hash of the catalog that the plan is for. */
  readonly catalog: string;
  /** The hash of the definitions in the store, when the adapter has a reader of them. */
  readonly store?: string | undefined;
  readonly steps: readonly MigrationStep[];
}

/** One reason why the changes have no plan. */
export interface MigrationProblem {
  /** The place of the change in the list. A problem of the full list has no place. */
  readonly step?: number;
  /** The code of a problem of a change, or the code of a refusal of the datastore. */
  readonly code: string;
  readonly message: string;
  readonly capability?: CapabilityId;
}

/** The answer of `planMigration`. */
export type MigrationPlanning = { readonly ok: true; readonly plan: MigrationPlan } | { readonly ok: false; readonly problems: readonly MigrationProblem[] };

/** The options of `planMigration`. */
export interface PlanOptions {
  /** The locks of the store. The default is the line of `STORE_LOCKS` for the kind of the store. */
  readonly locks?: LockTable | undefined;
}

/** The capabilities whose change reads or writes each row of a container. */
const READS_ROWS: ReadonlySet<CapabilityId> = new Set<CapabilityId>(["define-type", "define-key", "define-link", "define-rule", "define-index", "define-relation"]);

/** This function gives the ids of the containers of a record. */
function holdersOf(collection: CollectionName, record: CatalogRecord): string[] {
  const { id, table, container, left, right } = record as CatalogRecord & { readonly table?: string; readonly container?: string; readonly left?: Side; readonly right?: Side };
  if (collection === "tables" || collection === "containers") return [id];
  return [table, container, left?.table, left?.container, right?.table, right?.container].filter((holder) => holder !== undefined);
}
interface Side {
  readonly table?: string;
  readonly container?: string;
}

/** This function tells if a changed record makes the store or the core read each row. A new column that must have a value is a new rule for each row. */
const readsRows = ({ before, after, needs }: ChangedRecord): boolean => needs.some((need) => READS_ROWS.has(need)) || (before === undefined && needs.length > 0 && (after as { readonly required?: boolean }).required === true);

/** One change of the list with the catalog before it and after it. */
interface Applied {
  readonly change: SchemaChange;
  readonly before: Catalog;
  readonly after: Catalog;
  readonly changed: readonly ChangedRecord[];
}

/** This function gives the problem of a refusal. A different error goes to the caller. */
function problemOf(error: unknown): MigrationProblem {
  if (error instanceof DatastoreRefusal) return { code: error.code, message: error.message, ...(error.capability !== undefined && { capability: error.capability }) };
  if (isDatastoreRefusal(error)) return { code: "OLD_DEFINITIONS", message: "A different program changed the catalog in the store. Open the store with that catalog, and make the plan again" };
  throw error;
}

/** This function gives the problems that the store and its rows have with the changes, and the steps with no check of the rows. It changes nothing. */
async function problemsIn(store: Datastore<SchemaChange>, steps: readonly Applied[], base: string): Promise<{ readonly problems: readonly MigrationProblem[]; readonly unchecked: ReadonlySet<number> }> {
  const unchecked = new Set<number>();
  // Each step is one commit, so each catalog in the middle must have good forms too.
  for (const [step, { before, after }] of steps.entries()) {
    const forms = formProblems(before, after);
    if (forms.length > 0) return { problems: forms.map((message) => ({ step, code: "BAD_CATALOG", message })), unchecked };
  }
  const needs = steps.flatMap(({ before, after }, step): MigrationProblem[] => [
    ...changeNeeds(before, after).flatMap((capability) => {
      const { level, how } = store.capabilities[capability];
      return level === "none" ? [{ step, code: "NO_CAPABILITY", message: `The store cannot do this: ${capability}. ${how}`, capability }] : [];
    }),
    ...shapesWithNoData(before, after).map((shape): MigrationProblem => ({ step, code: "NO_CAPABILITY", message: `The datastore keeps no data of the shape ${shape}`, capability: "define-container" })),
  ]);
  if (needs.length > 0) return { problems: needs, unchecked };
  // Only a stricter rule can fail on a row. The full list is the last check, and it finds a catalog that a different program changed.
  for (const [step, { changed }] of steps.entries()) {
    if (step < steps.length - 1 && !changed.some(readsRows)) continue;
    try {
      const answer = await store.change(steps.slice(0, step + 1).map(({ change }) => change), { base, dryRun: true });
      if (!answer.ok) return { problems: answer.problems.map((message) => ({ step, code: "BAD_ROWS", message })), unchecked };
      if (answer.unchecked === true && changed.some(readsRows)) unchecked.add(step);
    } catch (error) {
      return { problems: [{ step, ...problemOf(error) }], unchecked };
    }
  }
  return { problems: [], unchecked };
}

/**
 * This function makes the plan of typed changes for an open store. It counts the rows and the values in the store, and it
 * changes nothing. Changes that the store cannot do give their problems, and no plan.
 */
export async function planMigration(store: Datastore<SchemaChange>, changes: readonly SchemaChange[], { locks = STORE_LOCKS[store.system] }: PlanOptions = {}): Promise<MigrationPlanning> {
  const catalog = store.catalog;
  const base = catalogHash(catalog);
  const applied: Applied[] = [];
  const result = applyEach(catalog, changes, (before, change, after) => void applied.push({ change, before, after, changed: changedRecords(before, after) }));
  if (result.tag === "err") return { ok: false, problems: result.error.map(({ code, message, change }) => ({ ...(change !== undefined && { step: change }), code, message })) };
  const hash = store.readsDefinitions ? definitionsHash(await store.definitions()) : undefined;
  const { problems, unchecked } = await problemsIn(store, applied, base);
  if (problems.length > 0) return { ok: false, problems };

  const counts = countsOf(store);
  const steps: MigrationStep[] = [];
  for (const [step, { change, before, after, changed }] of applied.entries()) {
    const needs = changeNeeds(before, after);
    const live = new Map(containersOf(before).map((container): [string, ContainerView] => [container.id, container]));
    const touched = [...new Set(changed.filter(readsRows).flatMap(({ collection, after: record }) => holdersOf(collection, record)))].flatMap((id) => live.get(id) ?? []);
    const touches: StepRows[] = [];
    for (const container of touched) touches.push({ container: container.id, name: container.name, rows: await counts.records(container) });
    const loses: StepLoss[] = [];
    for (const { container, column, field } of lostParts(before, after)) {
      const part = column ?? field;
      loses.push({
        container: container.id,
        name: container.name,
        ...(part !== undefined && { field: part.id, fieldName: part.name }),
        values: column !== undefined ? await counts.values(container, column) : field !== undefined ? null : await counts.records(container),
      });
    }
    steps.push({
      change,
      words: changeText(change, before),
      needs: needs.map((capability) => ({ capability, level: store.capabilities[capability].level })),
      touches,
      checked: !unchecked.has(step),
      loses,
      locks: locks === undefined ? null : [...new Set(needs.flatMap((need) => locks[need] ?? []))],
      back: undoOne(before, change, after),
    });
  }
  return { ok: true, plan: { format: MIGRATION_FORMAT, system: store.system, catalog: base, ...(hash !== undefined && { store: hash }), steps } };
}
