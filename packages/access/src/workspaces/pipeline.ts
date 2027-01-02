/**
 * Pipelines of workspaces: the stages of the work, and the moves of the work from one stage into the next through a join.
 *
 * - A pipeline is data: its stages and its moves. A stage is a workspace of the model. A sub-stage names its parent stage,
 *   and its workspace has the same parent in the model.
 * - A move takes work from the stage `from` into the stage `to`. An automation of the join `via` does the move. It acts as that
 *   workspace, so the join must read the source and write the target (`canFlow`). A stage holds no automation of the pipeline.
 * - A move can name the `parent` of its join: the canonical join of the two stages, which reads and writes each of them.
 *   Then a move and a move back between the same two stages are two children of one join, as the join tree needs.
 * - The move of one record (`pipelineMove`) is the decision of one step of a workflow. The join reads the record, and it writes
 *   a new record into the next stage. The record must have the label of the source stage, and the join must read each of its
 *   labels (the intersection rule).
 * - A move can show data to new people: each reader of the target who does not read the source. A note names them.
 * - The plan of a pipeline (`pipelinePlan`) gives the workspaces and the grants that the model does not have.
 *   `withPipelinePlan` gives a copy of the model with them, so that a caller can check a proposal before a person decides it.
 *   The plan chooses no person: the caller gives the members of each new workspace.
 *
 * The functions are pure. They name no app, no person and no workspace. The data comes from the caller.
 */

import { canAccess, canFlow, newReaders, type FlowCheck } from "./checks.js";
import { joinSides, secondJoins } from "./joins.js";
import { ACCESS, ID_PATTERN, workspaceById, type Budget, type Grant, type GrantAccess, type Member, type Workspace, type WorkspaceModel } from "./model.js";

/** One stage of a pipeline: a workspace. */
export interface PipelineStage {
  readonly workspace: string;
  /** The title of the workspace, for a plan that adds it. The default is the id. */
  readonly title?: string | undefined;
  /** The parent stage of a sub-stage. The workspace of the stage must have this parent in the model. */
  readonly parent?: string | undefined;
}

/** One move of a pipeline: an automation of the join `via` takes work from the stage `from` into the stage `to`. */
export interface PipelineMove {
  readonly from: string;
  readonly to: string;
  /** The join workspace whose automations do the move. */
  readonly via: string;
  /** The title of the join, for a plan that adds it. The default is `<from> to <to>`. */
  readonly title?: string | undefined;
  /** The parent of a new join: the canonical join of the two stages. The plan gives it read and write on each of them. */
  readonly parent?: string | undefined;
}

/** A pipeline: its stages in their order, and the moves between them. */
export interface Pipeline {
  readonly id: string;
  readonly title: string;
  readonly stages: readonly PipelineStage[];
  readonly moves: readonly PipelineMove[];
}

/** The codes of the problems of a pipeline. A caller that gets a problem does not start the pipeline. */
export const PIPELINE_PROBLEMS: readonly ["pipeline-id", "no-stage", "stage-twice", "stage-missing", "stage-parent", "move-stage", "move-self", "move-twice", "via-missing", "via-stage", "no-flow"] = [
  "pipeline-id",
  "no-stage",
  "stage-twice",
  "stage-missing",
  "stage-parent",
  "move-stage",
  "move-self",
  "move-twice",
  "via-missing",
  "via-stage",
  "no-flow",
];

/** The codes of the notes of a pipeline. A note is not a problem: it tells a person what to look at before a decision. */
export const PIPELINE_NOTES: readonly ["widens", "via-wider", "back-move", "stage-alone", "move-parent"] = ["widens", "via-wider", "back-move", "stage-alone", "move-parent"];

/** The code of one finding. */
export type PipelineFindingCode = (typeof PIPELINE_PROBLEMS)[number] | (typeof PIPELINE_NOTES)[number];

/** One finding of a pipeline: a record with its level, its code, its subject and its words. */
export interface PipelineFinding {
  readonly level: "problem" | "note";
  readonly code: PipelineFindingCode;
  /** The pipeline id, a stage (its workspace), a join (its workspace) or a move (`moveKey`). */
  readonly subject: string;
  /** One line, with the fix in the line. */
  readonly text: string;
}

