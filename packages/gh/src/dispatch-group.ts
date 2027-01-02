/**
 * `@procedures/gh/dispatch-group`: the concurrency group of a workflow before a dispatch starts a run.
 *
 * A concurrency group of GitHub Actions keeps one run that holds the group and one pending run. A newer pending run cancels
 * the older pending run. With `cancel-in-progress`, a new run also cancels the run that holds the group. Thus a tool reads the
 * group before it dispatches a workflow.
 *
 * - `dispatchGroups` takes the reader of an expression, and gives the functions that need it. `evaluateExpression` of
 *   `@mark1russell7/conventions` is such a reader. This entry does not import it, so a tool with no dispatch does not load it.
 * - The functions give the reader the values of each run that the runs API gives, for example the branch for `github.ref_name`. Then
 *   they compare the texts of the group with no case, as GitHub does.
 * - The functions compare the group of the new run with the group of each active run. They read no API: the caller gives the runs.
 */

import { OPEN_RUN_STATES } from "./open-runs.js";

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

/**
 * The reader of an expression on an event. It gives `undefined` for an expression that it cannot parse. The functions of this module
 * give no `repository`. `known` gives the value of a context path in lower case, or `undefined` for a path with no known value. A reader can
 * leave `known` out. Then it cannot compare an expression that names the head branch of a pull request.
 */
export type GroupExpressionReader = (body: string, event: string, repository?: string, known?: (path: string) => string | undefined) => GroupExpression | undefined;

/** The `concurrency` of a workflow file. */
export interface GroupConcurrency {
  /** The group as text, with its expressions. */
  readonly group: string;
  /** The value of `cancel-in-progress`: true, false or the text of an expression. */
  readonly cancelInProgress: boolean | string;
}

/** An active run of the workflow, from the runs API of GitHub. */
export interface GroupRun {
  readonly id: number;
  readonly url: string;
  /** The status of the run: `pending` is a run that waits for its group. `queued`, `waiting`, `requested` and `in_progress` hold the group. */
  readonly status: string;
  readonly event: string;
  /** The branch or the tag of the run (`head_branch`). For a pull request, it is the head branch. */
  readonly branch: string;
  /** The base branch of the pull request of the run, when the caller read it. */
  readonly base?: string | undefined;
  /** The commit of the run (`head_sha`). */
  readonly sha: string;
}

/** The new run of a dispatch: its branch or tag, and its commit when the caller read it. A full ref (`refs/tags/v1`) tells a tag from a branch. */
export interface DispatchSide {
  readonly ref: string;
  readonly sha: string | null;
}

/** The verdict on a dispatch. */
export type GroupVerdict =
  /** The new run cancels no run and waits for no run. */
  | { readonly kind: "free"; readonly reason: string }
  /** The new run waits as the pending run of the group, behind the runs that hold it. */
  | { readonly kind: "waits"; readonly behind: readonly GroupRun[]; readonly group: string }
  /** The new run cancels `runs`. `behind` has the runs of the group that it does not cancel: the new run waits behind them. */
  | {
      readonly kind: "cancels";
      readonly runs: readonly GroupRun[];
      readonly behind: readonly GroupRun[];
      /** The runs that hold the group, when the reader cannot tell if `cancel-in-progress` is true. The new run cancels them or waits behind them. */
      readonly mayCancel?: readonly GroupRun[] | undefined;
      /** The active runs that the reader cannot place in a group. */
      readonly unsure?: readonly GroupRun[] | undefined;
      readonly group: string;
      readonly reason: string;
    }
  /** The reader cannot tell if the new run shares the group with these runs, or if it cancels them. */
  | { readonly kind: "unknown"; readonly runs: readonly GroupRun[]; readonly group: string; readonly reason: string };

/** The statuses of a run that is not complete. */
export const ACTIVE_RUN_STATUSES: ReadonlySet<string> = new Set(OPEN_RUN_STATES);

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

