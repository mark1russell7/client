/**
 * `@procedures/gh/dispatch-group`: the concurrency group of a workflow before a dispatch starts a run.
 *
 * A concurrency group of GitHub Actions keeps one run that holds the group and one pending run. A newer pending run cancels
 * the older pending run. With `cancel-in-progress`, a new run also cancels the run that holds the group. With `queue: max`, the
 * group keeps up to 100 pending runs, and a new run cancels none of them. Thus a tool reads the group before it dispatches a workflow.
 *
 * - `dispatchGroups` takes the reader of an expression, and gives the functions that need it. `evaluateExpression` of
 *   `@mark1russell7/conventions` is such a reader. This entry does not import it, so a tool with no dispatch does not load it.
 * - The functions compare the group of the new run with the group of each active run. They read no API: the caller gives the runs.
 */

import { fieldOf } from "@mark1russell7/optional/read";

/** The event of each run that a dispatch starts. */
export const DISPATCH_EVENT = "workflow_dispatch";

/** The value of an expression on an event, as `evaluateExpression` of the conventions gives it. */
export interface GroupExpression {
  /** The parts of a run that the value depends on: `ref`, `commit`, `run` or another name. */
  readonly parts: ReadonlySet<string>;
  /** The truth of the value, or `undefined` when the reader cannot tell. */
  readonly truthy: boolean | undefined;
  /** The text of a value that the reader knows. */
  readonly text?: string | undefined;
}

/** The reader of an expression on an event. It gives `undefined` for an expression that it cannot parse. */
export type GroupExpressionReader = (body: string, event: string) => GroupExpression | undefined;

/** The `concurrency` of a workflow file. */
export interface GroupConcurrency {
  /** The group as text, with its expressions. */
  readonly group: string;
  /** The value of `cancel-in-progress`: true, false or the text of an expression. */
  readonly cancelInProgress: boolean | string;
  /** The value of `queue`. With `max`, the group keeps its pending runs. Absent, or `single`: a newer run replaces the pending run. */
  readonly queue?: string;
}

/** An active run of the workflow, from the runs API of GitHub. */
export interface GroupRun {
  readonly id: number;
  readonly url: string;
  /** The status of the run: `pending` is a run that waits for its group. `queued`, `waiting`, `requested` and `in_progress` hold the group. */
  readonly status: string;
  readonly event: string;
  /** The branch of the run (`head_branch`). */
  readonly branch: string;
  /** The commit of the run (`head_sha`). */
  readonly sha: string;
}

/** The new run of a dispatch: its branch or tag, and its commit when the caller read it. */
export interface DispatchSide {
  readonly ref: string;
  readonly sha: string | null;
}

/** The verdict on a dispatch. */
export type GroupVerdict =
  /** The new run cancels no run and waits for no run. */
  | { readonly kind: "free"; readonly reason: string }
  /**
   * The new run waits as a pending run of the group, behind the runs that hold it. With `queue: "max"`, `behind` also has the pending
   * runs, which come first, and no newer run replaces the new run.
   */
  | { readonly kind: "waits"; readonly behind: readonly GroupRun[]; readonly group: string; readonly queue?: "max" }
  /** The new run cancels `runs`. `behind` has the runs of the group that it does not cancel: the new run waits behind them. */
  | { readonly kind: "cancels"; readonly runs: readonly GroupRun[]; readonly behind: readonly GroupRun[]; readonly group: string; readonly reason: string }
  /** The reader cannot tell if the new run shares the group with these runs, or if it cancels them. */
  | { readonly kind: "unknown"; readonly runs: readonly GroupRun[]; readonly group: string; readonly reason: string };

/** The statuses of a run that is not complete. */
export const ACTIVE_RUN_STATUSES: ReadonlySet<string> = new Set(["pending", "queued", "waiting", "requested", "in_progress"]);

/** The form of the id of a commit. */
const COMMIT_ID = /^[0-9a-f]{40}$/;

/** This function gives the expressions of a text: the body of each `${{ ... }}`. */
function bodiesOf(text: string): string[] {
  const bodies: string[] = [];
  for (let at = text.indexOf("${{"); at >= 0; at = text.indexOf("${{", at)) {
    const end = text.indexOf("}}", at);
    if (end < 0) break;
    bodies.push(text.slice(at + 3, end));
    at = end + 2;
  }
  return bodies;
}

/** The branch name of a ref: `refs/heads/main` and `main` give `main`. */
function branchOf(ref: string): string {
  return ref.startsWith("refs/heads/") ? ref.slice("refs/heads/".length) : ref;
}

/** One side of the comparison: a run, or the new run with no id. */
interface GroupSide {
  readonly event: string;
  readonly ref: string;
  readonly sha: string | null;
  readonly id: number | null;
}

/** The value of a part of a run. A run of a pull request has the ref of its pull request, so it is not equal to the ref of a branch. */
function partOf(part: string, side: GroupSide): string | null {
  if (part === "ref") return side.event.startsWith("pull_request") ? `pull:${side.id ?? "new"}` : `branch:${branchOf(side.ref)}`;
  if (part === "commit") return side.sha;
  return null;
}