/** One row of the table of a pipeline: a move, the check of its flow, and the people to whom it shows new data. */
export interface PipelineRow {
  readonly move: PipelineMove;
  readonly flow: FlowCheck;
  /** The people who read the target but not the source. The move shows them data that they did not read before. */
  readonly widens: readonly string[];
  /** True: the move goes into an earlier stage, for example the feedback of a later stage. */
  readonly back: boolean;
}

/** The decision of the move of one record. */
export interface MoveDecision {
  readonly ok: boolean;
  /** Why, in one line. */
  readonly why: string;
  /** The join of the move, when the pipeline has the move. */
  readonly via?: string | undefined;
  /** The check of the flow of the move, when the record is of the source stage. */
  readonly flow?: FlowCheck | undefined;
  /** The labels of the new record in the next stage: the target stage. Empty when the move is refused. */
  readonly labels: readonly string[];
  /** The people who read the new record but not the old record. Empty when the move is refused. */
  readonly widens: readonly string[];
}

/** The settings of a plan. */
export interface PipelinePlanOptions {
  /** The members of each new workspace. The plan chooses no person. */
  readonly members: readonly Member[];
  /** The budget of each new workspace. The default is a share of 0, so the sum of the shares does not change. */
  readonly budget?: Budget | undefined;
}

/** What a model needs for a pipeline: the new workspaces, and each new grant or each grant with more access. */
export interface PipelinePlan {
  readonly workspaces: readonly Workspace[];
  /** A grant of a pair that the model has replaces that grant. It keeps each access of the old grant. */
  readonly grants: readonly Grant[];
  /** Each workspace of the model that gets a parent, so that each set of sides keeps one top-level join. Absent: no workspace gets one. */
  readonly parents?: readonly PipelinePlanParent[] | undefined;
}

/** One workspace of the model that gets a parent with a plan. */
export interface PipelinePlanParent {
  readonly workspace: string;
  readonly parent: string;
}

/** This function gives the key of a move: `<from>><to>`. A pipeline has one move for each key. */
export function moveKey(move: Pick<PipelineMove, "from" | "to">): string {
  return `${move.from}>${move.to}`;
}

/** This function gives the place of each stage in the order of the pipeline. The first record of a stage wins. */
function stageOrder(pipeline: Pipeline): ReadonlyMap<string, number> {
  const order = new Map<string, number>();
  pipeline.stages.forEach((stage, index) => {
    if (!order.has(stage.workspace)) order.set(stage.workspace, index);
  });
  return order;
}

/** This function tells if a move goes into an earlier stage. */
function isBack(order: ReadonlyMap<string, number>, move: PipelineMove): boolean {
  const from = order.get(move.from);
  const to = order.get(move.to);
  return from !== undefined && to !== undefined && to < from;
}

/** This function gives the words of each refused part of a flow check. */
function flowWhy(flow: FlowCheck): string {
  return [flow.read, flow.write]
    .filter((decision) => !decision.ok)
    .map((decision) => decision.why)
    .join(" ");
}

/**
 * This function gives each finding of a pipeline on a model: the problems first in the order of the data, then the notes.
 * A caller does not start a pipeline with a problem. The model itself has the checks of `modelProblems`: a caller examines them too.
 */
