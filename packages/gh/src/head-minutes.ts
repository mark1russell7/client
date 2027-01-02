/**
 * `@procedures/gh/head-minutes`: the job minutes of the pull request runs of one workflow, by the fate of their head. A run is
 * cancelled, green on a head that a later push replaced, green on the last head, failed, open, skipped, or with another end. A repository reads with it how many
 * minutes its pushes to open pull requests cost.
 *
 * - `readHeads` uses GraphQL only: one search for each 25 pull requests, then one call for each 40 runs. The caller gives the call.
 * - A minute is a started minute of one job on a runner, as GitHub bills it. A skipped job has no runner and no minute.
 * - The heads of a pull request are its commits and the commit before each force push. A read has 50 commits, 100 events and 30
 *   check suites of a commit at most. GitHub can also lose the commit before a force push. `lostHeads` counts what the read does
 *   not have. With lost heads, a low count of minutes is not a sure answer.
 * - The last head of a pull request is the head that merged, or the head now when the pull request is open.
 *
 * The procedure `gh.run.head-minutes` sends the queries through the GitHub CLI.
 */

import { isRecord } from "@mark1russell7/optional/read";

const MINUTE = 60_000;
const WEEK = 7 * 24 * 60 * MINUTE;
const PULLS_PAGE = 25;
const RUNS_PAGE = 40;
/** The most pages of the search. The search of GitHub gives 1,000 results at most. */
const PAGES_MAX = 40;

/** One job of a run, as the check run of GraphQL gives it. */
export interface JobSpan {
  readonly name: string;
  readonly conclusion: string | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
}

/** One pull request run of the workflow. */
export interface HeadRun {
  readonly id: string;
  readonly pull: number;
  /** The other pull requests of the window that have the same head commit, for example in a stack. GitHub starts one run for the commit. */
  readonly others?: readonly number[] | undefined;
  readonly head: string;
  readonly conclusion: string | null;
  readonly createdAt: string;
  readonly jobs: readonly JobSpan[];
}

/** One pull request with its last head and its draft history. */
export interface PullHeads {
  readonly number: number;
  readonly lastHead: string;
  readonly drafted: boolean;
  readonly lostHeads: number;
}

/**
 * The fate of a run. `cancelled` and `replaced` are the two counts of the measure.
 * - `open`: the run has no end yet, so its minutes are the least value.
 * - `skipped`: no job of the run did work.
 * - `other`: the run has another end, for example `NEUTRAL`, `STALE` or `ACTION_REQUIRED`, or a word that this module does not know.
 */
export type RunFate = "cancelled" | "replaced" | "last" | "failed" | "open" | "skipped" | "other";

/** The conclusions that are a failure. */
const FAILURES: ReadonlySet<string> = new Set(["FAILURE", "TIMED_OUT", "STARTUP_FAILURE"]);

/** The count of the runs and of their minutes. */
export interface FateCount {
  readonly runs: number;
  readonly minutes: number;
  /** The minutes of 7 days at the pace of the window. */
  readonly weekMinutes: number;
}

/** The answer of the measure. */
export interface HeadMinutes {
  readonly fates: Readonly<Record<RunFate, FateCount>>;
  /** The part of `replaced` on pull requests that were not a draft at any time: the most minutes that an open as a draft can save. */
  readonly neverDraft: FateCount;
  readonly pulls: number;
  /** The pull requests that were a draft at some time. */
  readonly drafted: number;
  readonly lostHeads: number;
}

/** This function gives the billed minutes of a job: each started minute counts. A job with no runner or with no end gives 0. */
export function jobMinutes(job: JobSpan): number {
  if (job.conclusion === "SKIPPED" || job.startedAt === null || job.completedAt === null) return 0;
  const ms = Date.parse(job.completedAt) - Date.parse(job.startedAt);
  return ms > 0 ? Math.ceil(ms / MINUTE) : 0;
}

/** This function gives the fate of a run. A cancelled run counts as cancelled on each head, because a person can also stop the last one. */
export function fateOf(run: HeadRun, lastHead: string): RunFate {
  const { conclusion } = run;
  if (conclusion === null) return "open";
  if (conclusion === "SUCCESS") return run.head === lastHead ? "last" : "replaced";
  if (conclusion === "CANCELLED") return "cancelled";
  if (conclusion === "SKIPPED") return "skipped";
  return FAILURES.has(conclusion) ? "failed" : "other";
}

