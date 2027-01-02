/**
 * The checks of the head of a pull request: which results count, and the verdict of all of them. This module has pure functions only,
 * and it imports no other module.
 *
 * GitHub keeps the checks of each run on a head. Its rollup is red for a cancelled run also when a later run of the same workflow
 * passed. The functions of this module read only the newest result of each check. They all use one rule (`newestResults`), one state
 * function and one set of words, so they cannot disagree on one list.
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

/** The fields of a check that the rule reads, in the form of `gh pr view` or in the form of a GraphQL query. */
type Fields = Readonly<Record<string, unknown>>;

const textOf = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);
const upper = (value: unknown): string => textOf(value)?.toUpperCase() ?? "";

/** The time of a field in ms, or undefined. gh writes the year 1 for a time that is not there. */
const timeOf = (value: unknown): number | undefined => {
  const at = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return at > 0 ? at : undefined;
};

/** The name of a check: the name of a check run, or the context of a commit status. */
export function checkName(c: RollupCheck): string {
  return nameOf(c) ?? "a check";
}
const nameOf = (c: Fields): string | undefined => [c["name"], c["context"]].find((name) => typeof name === "string");

/** The words of the conclusion of a check run, and of the state of a commit status. */
const PASS: ReadonlySet<string> = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);
const FAIL: ReadonlySet<string> = new Set(["FAILURE", "ERROR", "CANCELLED", "TIMED_OUT", "STARTUP_FAILURE", "ACTION_REQUIRED", "STALE"]);
/** The words of the status of a check run that is not complete, and of the state of a commit status that waits. */
const OPEN: ReadonlySet<string> = new Set(["QUEUED", "IN_PROGRESS", "WAITING", "PENDING", "REQUESTED", "EXPECTED"]);

/** A commit status: its type name says so, or it has a state or a context and no status of a check run. */
const isStatusContext = (c: Fields): boolean => c["__typename"] === "StatusContext" || (c["status"] === undefined && (typeof c["context"] === "string" || c["state"] !== undefined));

/**
 * The state of one check: pass, fail, open, or undefined when the reader does not know its state. A query with no `status` gives a
 * check run that is not complete the conclusion null.
 */
function stateOf(c: Fields): "pass" | "fail" | "open" | undefined {
  if (!isStatusContext(c)) {
    if (c["status"] === undefined && c["conclusion"] === null) return "open";
    const status = upper(c["status"] ?? "COMPLETED");
    if (status !== "COMPLETED") return OPEN.has(status) ? "open" : undefined;
  }
  const word = upper(isStatusContext(c) ? c["state"] : c["conclusion"]);
  if (PASS.has(word)) return "pass";
  if (FAIL.has(word)) return "fail";
  return isStatusContext(c) && OPEN.has(word) ? "open" : undefined;
}

/** The workflow run of a check: the name of the workflow and the id of the run, when the entry has them. */
function runOf(c: Fields): { readonly workflow: string; readonly run: number | undefined } {
  const suite = c["checkSuite"] as RollupContext["checkSuite"];
  const id = suite?.workflowRun?.databaseId ?? /\/actions\/runs\/(\d+)/.exec(textOf(c["detailsUrl"]) ?? "")?.[1];
  return { workflow: textOf(c["workflowName"]) ?? suite?.workflowRun?.workflow?.name ?? "", run: id === undefined || id === null ? undefined : Number(id) };
}

/**
 * The time of a check: its start, or its end when it has no start. A check that waits for a runner has no time, and it counts as the
 * newest. A complete check with no time counts as the oldest.
 */
const startOf = (c: Fields): number =>
  timeOf(c["startedAt"]) ?? timeOf(c["createdAt"]) ?? timeOf(c["completedAt"]) ?? (stateOf(c) === "open" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);

/** One check with the facts that tell which result is the newest. */
interface Ranked<C> {
  readonly check: C;
  readonly key: string;
  readonly workflow: string;
  readonly run: number | undefined;
  readonly start: number;
  /** The conclusion SKIPPED or CANCELLED: the job gave no result. */
  readonly noResult: "SKIPPED" | "CANCELLED" | undefined;
}

function rank<C extends object>(check: C): Ranked<C> {
  const c = check as Fields;
  const { workflow, run } = runOf(c);
  const word = isStatusContext(c) || stateOf(c) === "open" ? "" : upper(c["conclusion"]);
  return { check, key: JSON.stringify([isStatusContext(c), workflow, nameOf(c) ?? ""]), workflow, run, start: startOf(c), noResult: word === "SKIPPED" || word === "CANCELLED" ? word : undefined };
}

/** The newest results of one check name: the largest run id, then the latest start. Results with the same place all stay. */
function newestOf<C>(results: readonly Ranked<C>[]): Ranked<C>[] {
  const byRun = results.every(({ run }) => run !== undefined);
  const run = byRun ? Math.max(...results.map((r) => r.run ?? 0)) : undefined;
  const last = results.filter((r) => !byRun || r.run === run);
  const start = Math.max(...last.map((r) => r.start));
  return last.filter((r) => r.start === start);
}