/** The kind of a ref, as the folder of its full name. */
type RefKind = "heads" | "tags";

/** One side of the comparison: a run, or the new run. */
interface GroupSide {
  readonly event: string;
  /** The name of the branch or the tag. It is empty when the API gives none. */
  readonly name: string;
  /** The kind of the ref, or `undefined` when the run does not tell it. */
  readonly kind: RefKind | undefined;
  readonly base: string | undefined;
  readonly sha: string | null;
}

/** The events whose `github.ref` is the merge ref of the pull request. */
const MERGE_REF_EVENTS: ReadonlySet<string> = new Set(["pull_request", "pull_request_review", "pull_request_review_comment"]);
/** The event of a pull request that runs on the base branch. */
const BASE_EVENT = "pull_request_target";
/** The events that run on a branch or on a tag. The runs API gives only the name. Each other event runs on a branch, or on a tag for a release. */
const ANY_REF_EVENTS: ReadonlySet<string> = new Set(["push", DISPATCH_EVENT, "create", "deployment", "deployment_status"]);

/** This function gives the side of the new run. A name with no folder does not tell its kind. */
function dispatchSide({ ref, sha }: DispatchSide): GroupSide {
  const [, kind, name] = /^refs\/(heads|tags)\/(.+)$/.exec(ref) ?? [];
  return { event: DISPATCH_EVENT, name: name ?? ref, kind: kind as RefKind | undefined, base: undefined, sha };
}

/** This function gives the side of an active run. */
function runSide(run: GroupRun): GroupSide {
  const kind = ANY_REF_EVENTS.has(run.event) ? undefined : run.event === "release" ? "tags" : "heads";
  return { event: run.event, name: run.branch, kind, base: run.base, sha: run.sha };
}

/**
 * This function gives the value of a context path on a side, or `undefined` when the runs API does not give it. The number of a pull
 * request has the text `?`, which no ref name can have. Thus a text with it is never equal to the text of a dispatch.
 */
function knownValue(path: string, side: GroupSide, kind: RefKind): string | undefined {
  const name = side.name === "" ? undefined : side.name;
  const merge = MERGE_REF_EVENTS.has(side.event);
  const pull = merge || side.event === BASE_EVENT;
  switch (path) {
    case "github.ref_name":
      return merge ? "?/merge" : pull ? side.base : name;
    case "github.ref": {
      const branch = pull ? side.base : name;
      return merge ? "refs/pull/?/merge" : branch === undefined ? undefined : `refs/${pull ? "heads" : kind}/${branch}`;
    }
    case "github.head_ref":
    case "github.event.pull_request.head.ref":
      return pull ? name : "";
    case "github.base_ref":
    case "github.event.pull_request.base.ref":
      return pull ? side.base : "";
    case "github.event.number":
    case "github.event.pull_request.number":
      return pull ? "?" : "";
    case "github.event.pull_request.head.sha":
      return pull ? (side.sha ?? undefined) : "";
    case "github.sha":
      // The commit of a pull request run is a merge commit or the commit of the base branch. The API gives the head commit.
      return pull ? undefined : (side.sha ?? undefined);
    default:
      return undefined;
  }
}

/** The names in an expression that depend on the pull request, and not on the ref of the run. */
const PULL_NAMES = /head_ref|base_ref|pull_request|event\s*\.\s*number/i;

/** This function gives the value of a part of a side for an expression with no text, or `null` when the side does not tell it. */
function partOf(part: string, body: string, side: GroupSide, kind: RefKind): string | null {
  if (part === "ref" && PULL_NAMES.test(body) && side.event.startsWith("pull_request")) return null;
  if (part === "ref") return knownValue("github.ref", side, kind) ?? null;
  return part === "commit" ? (knownValue("github.sha", side, kind) ?? null) : null;
}

/** This function tells if an expression has only the value of one part. */
const only = (value: GroupExpression, part: string): boolean => value.parts.size === 1 && value.parts.has(part);