/** The functions of `dispatchGroups`. */
export interface DispatchGroups {
  /**
   * This function tells if the new run of a dispatch shares the group `group` with a run. It gives `undefined` when the reader
   * cannot tell. Two runs share the group when each expression of the group gives the same text for both.
   *
   * - An expression with a known text, for example `github.event_name`, gives that text.
   * - An expression that depends on the branch or the commit compares these values.
   * - An expression that depends on the run (`github.run_id`) gives a different text for each run.
   * - An expression that depends on an input cannot be compared: the runs API does not give the inputs of a run.
   */
  readonly sharesGroup: (group: string, side: DispatchSide, run: GroupRun) => boolean | undefined;
  /** This function tells if the new run cancels the run that holds its group. It gives `undefined` when the reader cannot tell. */
  readonly cancelsInProgress: (concurrency: GroupConcurrency) => boolean | undefined;
  /**
   * This function gives the verdict on a dispatch from the `concurrency` of the workflow and its runs. The new run cancels a
   * pending run of the same group, but not in a group with `queue: max`. It cancels a run that holds the group only when
   * `cancel-in-progress` is true on a dispatch.
   */
  readonly dispatchVerdict: (concurrency: GroupConcurrency | null, side: DispatchSide, runs: readonly GroupRun[]) => GroupVerdict;
  /** This function tells if the verdict needs the commit of the new run: the group depends on the commit on a dispatch. */
  readonly groupNeedsCommit: (concurrency: GroupConcurrency | null) => boolean;
}

/** This function gives the functions of a dispatch with the expression reader `evaluate`. */
export function dispatchGroups(evaluate: GroupExpressionReader): DispatchGroups {
  const sharesGroup = (group: string, side: DispatchSide, run: GroupRun): boolean | undefined => {
    const mine: GroupSide = { event: DISPATCH_EVENT, ref: side.ref, sha: side.sha, id: null };
    const theirs: GroupSide = { event: run.event, ref: run.branch, sha: run.sha, id: run.id };
    let unknown = false;
    for (const body of bodiesOf(group)) {
      const a = evaluate(body, mine.event);
      const b = evaluate(body, theirs.event);
      if (a === undefined || b === undefined) {
        unknown = true;
        continue;
      }
      if (a.parts.has("run") || b.parts.has("run")) return false;
      if (a.text !== undefined && b.text !== undefined) {
        if (a.text !== b.text) return false;
        continue;
      }
      if ([...a.parts].sort().join(",") !== [...b.parts].sort().join(",")) return false;
      for (const part of a.parts) {
        const x = partOf(part, mine);
        const y = partOf(part, theirs);
        if (x === null || y === null) unknown = true;
        else if (x !== y) return false;
      }
    }
    return unknown ? undefined : true;
  };

  const cancelsInProgress = ({ cancelInProgress: value }: GroupConcurrency): boolean | undefined => {
    if (typeof value === "boolean") return value;
    const text = value.trim();
    if (text.startsWith("${{") && text.endsWith("}}")) return evaluate(text.slice(3, -2), DISPATCH_EVENT)?.truthy;
    if (/^true$/i.test(text)) return true;
    return /^false$/i.test(text) ? false : undefined;
  };

  const dispatchVerdict = (concurrency: GroupConcurrency | null, side: DispatchSide, runs: readonly GroupRun[]): GroupVerdict => {
    if (concurrency === null) return { kind: "free", reason: "the workflow has no concurrency group" };
    const { group } = concurrency;
    const active = runs.filter((run) => ACTIVE_RUN_STATUSES.has(run.status));
    const same: GroupRun[] = [];
    const unsure: GroupRun[] = [];
    for (const run of active) {
      const shares = sharesGroup(group, side, run);
      if (shares === true) same.push(run);
      else if (shares === undefined) unsure.push(run);
    }
    const pending = same.filter((run) => run.status === "pending");
    const holding = same.filter((run) => run.status !== "pending");
    const cancel = cancelsInProgress(concurrency);
    const { queue = "single" } = concurrency;
    if (pending.length > 0 && cancel !== true && queue !== "single" && queue !== "max") {
      return { kind: "unknown", runs: pending, group, reason: "the reader does not know the value of queue, so it cannot tell if the group keeps its pending runs" };
    }
    // GitHub does not permit queue: max together with cancel-in-progress, so cancel-in-progress decides.
    const keeps = queue === "max" && cancel !== true;
    if ((!keeps && pending.length > 0) || (holding.length > 0 && cancel === true)) {
      const reason = pending.length > 0 ? "a new run of a group replaces its pending run" : "the group has cancel-in-progress on a dispatch";
      return { kind: "cancels", runs: [...pending, ...(cancel === true ? holding : [])], behind: cancel === true ? [] : holding, group, reason };
    }
    if (holding.length > 0 && cancel === undefined) return { kind: "unknown", runs: holding, group, reason: "an expression gives cancel-in-progress, and the reader cannot tell its value on a dispatch" };
    if (unsure.length > 0) return { kind: "unknown", runs: unsure, group, reason: "the group depends on an input or a context that the runs API does not give" };
    if (keeps && same.length > 0) return { kind: "waits", behind: [...pending, ...holding], group, queue: "max" };
    if (holding.length > 0) return { kind: "waits", behind: holding, group };
    return { kind: "free", reason: active.length === 0 ? "no run of the workflow is active" : "no active run shares the group" };
  };

  const groupNeedsCommit = (concurrency: GroupConcurrency | null): boolean =>
    concurrency !== null && bodiesOf(concurrency.group).some((body) => evaluate(body, DISPATCH_EVENT)?.parts.has("commit") === true);

  return { sharesGroup, cancelsInProgress, dispatchVerdict, groupNeedsCommit };
}

