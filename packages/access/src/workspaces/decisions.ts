/**
 * Each decision of a workspace model, and the diff of all decisions between two models or two engines.
 *
 * - A decision is a right of a person on a workspace, a right of a workspace on a workspace, or a move of data.
 * - Two probes are people that the model does not have: nobody, and a name with no record. They must get no right.
 * - The diff is a gate for a change of a model or of this package. A change that moves only the form of a model changes no decision.
 * - The functions are pure. The caller can give an engine, for example the entry of a different version of this package.
 */

import { canFlow } from "./checks.js";
import { isSoundModel, modelProblems, type WorkspaceModel } from "./model.js";
import { canIn, personSubject, workspaceSubject } from "./policy.js";
import { WORKSPACE_RIGHTS } from "./roles.js";

/** The part of the entry `@procedures/access/workspaces` that gives the decisions. A namespace import of the entry fits this type. */
export interface DecisionEngine {
  readonly canFlow: typeof canFlow;
  readonly canIn: typeof canIn;
  readonly personSubject: typeof personSubject;
  readonly workspaceSubject: typeof workspaceSubject;
  readonly WORKSPACE_RIGHTS: typeof WORKSPACE_RIGHTS;
}

const THIS_ENGINE: DecisionEngine = { canFlow, canIn, personSubject, workspaceSubject, WORKSPACE_RIGHTS };

/** One decision that differs: its words, and the answer of each side. A side with no such decision gives `absent`. */
export interface DecisionChange {
  readonly decision: string;
  readonly before: boolean | "absent";
  readonly after: boolean | "absent";
}

/** A name that no record of a model can have, because the id pattern refuses it. */
const STRANGER = "(a stranger)";

/** This function gives the count of the decisions of a model, and it does not calculate them. Thus a server can refuse a model that is too large. */
export function decisionCount(model: WorkspaceModel, engine: Pick<DecisionEngine, "WORKSPACE_RIGHTS"> = THIS_ENGINE): number {
  const spaces = model.workspaces.length;
  const rights = engine.WORKSPACE_RIGHTS.all.length;
  // Each person and the two probes, then each workspace, on each workspace. Then each move.
  return (model.people.length + 2) * spaces * rights + spaces ** 2 * rights + spaces ** 3;
}

/**
 * This function gives each decision of a model by its words. A change of the model keeps the words of the other decisions.
 * The count of the moves is the cube of the count of the workspaces. A model of `soundModel` gets no second check.
 *
 * @throws RangeError when the model has a problem, because the decisions of such a model are not a base for a comparison.
 */
export function decisionsOf(model: WorkspaceModel, engine: DecisionEngine = THIS_ENGINE): ReadonlyMap<string, boolean> {
  const problems = isSoundModel(model) ? [] : modelProblems(model);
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
  return out;
}

/** This function gives each decision that differs, in the order of the words. An empty list means that the two sides decide the same. */
export function decisionDiff(before: ReadonlyMap<string, boolean>, after: ReadonlyMap<string, boolean>): readonly DecisionChange[] {
  return [...new Set([...before.keys(), ...after.keys()])]
    .sort()
    .map((decision): DecisionChange => ({ decision, before: before.get(decision) ?? "absent", after: after.get(decision) ?? "absent" }))
    .filter((change) => change.before !== change.after);
}