/** This function tells if two values of one expression are equal. It gives `undefined` when a value is missing. */
function sameValue(body: string, a: GroupExpression, b: GroupExpression, mine: GroupSide, theirs: GroupSide, kinds: readonly [RefKind, RefKind]): boolean | undefined {
  if (a.text !== undefined && b.text !== undefined) return a.text.toLowerCase() === b.text.toLowerCase();
  if (a.parts.has("run") || b.parts.has("run")) return false;
  // A commit is not equal to a ref or to another text that has not the form of a commit.
  for (const [x, y] of [[a, b], [b, a]] as const) {
    if (x.text === undefined && only(x, "commit") && (y.text === undefined ? only(y, "ref") : !COMMIT_ID.test(y.text.toLowerCase()))) return false;
  }
  if (a.text !== undefined || b.text !== undefined || [...a.parts].sort().join(",") !== [...b.parts].sort().join(",")) return undefined;
  let same: boolean | undefined = true;
  for (const part of a.parts) {
    const x = partOf(part, body, mine, kinds[0]);
    const y = partOf(part, body, theirs, kinds[1]);
    if (x === null || y === null) same = undefined;
    else if (x.toLowerCase() !== y.toLowerCase()) return false;
  }
  return same;
}

/** The functions of `dispatchGroups`. */
export interface DispatchGroups {
  /**
   * This function tells if the new run of a dispatch shares the group `group` with a run. It gives `undefined` when the reader
   * cannot tell. Two runs share the group when each expression of the group gives the same text for both.
   *
   * - An expression with a known text, for example `github.event_name`, gives that text.
   * - An expression that depends on the branch or the commit compares these values, with no case.
   * - A run of a pull request has the ref of its pull request, and its head branch for `github.head_ref`. A run of `pull_request_target`
   *   has the ref of its base branch. The runs API does not give the commit of `github.sha` for these runs, so a group of it gives `undefined`.
   * - A tag and a branch of one name are different, when the events tell the kinds.
   * - An expression that depends on the run (`github.run_id`) gives a different text for each run.
   * - An expression that depends on an input cannot be compared: the runs API does not give the inputs of a run.
   */
  readonly sharesGroup: (group: string, side: DispatchSide, run: GroupRun) => boolean | undefined;
  /** This function tells if the new run cancels the run that holds its group. It gives `undefined` when the reader cannot tell. */
  readonly cancelsInProgress: (concurrency: GroupConcurrency) => boolean | undefined;
  /**
   * This function gives the verdict on a dispatch from the `concurrency` of the workflow and its runs. The new run cancels a
   * pending run of the same group. It cancels a run that holds the group only when `cancel-in-progress` is true on a dispatch.
   */
  readonly dispatchVerdict: (concurrency: GroupConcurrency | null, side: DispatchSide, runs: readonly GroupRun[]) => GroupVerdict;
  /** This function tells if the verdict needs the commit of the new run: the group depends on the commit on a dispatch. */
  readonly groupNeedsCommit: (concurrency: GroupConcurrency | null) => boolean;
}