export function pipelineFindings(model: WorkspaceModel, pipeline: Pipeline): PipelineFinding[] {
  const problems: PipelineFinding[] = [];
  const notes: PipelineFinding[] = [];
  const problem = (code: PipelineFindingCode, subject: string, text: string): void => {
    problems.push({ level: "problem", code, subject, text });
  };
  const note = (code: PipelineFindingCode, subject: string, text: string): void => {
    notes.push({ level: "note", code, subject, text });
  };
  const named = `pipeline "${pipeline.id}"`;
  if (!ID_PATTERN.test(pipeline.id)) problem("pipeline-id", pipeline.id, `${named}: the id must be small letters, digits and "-", 1 to 40 characters.`);
  if (pipeline.stages.length === 0) problem("no-stage", pipeline.id, `${named}: give the pipeline at least one stage.`);
  const order = stageOrder(pipeline);
  const seen = new Set<string>();
  for (const stage of pipeline.stages) {
    const name = `stage "${stage.workspace}"`;
    if (seen.has(stage.workspace)) {
      problem("stage-twice", stage.workspace, `${name}: the stage is there two times. Keep one.`);
      continue;
    }
    seen.add(stage.workspace);
    const workspace = workspaceById(model, stage.workspace);
    if (workspace === undefined) problem("stage-missing", stage.workspace, `${name}: it is not a workspace of the model. Add the workspace, for example with the plan of the pipeline.`);
    if (stage.parent === undefined) continue;
    if (stage.parent === stage.workspace || !order.has(stage.parent)) {
      problem("stage-parent", stage.workspace, `${name}: the parent "${stage.parent}" is not another stage of the pipeline. Add the parent stage, or remove the parent.`);
    } else if (workspace !== undefined && workspace.parent !== stage.parent) {
      problem("stage-parent", stage.workspace, `${name}: the workspace has ${workspace.parent === undefined ? "no parent" : `the parent "${workspace.parent}"`}, not "${stage.parent}". Give the workspace the parent of the stage.`);
    }
  }
  const keys = new Set<string>();
  const needs = new Map<string, Set<string>>();
  const touched = new Set<string>();
  for (const move of pipeline.moves) {
    const key = moveKey(move);
    const name = `move "${key}"`;
    if (keys.has(key)) {
      problem("move-twice", key, `${name}: the move is there two times. Keep one move for each source and target.`);
      continue;
    }
    keys.add(key);
    touched.add(move.from).add(move.to);
    let good = true;
    for (const end of new Set([move.from, move.to])) {
      if (!order.has(end)) {
        problem("move-stage", key, `${name}: "${end}" is not a stage of the pipeline. Add the stage, or change the move.`);
        good = false;
      } else if (workspaceById(model, end) === undefined) {
        good = false;
      }
    }
    if (move.from === move.to) {
      problem("move-self", key, `${name}: a move takes work from one stage into another stage. Change the target.`);
      good = false;
    }
    if (order.has(move.via)) {
      problem("via-stage", key, `${name}: the join "${move.via}" is a stage. An automation of a pipeline runs in a join, not in a stage: give the move a join workspace.`);
      good = false;
    } else if (workspaceById(model, move.via) === undefined) {
      problem("via-missing", key, `${name}: the join "${move.via}" is not a workspace of the model. Add the join, for example with the plan of the pipeline.`);
      good = false;
    }
    if (!good) continue;
    const parent = workspaceById(model, move.via)?.parent;
    if (move.parent !== undefined && parent !== move.parent) {
      const found = workspaceById(model, move.parent) === undefined ? `the parent "${move.parent}" is not a workspace of the model` : `the join "${move.via}" has ${parent === undefined ? "no parent" : `the parent "${parent}"`}, not "${move.parent}"`;
      note("move-parent", key, `${name}: ${found}. Give the join the parent of the move, for example with the plan of the pipeline, or change the move.`);
    }
    const need = needs.get(move.via) ?? new Set<string>();
    needs.set(move.via, need.add(move.from).add(move.to));
    const flow = canFlow(model, move.via, move.from, move.to);
    if (!flow.ok) {
      problem("no-flow", key, `${name}: the join "${move.via}" cannot move data from "${move.from}" into "${move.to}". ${flowWhy(flow)} Give the join a grant that reads the source and a grant that writes the target.`);
      continue;
    }
    const widens = newReaders(model, [move.from], move.to);
    if (widens.length > 0) note("widens", key, `${name}: it shows the data of "${move.from}" to ${widens.join(", ")}, who read "${move.to}" but not "${move.from}". Decide if they can read it.`);
    if (isBack(order, move)) note("back-move", key, `${name}: it goes back into an earlier stage. Keep it only for feedback, and give it its own join under the canonical join of the two stages.`);
  }
  for (const [via, need] of needs) {
    const extra = joinSides(model, via).filter((side) => !need.has(side));
    if (extra.length > 0) note("via-wider", via, `join "${via}": it also reaches ${extra.join(", ")}, which no move of the pipeline needs. Remove those grants, or give the moves a narrow child join.`);
  }
  const family = new Set(pipeline.stages.flatMap((stage) => (stage.parent === undefined ? [] : [stage.workspace, stage.parent])));
  if (order.size > 1) {
    for (const stage of order.keys()) {
      if (!touched.has(stage) && !family.has(stage)) note("stage-alone", stage, `stage "${stage}": no move takes work into it or out of it. Add a move, or remove the stage.`);
    }
  }
  return [...problems, ...notes];
}

