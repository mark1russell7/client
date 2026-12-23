/**
 * The run of a plan. Each step is one change of the store in one commit. After a stop or a failure, the result has the state
 * of each step. It also has the changes that are left, and the changes that go back.
 */

import type { SchemaChange } from "../catalog/change.js";
import { undoOne } from "../catalog/changes.js";
import type { Catalog } from "../catalog/records.js";
import type { Datastore } from "../contract/datastore.js";
import { catalogHash } from "../contract/definitions.js";
import { StoreFault } from "../contract/faults.js";
import { DatastoreRefusal, isDatastoreRefusal } from "../contract/refusal.js";
import { definitionsHash } from "../import/definitions.js";
import type { MigrationPlan } from "./plan.js";

/**
 * The states of a step. A `waiting` step did not start, and the store has a `done` step. A `failed` step started, and the
 * store does not have it. The store can have an `unknown` step, and a second start of the same change does what is left. The
 * way back took an `undone` step away.
 */
export const STEP_STATES = ["waiting", "done", "failed", "unknown", "undone"] as const;

/** One state of a step. */
export type StepState = (typeof STEP_STATES)[number];

/** The reason of a failed step, for a person. */
export interface StepFailure {
  /** The place of the step in the plan. */
  readonly step: number;
  /** The code of a refusal or of a fault, or `STORE_FAILED` for an error with no known reason. */
  readonly code: string;
  readonly message: string;
  /** This field is `true` when the same step can succeed at a second start. */
  readonly retryable: boolean;
}

/** The outcomes of a run: each step is done, the caller stopped it, a step failed, or the way back took each step away. */
export const RUN_OUTCOMES = ["done", "stopped", "failed", "undone"] as const;

/** The state of the store after a run. */
export interface MigrationRun {
  readonly outcome: (typeof RUN_OUTCOMES)[number];
  /** The state of each step, in the order of the plan. */
  readonly steps: readonly StepState[];
  readonly failure?: StepFailure;
  /** The failure of the way back. The steps before it are in the store. */
  readonly backFailure?: StepFailure;
  /** The changes that the store does not have, in their order. A new plan of them does the rest. */
  readonly rest: readonly SchemaChange[];
  /** The changes that take the done steps away, in the order to apply them. After an `unknown` step, do the first change of `rest` before them. */
  readonly undo: readonly SchemaChange[];
}

/** The options of `runMigration`. */
export interface RunOptions {
  /** The signal stops the run before the next step. A step that started comes to its end. */
  readonly signal?: { readonly aborted: boolean } | undefined;
  /** This function gets the state of each step when it changes. */
  readonly onStep?: ((step: number, state: StepState) => void) | undefined;
  /** What occurs after a stop or a failure: `stay` keeps the done steps, and `back` takes them away. The default is `stay`. */
  readonly atStop?: "stay" | "back" | undefined;
}

const OLD = "The store does not have the definitions of the plan. Make the plan again";

/**
 * This function checks that the store has the definitions of the plan, and that each step can still start.
 *
 * @throws DatastoreRefusal with the code `OLD_DEFINITIONS`, or with the reason of a step that cannot start any more
 */
async function checkPlan(store: Datastore<SchemaChange>, { system, catalog, store: definitions, steps }: MigrationPlan): Promise<void> {
  if (system !== store.system || catalog !== catalogHash(store.catalog)) throw new DatastoreRefusal("OLD_DEFINITIONS", OLD);
  if (definitions !== undefined && definitions !== definitionsHash(await store.definitions())) throw new DatastoreRefusal("OLD_DEFINITIONS", OLD);
  const answer = await store.change(steps.map(({ change }) => change), { base: catalog, dryRun: true }).catch((error: unknown) => {
    // The records in the store are not the records of the open catalog, because a different program changed them.
    throw !(error instanceof DatastoreRefusal) && isDatastoreRefusal(error) ? new DatastoreRefusal("OLD_DEFINITIONS", OLD) : error;
  });
  if (!answer.ok) throw new DatastoreRefusal("BAD_ROWS", `The rows of the store changed after the plan. ${answer.problems.join(". ")}`);
}

/** A failed step: its state, and its reason for a person. */
interface Failed {
  readonly state: "failed" | "unknown";
  readonly failure: StepFailure;
}

