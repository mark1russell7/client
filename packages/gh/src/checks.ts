/**
 * The checks of the head of a pull request: which results count, and the verdict of all of them. This module has pure functions only,
 * and it imports no other module.
 *
 * GitHub keeps the checks of each run on a head. Its rollup is red for a cancelled run also when a later run of the same workflow
 * passed. The functions of this module read only the newest run.
 *
 * - `checkVerdict` reads the field `statusCheckRollup` of `gh pr view --json`.
 * - `rollupState` and `effectiveRollupState` read the rollup of a GraphQL query with the fields of `ROLLUP_SELECTION`.
 */

/** One entry of the statusCheckRollup of `gh pr view`: a check run of a workflow run, or a commit status. */
export interface RollupCheck {
  readonly __typename?: string;
  readonly workflowName?: string;
  readonly detailsUrl?: string;
  readonly startedAt?: string;
  readonly [field: string]: unknown;
}

const RUN_ID = /\/actions\/runs\/(\d+)/;
const runIdOf = (c: RollupCheck): number | null => {
  const m = RUN_ID.exec(String(c.detailsUrl ?? ""));
  return m ? Number(m[1]) : null;
};

/**
 * This function keeps, for each workflow, only the checks of its newest run on the head. The rollup keeps the checks of
 * each workflow run on the head, because each run is its own check suite. Thus a cancelled run stays in
 * the rollup after the next runs passed.
 *
 * A newest run that failed still fails. The newest run has the largest run id (from detailsUrl). A check without a
 * workflow name or a run id, and a commit status, stay as they are.
 */
export function latestChecks<C extends RollupCheck>(checks: readonly C[]): C[] {
  const newest = new Map<string, number>();
  for (const c of checks) {
    const id = runIdOf(c);
    if (!c.workflowName || id === null) continue;
    newest.set(c.workflowName, Math.max(newest.get(c.workflowName) ?? id, id));
  }
  return checks.filter((c) => {
    const id = runIdOf(c);
    return !c.workflowName || id === null || newest.get(c.workflowName) === id;
  });
}

/** The time of a field in ms, or undefined. gh writes the year 1 for a time that is not there. */
const timeOf = (value: unknown): number | undefined => {
  const at = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return at > 0 ? at : undefined;
};

/**
 * The time of the result of a check: its end, or its start while the run is in progress. A run that waits for a runner has no
 * time, and it counts as the newest. A complete check with no time counts as the oldest.
 */
function resultAt(c: RollupCheck): number {
  const pending = typeof c["status"] === "string" && c["status"].toUpperCase() !== "COMPLETED";
  if (pending) return timeOf(c.startedAt) ?? Number.POSITIVE_INFINITY;
  return timeOf(c["completedAt"]) ?? timeOf(c.startedAt) ?? Number.NEGATIVE_INFINITY;
}

/** The name of a check: the name of a check run, or the context of a commit status. */
export function checkName(c: RollupCheck): string {
  for (const name of [c["name"], c["context"]]) if (typeof name === "string") return name;
  return "a check";
}

/**
 * This function keeps only the newest result of each check name of a workflow, in the order of the list. The rollup keeps each
 * run of a head, so a red run and a newer green run of one job are two entries. Of two results with the same time, the first entry stays.
 *
 * `latestChecks` keeps the newest run of a workflow with all its jobs. A newest run that skipped its jobs hides a red job there,
 * and it does not hide one here.
 */
export function newestResults<C extends RollupCheck>(checks: readonly C[]): C[] {
  const newest = new Map<string, C>();
  for (const c of checks) {
    const key = JSON.stringify([c.workflowName ?? "", checkName(c)]);
    const kept = newest.get(key);
    if (kept === undefined || resultAt(c) > resultAt(kept)) newest.set(key, c);
  }
  const kept = new Set(newest.values());
  return checks.filter((c) => kept.has(c));
}

/** The verdict of the checks of one head: `none` when the rollup has no check. */
export type CheckVerdictWord = "passed" | "failed" | "pending" | "no-read" | "none";

/** The verdict of the checks of one head, with the names behind it. */
export interface CheckVerdict {
  readonly verdict: CheckVerdictWord;
  /** The names of the newest checks that failed, a cancelled check with no newer run included. */
  readonly failed: readonly string[];
  /** The names of the newest checks that are not complete. */
  readonly pending: readonly string[];
  /** The count of the entries that the reader cannot read: not an object, or a state or conclusion that it does not know. */
  readonly unread: number;
  /** The count of the checks of an older run that a newer run of the same workflow replaces. */
  readonly superseded: number;
  /** The count of the cancelled checks in `superseded`: the cancelled copies of a duplicate event. */
  readonly cancelledCopies: number;
}