/** This function gives the table of a pipeline: one row for each move, in the order of the pipeline. */
export function pipelineTable(model: WorkspaceModel, pipeline: Pipeline): PipelineRow[] {
  const order = stageOrder(pipeline);
  return pipeline.moves.map((move) => ({
    move,
    flow: canFlow(model, move.via, move.from, move.to),
    widens: newReaders(model, [move.from], move.to),
    back: isBack(order, move),
  }));
}

/**
 * This function gives the decision of the move of one record with the labels `labels` from the stage `from` into the stage `to`.
 * It is the check of one step of a workflow in the join, before the step writes the new record. Default deny:
 * - The pipeline must have the move, and its join must not be a stage.
 * - The record must have the label of the source stage.
 * - The join must read the source and write the target (`canFlow`), and it must read each label of the record.
 * The caller first examines the model (`modelProblems`) and the pipeline (`pipelineFindings`), and starts no step on a problem.
 */
export function pipelineMove(model: WorkspaceModel, pipeline: Pipeline, from: string, to: string, labels: readonly string[]): MoveDecision {
  const refuse = (why: string, via?: string, flow?: FlowCheck): MoveDecision => ({ ok: false, why, ...(via === undefined ? {} : { via }), ...(flow === undefined ? {} : { flow }), labels: [], widens: [] });
  const move = pipeline.moves.find((one) => one.from === from && one.to === to);
  if (move === undefined) return refuse(`The pipeline "${pipeline.id}" has no move from "${from}" into "${to}".`);
  const { via } = move;
  if (stageOrder(pipeline).has(via)) return refuse(`The join "${via}" of the move is a stage of the pipeline, so no automation of the pipeline runs in it.`, via);
  if (!labels.includes(from)) return refuse(`The record is not of the stage "${from}": its labels are ${labels.length === 0 ? "none" : labels.join(", ")}.`, via);
  const flow = canFlow(model, via, from, to);
  if (!flow.ok) return refuse(`The join "${via}" cannot move data from "${from}" into "${to}". ${flowWhy(flow)}`, via, flow);
  const unread = [...new Set(labels)].filter((label) => !canAccess(model, via, "read", label).ok);
  if (unread.length > 0) return refuse(`The join "${via}" does not read ${unread.join(", ")}, so it cannot read the record.`, via, flow);
  return { ok: true, why: `The join "${via}" reads "${from}" and writes "${to}".`, via, flow, labels: [to], widens: newReaders(model, labels, to) };
}

/** The key of a grant pair. */
function pairKey(from: string, to: string): string {
  return `${from}\u0000${to}`;
}

/**
 * This function gives what a model needs for a pipeline. It adds each stage and each join that is not a workspace.
 * It also gives each grant that a join needs.
 *
 * - A join reads its source and writes its target. The parent of a join reads and writes the two stages.
 * - Each parent of a join also gets the access of the join, because a child reaches only what its parent reaches.
 * - A join of the model with no parent gets the parent of its move. A second top-level join of the same sides gets the canonical join as its parent.
 * - The plan changes no other field of a workspace of the model. A grant of the plan keeps each access of the grant of its pair.
 */