/** This function gives the reason of an error of a step, and the state of the step. */
function failureOf(error: unknown, step: number): Failed {
  if (error instanceof StoreFault) return { state: error.changed === "nothing" ? "failed" : "unknown", failure: { step, code: error.code, message: error.message, retryable: error.retryable } };
  if (error instanceof DatastoreRefusal) return { state: "failed", failure: { step, code: error.code, message: error.message, retryable: false } };
  if (isDatastoreRefusal(error)) return { state: "failed", failure: { step, code: "OLD_DEFINITIONS", message: "A different program changed the catalog in the store during the run. Open the store with that catalog, and make a plan of the rest", retryable: false } };
  // The telemetry of the change has the class of the error. Its text can hold a password or a name, so it is not in the state.
  return { state: "unknown", failure: { step, code: "STORE_FAILED", message: "The store gave an error with no known reason. The store can have a part of the step. Correct the cause, and do the same change again", retryable: false } };
}

/**
 * This function does the steps of a plan, one commit for each step. It starts only when the store has the definitions of the
 * plan. A failure of a step is an answer with the state of each step, and not an error.
 *
 * @throws DatastoreRefusal with the code `OLD_DEFINITIONS` for a plan of old definitions. No step started
 */
export async function runMigration(store: Datastore<SchemaChange>, plan: MigrationPlan, { signal, onStep, atStop = "stay" }: RunOptions = {}): Promise<MigrationRun> {
  await checkPlan(store, plan);
  const states: StepState[] = plan.steps.map(() => "waiting");
  const undo: SchemaChange[] = [];
  const set = (step: number, state: StepState): void => {
    states[step] = state;
    onStep?.(step, state);
  };
  let base = plan.catalog;
  /** This function does one change, and gives the new catalog or the failure. The base refuses a change of a different caller between two steps. */
  const attempt = async (step: number, change: SchemaChange): Promise<Failed | { readonly state: "done"; readonly catalog: Catalog }> => {
    try {
      const answer = await store.change([change], { base });
      if (!answer.ok) return { state: "failed", failure: { step, code: "BAD_ROWS", message: answer.problems.join(". "), retryable: false } };
      base = catalogHash(answer.catalog);
      return { state: "done", catalog: answer.catalog };
    } catch (error) {
      return failureOf(error, step);
    }
  };
  /** This function does a step of the plan. The undo comes from the catalog of the store, and not from the plan. */
  const forward = async (step: number): Promise<StepFailure | undefined> => {
    const before = store.catalog;
    const { change } = plan.steps[step]!;
    const done = await attempt(step, change);
    if (done.state === "done") undo.unshift(undoOne(before, change, done.catalog));
    set(step, done.state);
    return done.state === "done" ? undefined : done.failure;
  };
  const result = (outcome: MigrationRun["outcome"], more: Pick<MigrationRun, "failure" | "backFailure"> = {}): MigrationRun => ({
    outcome,
    steps: states,
    ...more,
    // The done steps are the first ones, and each of them has one undo.
    rest: plan.steps.slice(undo.length).map(({ change }) => change),
    undo,
  });

  let failure: StepFailure | undefined;
  let step = 0;
  for (; step < plan.steps.length && failure === undefined && signal?.aborted !== true; step++) failure = await forward(step);
  if (failure === undefined && step === plan.steps.length) return result("done");
  const reason = failure === undefined ? {} : { failure };
  const stopped = failure === undefined ? "stopped" : "failed";
  if (atStop === "stay") return result(stopped, reason);

  // The way back starts from a known state. A step with an unknown state comes to its end first.
  if (failure !== undefined && states[failure.step] === "unknown") {
    const second = await forward(failure.step);
    if (second !== undefined) {
      // The second start tells nothing of the first one, so the store can still have the step.
      set(failure.step, "unknown");
      return result(stopped, { ...reason, backFailure: second });
    }
  }
  for (let last = states.lastIndexOf("done"); last >= 0; last--) {
    const done = await attempt(last, undo[0]!);
    if (done.state !== "done") {
      if (done.state === "unknown") set(last, "unknown");
      return result(stopped, { ...reason, backFailure: done.failure });
    }
    undo.shift();
    set(last, "undone");
  }
  return result("undone", reason);
}