/**
 * This function keeps the newest result of each check of a head, in the order of the list. The rollup keeps the checks of each run on
 * the head, so a red run and a newer green run of one job are two entries. It is the one rule of this module:
 *
 * - A check replaces only an older check with the same workflow and the same name. The largest run id is the newest, then the latest
 *   start. A check that waits for a runner has no start, and it is the newest of its run. Two results with the same place both stay.
 * - A cancelled or skipped check gave no result. Each newer run of its workflow replaces it, also a run that does not have the job.
 * - A skipped check does not replace a result. So a red job stays when a newer run skips the job.
 *
 * The entries can have the form of `gh pr view --json statusCheckRollup`, or the form of `ROLLUP_SELECTION`. An entry with no
 * workflow counts as a check of one unnamed workflow.
 */
export function newestResults<C extends object>(checks: readonly C[]): C[] {
  const ranked = checks.map(rank);
  const newestRun = new Map<string, number>();
  for (const { workflow, run } of ranked) if (workflow !== "" && run !== undefined) newestRun.set(workflow, Math.max(newestRun.get(workflow) ?? run, run));
  const byKey = new Map<string, Ranked<C>[]>();
  for (const r of ranked) {
    if (r.noResult !== undefined && r.run !== undefined && r.run < (newestRun.get(r.workflow) ?? r.run)) continue;
    const group = byKey.get(r.key);
    if (group === undefined) byKey.set(r.key, [r]);
    else group.push(r);
  }
  const kept = new Set<Ranked<C>>();
  for (const group of byKey.values()) {
    const newest = newestOf(group);
    const results = newest.every((r) => r.noResult === "SKIPPED") ? group.filter((r) => r.noResult === undefined) : [];
    for (const r of results.length > 0 ? newestOf(results) : newest) kept.add(r);
  }
  return ranked.filter((r) => kept.has(r)).map((r) => r.check);
}

/** This function is `newestResults` for the checks of `gh pr view`. An older name of the same rule. */
export function latestChecks<C extends RollupCheck>(checks: readonly C[]): C[] {
  return newestResults(checks);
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
  /** The count of the checks that a newer check or a newer run of the same workflow replaces. */
  readonly superseded: number;
  /** The count of the cancelled checks in `superseded`: the cancelled copies of a duplicate event. */
  readonly cancelledCopies: number;
}

/**
 * This function gives the verdict of the checks of one head. Only the newest result of each check counts (`newestResults`). Two events
 * of one push give two runs, and a concurrency group cancels one of them. A cancelled check with a newer run of the same workflow does
 * not count. A red job of an older run counts when no newer run has a result of that job.
 *
 * A failed or cancelled check with no newer run is a fail. A check with no newer run that is not complete is pending. An entry
 * that the reader cannot read gives `no-read`, and only a fail is stronger. A rollup that is not a list is one entry it cannot read.
 */
export function checkVerdict(rollup: unknown): CheckVerdict {
  if (!Array.isArray(rollup)) return { verdict: "no-read", failed: [], pending: [], unread: 1, superseded: 0, cancelledCopies: 0 };
  const entries: unknown[] = rollup;
  const checks = entries.filter((c): c is RollupCheck => c !== null && typeof c === "object" && !Array.isArray(c));
  const newest = newestResults(checks);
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
  status?: string;
  conclusion?: string | null;
  startedAt?: string | null;
  /** The workflow run of a check run of GitHub Actions. Without it, a job of another workflow with the same name is the same check. */
  checkSuite?: { workflowRun?: { databaseId?: number | null; workflow?: { name?: string } | null } | null } | null;
  context?: string;
  state?: string;
  createdAt?: string | null;
}

/**
 * This function gives the state of the checks of a commit from the newest result of each check (`newestResults`). So a cancelled run
 * is not red when a later run passed, and a check that waits for a runner gives PENDING. The rollup state of GitHub counts each run,
 * and gives FAILURE there. The state is FAILURE, PENDING, SUCCESS or NONE. A word that the reader does not know gives PENDING. The
 * list `failed` gives the names of the red checks.
 */
export function newestState(contexts: readonly RollupContext[]): { state: string; failed: string[] } {
  const newest = newestResults(contexts).map((c) => ({ name: c.name ?? c.context ?? "?", state: stateOf(c as Fields) }));
  if (newest.length === 0) return { state: "NONE", failed: [] };
  const failed = [...new Set(newest.filter(({ state }) => state === "fail").map(({ name }) => name))];
  return { state: failed.length > 0 ? "FAILURE" : newest.every(({ state }) => state === "pass") ? "SUCCESS" : "PENDING", failed };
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
export const ROLLUP_SELECTION: string = "statusCheckRollup { state contexts(first: 100) { totalCount pageInfo { hasNextPage endCursor } nodes { ... on CheckRun { name status conclusion startedAt checkSuite { workflowRun { databaseId workflow { name } } } } ... on StatusContext { context state createdAt } } } }";

/**
 * This function gives the state of a rollup with newestState. A rollup with more contexts than its page is no read: a red
 * check past the cut does not count. Then the state is UNREAD with no failed names, so the PR waits.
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
 * newest result of each check is clear: all green, or one still runs. The state of GitHub counts a cancelled run that a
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
