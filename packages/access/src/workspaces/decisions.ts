/**
 * Each decision of a workspace model, and the diff of all decisions between two models or two engines.
 *
 * - A decision is a right of a person on a workspace or on a shared record. It is also a right of a workspace on a
 *   workspace, or a move of data.
 * - A record with an active grant has a decision for each right that the grant adds to the rights of its home. A record
 *   with no such decision has the rights of its home. A grant that waits adds no decision, because it gives no right.
 * - An active grant with a view has a decision of its own with the words of the view. Another view, or another order of its fields, is another decision.
 * - Two probes are people that the model does not have: nobody, and a name with no record. They must get no right.
 * - The diff is a gate for a change of a model or of this package. A change that moves only the form of a model changes no decision.
 * - The functions are pure. The caller can give an engine, for example the entry of a different version of this package.
 */

import { canFlow } from "./checks.js";
import { modelProblems, workspaceById } from "./model.js";
import { canIn, personSubject, workspaceSubject } from "./policy.js";
import { recordAccess, recordGrantsOf, recordGrantState, recordLists, recordScope, type RecordGrantModel, type RecordRef } from "./records.js";
import { WORKSPACE_RIGHTS } from "./roles.js";
import type { Access } from "../access.js";

/** The part of the entry `@procedures/access/workspaces` that gives the decisions. A namespace import of the entry fits this type. */
export interface DecisionEngine {
  readonly canFlow: typeof canFlow;
  readonly canIn: typeof canIn;
  readonly personSubject: typeof personSubject;
  readonly workspaceSubject: typeof workspaceSubject;
  readonly WORKSPACE_RIGHTS: typeof WORKSPACE_RIGHTS;
  /** The engine of the records. With no `recordAccess` or no `recordLists`, the engine of this package decides the records. */
  readonly recordAccess?: Pick<Access, "can"> | undefined;
  readonly recordLists?: typeof recordLists | undefined;
}

const THIS_ENGINE: DecisionEngine = { canFlow, canIn, personSubject, workspaceSubject, WORKSPACE_RIGHTS, recordAccess, recordLists };

/** One decision that differs: its words, and the answer of each side. A side with no such decision gives `absent`. */
export interface DecisionChange {
  readonly decision: string;
  readonly before: boolean | "absent";
  readonly after: boolean | "absent";
}

/** A name that no record of a model can have, because the id pattern refuses it. */
const STRANGER = "(a stranger)";

/**
 * This function gives the most decisions of a model, and it does not calculate them. Thus a server can refuse a model that is too large.
 * With no record grant, it is the exact count.
 */
export function decisionCount(model: RecordGrantModel, engine: Pick<DecisionEngine, "WORKSPACE_RIGHTS"> = THIS_ENGINE): number {
  const spaces = model.workspaces.length;
  const rights = engine.WORKSPACE_RIGHTS.all.length;
  const subjects = model.people.length + 2 + spaces;
  // Each person and the two probes, then each workspace, on each workspace and on the record of each grant. Then each move.
  return subjects * (spaces + recordGrantsOf(model).length) * rights + spaces ** 3;
}

/**
 * This function gives each decision of a model by its words. A change of the model keeps the words of the other decisions.
 * The count of the moves is the cube of the count of the workspaces.
 *
 * @throws RangeError when the model has a problem, because the decisions of such a model are not a base for a comparison.
 */
export function decisionsOf(model: RecordGrantModel, engine: DecisionEngine = THIS_ENGINE): ReadonlyMap<string, boolean> {
  const problems = modelProblems(model);
  if (problems.length > 0) throw new RangeError(`The model has a problem: ${problems[0]}`);
  const out = new Map<string, boolean>();
  const ids = model.workspaces.map((workspace) => workspace.id);
  const rights = engine.WORKSPACE_RIGHTS.all;
  for (const person of [...model.people.map((one) => one.id), STRANGER, undefined]) {
    const subject = engine.personSubject(person);
    for (const id of ids) for (const right of rights) out.set(`person ${person ?? "(nobody)"}: ${right} in ${id}`, engine.canIn(model, right, id, subject));
  }
  for (const from of ids) {
    for (const to of ids) {
      for (const right of rights) out.set(`workspace ${from}: ${right} in ${to}`, engine.canIn(model, right, to, engine.workspaceSubject(from)));
      for (const via of ids) out.set(`move as ${via}: ${from} to ${to}`, engine.canFlow(model, via, from, to).ok);
    }
  }
  for (const [words, ok] of recordDecisions(model, engine)) out.set(words, ok);
  return out;
}

/** This function gives the words of a record: its kind, its id as a JSON text and its home. */
function recordWords(home: string, record: RecordRef): string {
  return `${record.kind} ${JSON.stringify(record.id)} of ${home}`;
}

/** This function gives each right that the record grants add to the rights of the homes, and each active grant with a view. */
function* recordDecisions(model: RecordGrantModel, engine: DecisionEngine): Generator<readonly [string, boolean]> {
  const grants = recordGrantsOf(model);
  if (grants.length === 0) return;
  const { access, listsOf } =
    engine.recordAccess === undefined || engine.recordLists === undefined ? { access: recordAccess, listsOf: recordLists } : { access: engine.recordAccess, listsOf: engine.recordLists };
  const lists = listsOf(model);
  const subjects = [
    ...[...model.people.map((one) => one.id), STRANGER, undefined].map((person) => [`person ${person ?? "(nobody)"}`, engine.personSubject(person)] as const),
    ...model.workspaces.map(({ id }) => [`workspace ${id}`, engine.workspaceSubject(id)] as const),
  ];
  const seen = new Set<string>();
  for (const grant of grants) {
    const words = recordWords(grant.home, grant.record);
    if (grant.view !== undefined && grant.grantee !== grant.home && workspaceById(model, grant.grantee) !== undefined && recordGrantState(model, grant) === "active") {
      yield [`grant to ${grant.grantee}: ${[...grant.access].sort().join(" and ")} in the view ${JSON.stringify(grant.view)} of ${words}`, true];
    }
    const scope = recordScope(grant.home, grant.record);
    if (seen.has(scope)) continue;
    seen.add(scope);
    for (const [name, subject] of subjects) {
      for (const right of engine.WORKSPACE_RIGHTS.all) {
        if (access.can(right, scope, subject, lists) && !engine.canIn(model, right, grant.home, subject)) yield [`${name}: ${right} on ${words}`, true];
      }
    }
  }
}

/** This function gives each decision that differs, in the order of the words. An empty list means that the two sides decide the same. */
export function decisionDiff(before: ReadonlyMap<string, boolean>, after: ReadonlyMap<string, boolean>): readonly DecisionChange[] {
  return [...new Set([...before.keys(), ...after.keys()])]
    .sort()
    .map((decision): DecisionChange => ({ decision, before: before.get(decision) ?? "absent", after: after.get(decision) ?? "absent" }))
    .filter((change) => change.before !== change.after);
}