/** This function gives the functions of a dispatch with the expression reader `evaluate`. */
export function dispatchGroups(evaluate: GroupExpressionReader): DispatchGroups {
  /** This function reads an expression with the values of a side. An expression with no text then gives its parts, as with no value. */
  const valueOf = (body: string, side: GroupSide, kind: RefKind): GroupExpression | undefined => {
    const value = evaluate(body, side.event, undefined, (path) => knownValue(path, side, kind));
    return value === undefined || value.text !== undefined ? value : evaluate(body, side.event);
  };

  const sharesGroup = (group: string, side: DispatchSide, run: GroupRun): boolean | undefined => {
    const mine = dispatchSide(side);
    const theirs = runSide(run);
    // A side that does not tell its kind takes the kind of the other side. With no kind at all, both are branches.
    const kinds = [mine.kind ?? theirs.kind ?? "heads", theirs.kind ?? mine.kind ?? "heads"] as const;
    let unknown = false;
    for (const body of bodiesOf(group)) {
      const a = valueOf(body, mine, kinds[0]);
      const b = valueOf(body, theirs, kinds[1]);
      const same = a === undefined || b === undefined ? undefined : sameValue(body, a, b, mine, theirs, kinds);
      if (same === false) return false;
      if (same === undefined) unknown = true;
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
    if (pending.length > 0 || (holding.length > 0 && cancel === true)) {
      const reason = pending.length > 0 ? "a new run of a group replaces its pending run" : "the group has cancel-in-progress on a dispatch";
      return {
        kind: "cancels",
        runs: [...pending, ...(cancel === true ? holding : [])],
        behind: cancel === false ? holding : [],
        ...(cancel === undefined && holding.length > 0 ? { mayCancel: holding } : {}),
        ...(unsure.length > 0 ? { unsure } : {}),
        group,
        reason,
      };
    }
    if (holding.length > 0 && cancel === undefined) return { kind: "unknown", runs: holding, group, reason: "an expression gives cancel-in-progress, and the reader cannot tell its value on a dispatch" };
    if (unsure.length > 0) return { kind: "unknown", runs: unsure, group, reason: "the group depends on an input or a context that the runs API does not give" };
    if (holding.length > 0) return { kind: "waits", behind: holding, group };
    return { kind: "free", reason: active.length === 0 ? "no run of the workflow is active" : "no active run shares the group" };
  };

  const groupNeedsCommit = (concurrency: GroupConcurrency | null): boolean => {
    // The text of the group has this commit when the reader takes values. A reader that takes none gives the parts.
    const sha = "0".repeat(40);
    return (
      concurrency !== null &&
      bodiesOf(concurrency.group).some((body) => {
        const value = valueOf(body, dispatchSide({ ref: "a", sha }), "heads");
        return value?.text?.includes(sha) === true || value?.parts.has("commit") === true;
      })
    );
  };

  return { sharesGroup, cancelsInProgress, dispatchVerdict, groupNeedsCommit };
}

/**
 * This function tells if a dispatch with inputs waits as a pending run that another run can replace. It gives the run to wait on,
 * or `null` when the dispatch can start.
 *
 * - A newer run of the group cancels the pending run, and the inputs of the dispatch are then lost with no error.
 * - A dispatch with no input loses nothing: the run that replaces it has the same defaults.
 * - `pending: true` accepts the risk.
 */
export function pendingInputsRisk(verdict: GroupVerdict | null, inputs: readonly string[], pending = false): GroupRun | null {
  if (pending || inputs.length === 0 || verdict?.kind !== "waits") return null;
  return verdict.behind.at(-1) ?? null;
}

/**
 * This function gives the runs to cancel before a dispatch that replaces its group: each active run that shares the group.
 *
 * - The pending runs come first. When the run that holds the group ends first, GitHub starts the pending run, and the new run waits again.
 * - A verdict of the kind `unknown` gives no run: the reader cannot tell that the run is of the same group.
 */
export function replacedRuns(verdict: GroupVerdict | null): readonly GroupRun[] {
  if (verdict?.kind === "cancels") return [...verdict.runs, ...verdict.behind, ...(verdict.mayCancel ?? [])];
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
  /** The branches that drop nothing, because each of their commits gets a result. A full ref (`refs/heads/main`) is right too. The default is `main`. */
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
  if ((side.keep ?? ["main"]).map(branchOf).includes(branch) || !COMMIT_ID.test(side.head)) return [];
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

/** This function gives the groups of a parsed workflow file. */
export function workflowGroups(workflow: GroupWorkflow): WorkflowGroups {
  return { concurrency: workflow.concurrency, jobGroups: workflow.jobs.filter((job) => job.concurrency !== null).map((job) => job.id) };
}