/**
 * This function tells if a dispatch with inputs waits as a pending run that another run can replace. It gives the run to wait on,
 * or `null` when the dispatch can start.
 *
 * - A newer run of the group cancels the pending run, and the inputs of the dispatch are then lost with no error.
 * - A dispatch with no input loses nothing: the run that replaces it has the same defaults.
 * - A group with `queue: max` keeps its pending runs, so there is no risk.
 * - `pending: true` accepts the risk.
 */
export function pendingInputsRisk(verdict: GroupVerdict | null, inputs: readonly string[], pending = false): GroupRun | null {
  if (pending || inputs.length === 0 || verdict?.kind !== "waits" || verdict.queue === "max") return null;
  return verdict.behind.at(-1) ?? null;
}

/**
 * This function gives the runs to cancel before a dispatch that replaces its group: each active run that shares the group.
 *
 * - The pending runs come first. When the run that holds the group ends first, GitHub starts the pending run, and the new run waits again.
 * - A verdict of the kind `unknown` gives no run: the reader cannot tell that the run is of the same group.
 */
export function replacedRuns(verdict: GroupVerdict | null): readonly GroupRun[] {
  if (verdict?.kind === "cancels") return [...verdict.runs, ...verdict.behind];
  return verdict?.kind === "waits" ? verdict.behind : [];
}

/** An active run of a branch, with the workflow and the repository of its head. */
export interface BranchRun extends GroupRun {
  /** The id of the workflow of the run. */
  readonly workflow: number;
  /** The repository of the head (`head_repository.full_name`). A pull request of a fork can have a branch with the same name. */
  readonly headRepo: string;
}

/** The dispatch that drops the runs of a replaced commit: its repository, its workflow, its branch, and the head commit of the branch. */
export interface DropSide {
  readonly repo: string;
  readonly workflow: number;
  readonly ref: string;
  readonly head: string;
  /** The branches that drop nothing, because each of their commits gets a result. The default is `main`. */
  readonly keep?: readonly string[] | undefined;
}

/**
 * This function gives the active runs of a branch that belong to a replaced commit. A push with `[skip ci]` starts no run, so the
 * concurrency group of the pull request drops nothing, and the runs of the old commit continue.
 *
 * - A run of a pull request goes, for each workflow: its commit is no longer the head.
 * - A dispatched run goes only when it is of the same workflow.
 * - A run of the head commit, a run of a fork and a run of another event stay.
 * - A branch of `keep` drops nothing. A head that is no commit id drops nothing.
 *
 * The caller reads `runs` before it reads the head. Thus a run of a newer push has the head commit, or it is not in the list.
 */
export function droppedRuns(runs: readonly BranchRun[], side: DropSide): readonly BranchRun[] {
  const branch = branchOf(side.ref);
  if ((side.keep ?? ["main"]).includes(branch) || !COMMIT_ID.test(side.head)) return [];
  return runs.filter(
    (run) =>
      ACTIVE_RUN_STATUSES.has(run.status) &&
      run.branch === branch &&
      run.headRepo.toLowerCase() === side.repo.toLowerCase() &&
      COMMIT_ID.test(run.sha) &&
      run.sha !== side.head &&
      (run.event === "pull_request" || (run.event === DISPATCH_EVENT && run.workflow === side.workflow)),
  );
}

/** The parts of a workflow file that `workflowGroups` reads, as `parseWorkflow` of the conventions gives them. */
export interface GroupWorkflow {
  readonly concurrency: GroupConcurrency | null;
  readonly jobs: readonly { readonly id: string; readonly concurrency: GroupConcurrency | null }[];
}

/** The groups of a workflow file: the group of the workflow, and the ids of the jobs with a group of their own. */
export interface WorkflowGroups {
  readonly concurrency: GroupConcurrency | null;
  readonly jobGroups: readonly string[];
}

/**
 * This function gives the groups of a parsed workflow file. `document` is the plain YAML document of the same file. The reader of the
 * conventions does not give `concurrency.queue`, so the function takes it from the document.
 */
export function workflowGroups(workflow: GroupWorkflow, document?: unknown): WorkflowGroups {
  const queue = fieldOf(fieldOf(document, "concurrency"), "queue");
  const concurrency = workflow.concurrency === null || queue === undefined || queue === null ? workflow.concurrency : { ...workflow.concurrency, queue: String(queue) };
  return { concurrency, jobGroups: workflow.jobs.filter((job) => job.concurrency !== null).map((job) => job.id) };
}