/**
 * This function counts the runs of the window `[from, to)` by their fate. A run of a commit in two or more pull requests counts one time.
 * It is `replaced` only when each of its pull requests has a later head. A run of a pull request that `pulls` does not have is an error.
 */
export function headMinutes(pulls: readonly PullHeads[], runs: readonly HeadRun[], from: number, to: number): HeadMinutes {
  if (!(to > from)) throw new Error("The window has no length.");
  const byNumber = new Map(pulls.map((pull) => [pull.number, pull]));
  const none = (): { runs: number; minutes: number } => ({ runs: 0, minutes: 0 });
  const sums: Record<RunFate, { runs: number; minutes: number }> = { cancelled: none(), replaced: none(), last: none(), failed: none(), open: none(), skipped: none(), other: none() };
  const neverDraft = none();
  const seen = new Set<string>();
  for (const run of runs) {
    const at = Date.parse(run.createdAt);
    if (at < from || at >= to || seen.has(run.id)) continue;
    seen.add(run.id);
    const own = [run.pull, ...(run.others ?? [])].map((number) => {
      const pull = byNumber.get(number);
      if (pull === undefined) throw new Error(`The run ${run.id} names the pull request ${String(number)}, which the read does not have.`);
      return pull;
    });
    const fate = fateOf(run, own.find((pull) => pull.lastHead === run.head)?.lastHead ?? "");
    const minutes = run.jobs.reduce((total, job) => total + jobMinutes(job), 0);
    for (const sum of fate === "replaced" && own.every((pull) => !pull.drafted) ? [sums[fate], neverDraft] : [sums[fate]]) {
      sum.runs += 1;
      sum.minutes += minutes;
    }
  }
  const week = (minutes: number): number => Math.round((minutes * WEEK) / (to - from));
  const count = (sum: { runs: number; minutes: number }): FateCount => ({ ...sum, weekMinutes: week(sum.minutes) });
  const fates = { cancelled: count(sums.cancelled), replaced: count(sums.replaced), last: count(sums.last), failed: count(sums.failed), open: count(sums.open), skipped: count(sums.skipped), other: count(sums.other) };
  return { fates, neverDraft: count(neverDraft), pulls: pulls.length, drafted: pulls.filter((pull) => pull.drafted).length, lostHeads: pulls.reduce((sum, pull) => sum + pull.lostHeads, 0) };
}

/** A GraphQL call: the query in, the field `data` of the answer out. */
export type GraphQl = (query: string) => Promise<Readonly<Record<string, unknown>>>;

const COMMIT = "oid checkSuites(first: 30) { totalCount nodes { id createdAt conclusion workflowRun { event workflow { name } } } }";
const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const nodesOf = (value: unknown): Record<string, unknown>[] => (isRecord(value) ? records(value["nodes"]) : []);
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const textOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);
/** This function gives the count of the entries of a connection that its page does not have. The `totalCount` of a timeline ignores its filter. */
const beyond = (value: unknown, count: "totalCount" | "filteredCount"): number => (isRecord(value) && typeof value[count] === "number" ? Math.max(0, value[count] - nodesOf(value).length) : 0);
const quoted = (value: string): string => JSON.stringify(value);

/** This function gives the query of one page of the pull requests that were open in the window. */
export function pullsQuery(repo: string, from: string, to: string, after?: string): string {
  const search = `repo:${repo} is:pr created:<${to} updated:>=${from} sort:created-desc`;
  // capped-read: the count of the entries past each cap goes to lostHeads (beyond), because a timeline has no totalCount of its filter
  return `query { search(query: ${quoted(search)}, type: ISSUE, first: ${String(PULLS_PAGE)}${after === undefined ? "" : `, after: ${quoted(after)}`}) { pageInfo { hasNextPage endCursor } nodes { ... on PullRequest { number isDraft closedAt headRefOid commits(last: 50) { totalCount nodes { commit { ${COMMIT} } } } timelineItems(first: 100, itemTypes: [READY_FOR_REVIEW_EVENT, CONVERT_TO_DRAFT_EVENT, HEAD_REF_FORCE_PUSHED_EVENT]) { filteredCount nodes { __typename ... on HeadRefForcePushedEvent { beforeCommit { ${COMMIT} } } } } } } } }`;
}