const CHECK_PASS: ReadonlySet<string> = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);
const CHECK_FAIL: ReadonlySet<string> = new Set(["FAILURE", "CANCELLED", "TIMED_OUT", "STARTUP_FAILURE", "ACTION_REQUIRED", "STALE"]);
const CHECK_OPEN: ReadonlySet<string> = new Set(["QUEUED", "IN_PROGRESS", "WAITING", "PENDING", "REQUESTED"]);
const STATUS_PASS: ReadonlySet<string> = new Set(["SUCCESS"]);
const STATUS_FAIL: ReadonlySet<string> = new Set(["FAILURE", "ERROR"]);
const STATUS_OPEN: ReadonlySet<string> = new Set(["PENDING", "EXPECTED"]);

const upper = (value: unknown): string | undefined => (typeof value === "string" ? value.toUpperCase() : undefined);
/** A commit status: its type name says so, or it has a state or a context and no status of a check run. */
const isStatusContext = (c: RollupCheck): boolean => c.__typename === "StatusContext" || (c["status"] === undefined && (typeof c["context"] === "string" || c["state"] !== undefined));

/** The state of one check: pass, fail, open, or undefined when the reader does not know its state. */
type CheckWord = "pass" | "fail" | "open" | undefined;

/** The state of a commit status. */
function statusWord(value: unknown): CheckWord {
  const state = upper(value) ?? "";
  return STATUS_PASS.has(state) ? "pass" : STATUS_FAIL.has(state) ? "fail" : STATUS_OPEN.has(state) ? "open" : undefined;
}

/** The state of a complete check run. */
function conclusionWord(value: unknown): CheckWord {
  const conclusion = upper(value) ?? "";
  return CHECK_PASS.has(conclusion) ? "pass" : CHECK_FAIL.has(conclusion) ? "fail" : undefined;
}

/** The state of one entry of a `statusCheckRollup` of `gh`. */
function stateOf(c: RollupCheck): CheckWord {
  if (isStatusContext(c)) return statusWord(c["state"]);
  const status = upper(c["status"]);
  if (status === undefined) return undefined;
  if (status !== "COMPLETED") return CHECK_OPEN.has(status) ? "open" : undefined;
  return conclusionWord(c["conclusion"]);
}

/**
 * This function gives the verdict of the checks of one head. Only the newest run of each
 * workflow counts (`latestChecks`). Two events of one push give two runs, and a concurrency group cancels one of them. A cancelled
 * check with a newer run of the same workflow does not count.
 *
 * A failed or cancelled check with no newer run is a fail. A check with no newer run that is not complete is pending. An entry
 * that the reader cannot read gives `no-read`, and only a fail is stronger. A rollup that is not a list is one entry it cannot read.
 */
export function checkVerdict(rollup: unknown): CheckVerdict {
  if (!Array.isArray(rollup)) return { verdict: "no-read", failed: [], pending: [], unread: 1, superseded: 0, cancelledCopies: 0 };
  const entries: unknown[] = rollup;
  const checks = entries.filter((c): c is RollupCheck => c !== null && typeof c === "object" && !Array.isArray(c));
  const newest = latestChecks(checks);
  const kept = new Set(newest);
  const old = checks.filter((c) => !kept.has(c));
  const failed: string[] = [];
  const pending: string[] = [];
  let unread = entries.length - checks.length;
  for (const c of newest) {
    const state = stateOf(c);
    if (state === undefined) unread += 1;
    else if (state === "fail") failed.push(checkName(c));
    else if (state === "open") pending.push(checkName(c));
  }
  const verdict: CheckVerdictWord = failed.length ? "failed" : unread ? "no-read" : pending.length ? "pending" : newest.length ? "passed" : "none";
  const cancelledCopies = old.filter((c) => !isStatusContext(c) && upper(c["conclusion"]) === "CANCELLED").length;
  return { verdict, failed: [...new Set(failed)], pending: [...new Set(pending)], unread, superseded: old.length, cancelledCopies };
}

/** A check of a commit, as the GraphQL rollup gives it: a check run (`name`, `conclusion`) or a commit status (`context`, `state`). */
export interface RollupContext {
  name?: string;
  conclusion?: string | null;
  startedAt?: string | null;
  context?: string;
  state?: string;
  createdAt?: string | null;
}