export function pipelinePlan(model: WorkspaceModel, pipeline: Pipeline, options: PipelinePlanOptions): PipelinePlan {
  const budget = options.budget ?? { share: 0 };
  const added = new Map<string, Workspace>();
  const parents = new Map<string, string>();
  const parentOf = (id: string): string | undefined => parents.get(id) ?? added.get(id)?.parent ?? workspaceById(model, id)?.parent;
  const add = (id: string, title: string, parent: string | undefined): void => {
    if (workspaceById(model, id) !== undefined || added.has(id)) return;
    added.set(id, { id, title, members: [...options.members], budget, ...(parent === undefined ? {} : { parent }) });
  };
  for (const stage of pipeline.stages) add(stage.workspace, stage.title ?? stage.workspace, stage.parent);
  for (const move of pipeline.moves) {
    if (move.parent !== undefined) add(move.parent, `${move.from} and ${move.to}`, undefined);
    add(move.via, move.title ?? `${move.from} to ${move.to}`, move.parent);
  }
  const old = new Map(model.grants.map((grant) => [pairKey(grant.from, grant.to), grant] as const));
  const need = new Map<string, Map<string, Set<GrantAccess>>>();
  /** This function asks for an access of `from`, and for the same access of each parent of it. */
  const want = (from: string, to: string, access: GrantAccess): void => {
    const seen = new Set<string>();
    for (let at: string | undefined = from; at !== undefined && at !== to && !seen.has(at); at = parentOf(at)) {
      seen.add(at);
      const targets = need.get(at) ?? new Map<string, Set<GrantAccess>>();
      need.set(at, targets);
      targets.set(to, (targets.get(to) ?? new Set<GrantAccess>()).add(access));
    }
  };
  /** This function gives a workspace with no parent a parent, and gives the parent each access of the workspace. */
  const nest = (id: string, parent: string): void => {
    const seen = new Set<string>();
    for (let at: string | undefined = parent; at !== undefined && !seen.has(at); at = parentOf(at)) {
      if (at === id) return;
      seen.add(at);
    }
    const space = added.get(id);
    if (space !== undefined) added.set(id, { ...space, parent });
    else parents.set(id, parent);
    for (const grant of model.grants) if (grant.from === id) for (const access of grant.access) want(parent, grant.to, access);
    for (const [to, wanted] of need.get(id) ?? []) for (const access of wanted) want(parent, to, access);
  };
  for (const move of pipeline.moves) {
    want(move.via, move.from, "read");
    want(move.via, move.to, "write");
    if (move.parent === undefined) continue;
    for (const side of [move.from, move.to]) for (const access of ACCESS) want(move.parent, side, access);
    if (parentOf(move.via) === undefined) nest(move.via, move.parent);
  }
  const planOf = (): PipelinePlan => {
    const grants: Grant[] = [];
    for (const [from, targets] of need) {
      for (const [to, wanted] of targets) {
        const have = old.get(pairKey(from, to));
        if (have !== undefined && [...wanted].every((access) => have.access.includes(access))) continue;
        const access = ACCESS.filter((item) => wanted.has(item) || (have?.access.includes(item) ?? false));
        grants.push({ from, to, access, why: have?.why ?? `The moves of the pipeline "${pipeline.id}" through "${from}".` });
      }
    }
    return { workspaces: [...added.values()], grants, ...(parents.size > 0 ? { parents: [...parents].map(([workspace, parent]) => ({ workspace, parent })) } : {}) };
  };
  // A new access can give a workspace the sides of another top-level join. Each turn nests such joins, so the turns end
  for (let plan = planOf(); ; plan = planOf()) {
    const second = secondJoins(withPipelinePlan(model, plan));
    if (second.size === 0) return plan;
    for (const [id, canonical] of second) nest(id, canonical);
  }
}

/** This function gives a copy of the model with a plan: the new workspaces after the others, each grant and each parent of the plan. */
export function withPipelinePlan(model: WorkspaceModel, plan: PipelinePlan): WorkspaceModel {
  const ids = new Set(model.workspaces.map((workspace) => workspace.id));
  const planned = new Map(plan.grants.map((grant) => [pairKey(grant.from, grant.to), grant] as const));
  const parents = new Map((plan.parents ?? []).map(({ workspace, parent }) => [workspace, parent] as const));
  const kept = new Set(model.grants.map((grant) => pairKey(grant.from, grant.to)));
  return {
    ...model,
    workspaces: [...model.workspaces.map((workspace) => (parents.has(workspace.id) ? { ...workspace, parent: parents.get(workspace.id) } : workspace)), ...plan.workspaces.filter((workspace) => !ids.has(workspace.id))],
    grants: [...model.grants.map((grant) => planned.get(pairKey(grant.from, grant.to)) ?? grant), ...plan.grants.filter((grant) => !kept.has(pairKey(grant.from, grant.to)))],
  };
}