/** This function gives the query of the jobs of some runs. Two reads, from the first and from the last job, give a run of up to 200 jobs. */
export function jobsQuery(ids: readonly string[]): string {
  const job = "nodes { id name conclusion startedAt completedAt }";
  return `query { nodes(ids: ${JSON.stringify(ids)}) { ... on CheckSuite { id first: checkRuns(first: 100) { totalCount ${job} } last: checkRuns(last: 100) { totalCount ${job} } } } }`;
}

/** This function reads the pull requests of the window, the runs of the workflow and their jobs. */
export async function readHeads(ask: GraphQl, repo: string, workflow: string, from: string, to: string): Promise<{ pulls: PullHeads[]; runs: HeadRun[] }> {
  const pulls: PullHeads[] = [];
  const found = new Map<string, Omit<HeadRun, "jobs">>();
  let after: string | undefined;
  for (let page = 0; ; page += 1) {
    if (page === PAGES_MAX) throw new Error("The window has more pull requests than the search gives. Use a shorter window.");
    const search = (await ask(pullsQuery(repo, from, to, after)))["search"];
    for (const node of nodesOf(search)) {
      if (typeof node["number"] !== "number") continue;
      // A pull request that closed before the window has no run in it: a label or a comment updated it later.
      if (typeof node["closedAt"] === "string" && Date.parse(node["closedAt"]) < Date.parse(from)) continue;
      const events = nodesOf(node["timelineItems"]);
      const pushes = events.filter((event) => event["__typename"] === "HeadRefForcePushedEvent");
      const pull = node["number"];
      const commits = [...nodesOf(node["commits"]).map((entry) => entry["commit"]), ...pushes.map((event) => event["beforeCommit"])].filter(isRecord);
      const lost = pushes.filter((event) => !isRecord(event["beforeCommit"])).length + beyond(node["commits"], "totalCount") + beyond(node["timelineItems"], "filteredCount");
      const lostHeads = lost + commits.filter((commit) => beyond(commit["checkSuites"], "totalCount") > 0).length;
      pulls.push({ number: pull, lastHead: text(node["headRefOid"]), drafted: node["isDraft"] === true || events.length > pushes.length, lostHeads });
      for (const commit of commits) {
        for (const suite of nodesOf(commit["checkSuites"])) {
          const run = suite["workflowRun"];
          if (!isRecord(run) || run["event"] !== "pull_request" || !isRecord(run["workflow"]) || run["workflow"]["name"] !== workflow) continue;
          const createdAt = text(suite["createdAt"]);
          if (!(Date.parse(createdAt) >= Date.parse(from) && Date.parse(createdAt) < Date.parse(to))) continue;
          const id = text(suite["id"]);
          const first = found.get(id);
          if (first === undefined) found.set(id, { id, pull, head: text(commit["oid"]), conclusion: textOrNull(suite["conclusion"]), createdAt });
          // A commit can be in two pull requests, and the fate of its run depends on both.
          else if (first.pull !== pull && first.others?.includes(pull) !== true) found.set(id, { ...first, others: [...(first.others ?? []), pull] });
        }
      }
    }
    const info = isRecord(search) ? search["pageInfo"] : undefined;
    if (!isRecord(info) || info["hasNextPage"] !== true) break;
    after = text(info["endCursor"]);
  }
  const ids = [...found.keys()];
  const jobs = new Map<string, JobSpan[]>();
  for (let at = 0; at < ids.length; at += RUNS_PAGE) {
    for (const suite of records((await ask(jobsQuery(ids.slice(at, at + RUNS_PAGE))))["nodes"])) {
      const both = new Map([...nodesOf(suite["first"]), ...nodesOf(suite["last"])].map((job) => [text(job["id"]), job]));
      const total = isRecord(suite["first"]) ? suite["first"]["totalCount"] : undefined;
      if (total !== both.size) throw new Error(`The run ${text(suite["id"])} has ${String(total)} jobs, and the read has ${String(both.size)}.`);
      jobs.set(text(suite["id"]), [...both.values()].map((job) => ({ name: text(job["name"]), conclusion: textOrNull(job["conclusion"]), startedAt: textOrNull(job["startedAt"]), completedAt: textOrNull(job["completedAt"]) })));
    }
  }
  const runs = [...found.values()].map((run) => {
    const own = jobs.get(run.id);
    if (own === undefined) throw new Error(`The run ${run.id} has no jobs in the answer.`);
    return { ...run, jobs: own };
  });
  return { pulls, runs };
}