/** The state of one check of a GraphQL rollup, with the words of `checkVerdict`. A check run with no conclusion is not complete. */
function contextWord(c: RollupContext): CheckWord {
  if (c.conclusion === undefined && c.state !== undefined) return statusWord(c.state);
  return c.conclusion ? conclusionWord(c.conclusion) : "open";
}

/** The time of a check, in ms. A check that is open and has no time waits for a runner, so it is the newest. Each other check with no time is the oldest. */
function contextAt(c: RollupContext): number {
  return timeOf(c.startedAt) ?? timeOf(c.createdAt) ?? (contextWord(c) === "open" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
}

/**
 * This function gives the state of the checks of a commit from the newest run of each check name. A later run replaces
 * an earlier run of the same name. So a cancelled run is not red when a later run passed. The rollup state of GitHub
 * counts each run, and gives FAILURE there. Of two runs with the same time, the later entry stays.
 *
 * The state is FAILURE, UNREAD, PENDING, SUCCESS or NONE. UNREAD tells that a check is null, or that its conclusion or its state is
 * a word that the function does not know. Only FAILURE is stronger. The list `failed` gives the names of the red checks.
 */
export function newestState(contexts: readonly (RollupContext | null)[]): { state: string; failed: string[] } {
  if (contexts.length === 0) return { state: "NONE", failed: [] };
  const newest = new Map<string, RollupContext>();
  let unread = false;
  for (const c of contexts) {
    if (c === null) {
      unread = true;
      continue;
    }
    const key = c.name ?? c.context ?? "?";
    const old = newest.get(key);
    if (!old || contextAt(c) >= contextAt(old)) newest.set(key, c);
  }
  const failed: string[] = [];
  let pending = false;
  for (const [key, c] of newest) {
    const word = contextWord(c);
    if (word === "fail") failed.push(key);
    else if (word === undefined) unread = true;
    else if (word === "open") pending = true;
  }
  return { state: failed.length > 0 ? "FAILURE" : unread ? "UNREAD" : pending ? "PENDING" : "SUCCESS", failed };
}

/** The status check rollup of the head commit of a PR: its state, and one page of its contexts with their count. */
export interface StateRollup {
  state: string;
  contexts: { totalCount?: number; pageInfo?: { hasNextPage: boolean; endCursor: string | null }; nodes: RollupContext[] };
}

/**
 * The GraphQL fields of the status check rollup that `rollupState` reads: one page of 100 checks, their count and the cursor of
 * the next page. A query puts this text in the selection of a commit. `readRollupState` of `@procedures/gh/rollup` reads the next pages.
 */
export const ROLLUP_SELECTION: string = "statusCheckRollup { state contexts(first: 100) { totalCount pageInfo { hasNextPage endCursor } nodes { ... on CheckRun { name conclusion startedAt } ... on StatusContext { context state createdAt } } } }";

/**
 * This function gives the state of a rollup with newestState. A rollup with more contexts than its page is no read: a red
 * check past the cut does not count. Then the state is UNREAD with no failed names, so the PR waits. A null check also gives UNREAD.
 */
export function rollupState(roll: StateRollup | null | undefined): { state: string; failed: string[] } {
  if (!roll) return { state: "NONE", failed: [] };
  if (roll.contexts.totalCount !== roll.contexts.nodes.length) return { state: "UNREAD", failed: [] };
  return newestState(roll.contexts.nodes);
}

/** The states of a rollup that count as red. */
const RED_ROLLUP: ReadonlySet<string> = new Set(["FAILURE", "ERROR"]);

/** This function tells if a state of a rollup is red. */
export function isRedRollup(state: string): boolean {
  return RED_ROLLUP.has(state);
}

/**
 * This function gives the state of a rollup for a reader that takes the state of GitHub. A red state stays red, unless the
 * newest run of each check name is clear: all green, or one still runs. The state of GitHub counts a cancelled run that a
 * later run replaced. A state that is not red stays too, and so does a rollup with no contexts.
 *
 * A rollup with more contexts than its page is no read, and then the state of GitHub stays. For a commit with more than 100
 * checks, use `readRollupState` of `@procedures/gh/rollup`: it reads all the pages first.
 */
export function effectiveRollupState(roll: StateRollup | null | undefined): string | null {
  if (!roll) return null;
  if (!isRedRollup(roll.state) || !roll.contexts) return roll.state;
  const read = rollupState(roll);
  return read.state === "SUCCESS" || read.state === "PENDING" ? read.state : roll.state;
}
