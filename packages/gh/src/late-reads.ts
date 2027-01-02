/**
 * The reads of GitHub that have no answer yet at the first read.
 *
 * GitHub computes some answers in the background. The first read of `mergeable` of a pull request is `null`. A new commit has an empty
 * list of pull requests, of checks and of runs. None of these values is an answer. These functions read again with the backoff of a
 * policy on a clock. The result tells why there is no value, so a caller cannot take a late fact for a no:
 *
 * - `not-yet`: the time limit of the policy is not over. The caller can read again later.
 * - `incident`: GitHub has an incident, and the result has its name.
 * - `unknown`: GitHub gave no answer in the reads, and no incident is known.
 *
 * The loop is `retry` of `@mark1russell7/service`. This module gives only each read and its stop rule. Each late read is one point of
 * a metric with its outcome and its time. A result `incident` or `unknown` also gives a WARN record.
 */

import { backoffDelay, type Backoff } from "@mark1russell7/service/backoff";
import { retry } from "@mark1russell7/service";
import type { Clock } from "@mark1russell7/service/clock";
import { fieldOf, numberOf, recordOf, textOf } from "@mark1russell7/optional/read";
import { logs, metrics, SeverityNumber } from "@opentelemetry/api";
import type { Incident } from "./incidents.js";
import { readRestPages, type RestListQuery } from "./lists.js";

/** The scope name of the metric and the records of `lateRead`. */
export const LATE_READ_SCOPE = "@procedures/gh";
/** The name of the metric of `lateRead`: the time from the event to the last read, by the fact and the outcome. */
export const LATE_READ_METRIC = "gh.late.duration";

/** The policy of a late read: the most reads, the wait before each read after the first, and the time limit. */
export interface LateReadPolicy {
  /** This count is the most reads. With a count below 1, the function does not read. */
  readonly reads: number;
  /** This backoff gives the wait before each read after the first, in milliseconds. */
  readonly backoff: Backoff;
  /**
   * This time is the most time from the event to the last read, in milliseconds. A wait that is longer ends at the limit. Before the
   * limit, a read with no answer gives `not-yet`. The default is no limit.
   */
  readonly limitMs?: number | undefined;
  /** This time is the most time of one GET, in milliseconds. A GET that is longer is no answer. The default is `LATE_READ_LIMIT_MS`. */
  readonly readLimitMs?: number | undefined;
}

/** The most time of one GET of a late read, in milliseconds. */
export const LATE_READ_LIMIT_MS = 30_000;

/** The default policy of a late read: 5 reads with 10 seconds between them. */
export const LATE_READ_DEFAULTS: LateReadPolicy = { reads: 5, backoff: { base: 10_000, factor: 1 } };

/**
 * One GET of the REST API. `ok` is true for an answer 2xx, and `data` is its JSON body. The signal ends with the signal of the caller and at
 * the time limit of the read, so a GET that uses it leaves no open request.
 */
export type LateGet = (path: string, signal?: AbortSignal) => Promise<{ readonly ok: boolean; readonly data: unknown }>;

/** The reads of a late read, the clock of its waits, and the signal that stops it. */
export interface LateReadIo {
  readonly get: LateGet;
  /** This clock gives the waits between the reads. A test gives a fake clock. */
  readonly clock: Clock;
  /** This signal stops the waits. The read then throws the reason of the signal. */
  readonly signal?: AbortSignal | undefined;
  /**
   * This function gives the incident of GitHub at this time, for example `openIncident`. The late read calls it only when it has no
   * value and no time left. Without it, or when it throws, the result is `unknown`.
   */
  readonly incident?: (() => Promise<Incident | undefined>) | undefined;
  /** This time is the time from the event to this call, in milliseconds. A caller that reads one time in each of its rounds gives it. The default is 0. */
  readonly ageMs?: number | undefined;
}

/** The reads that a late read made. */
export interface LateReads {
  /** This count is the reads that the function made. */
  readonly reads: number;
  /** These times are the start of each read, in milliseconds from the event. */
  readonly at: readonly number[];
}

/** The end of a late read that has no value. */
export type LateEnd = { readonly state: "not-yet" | "unknown" } | { readonly state: "incident"; readonly incident: Incident };

/** The result of a late read. Only `found` has a value. */
export type LateRead<T> = LateReads & (({ readonly state: "found" } & { readonly value: T }) | (LateEnd & { readonly value: undefined }));

/** A read that has no answer yet. The retry starts again only after this error. */
class NoAnswerYet extends Error {
  override readonly name = "NoAnswerYet";
}

/** This function records the end of one late read: its time in the metric, and a record when a fact did not come. */
function record(fact: string, outcome: LateRead<unknown>["state"] | "failed", reads: number, ageMs: number, incident?: Incident): void {
  const attributes = { "gh.fact": fact, "gh.outcome": outcome };
  metrics.getMeter(LATE_READ_SCOPE).createHistogram(LATE_READ_METRIC, { unit: "s", description: "The time from an event to the last read of a late fact of GitHub." }).record(ageMs / 1000, attributes);
  if (outcome !== "unknown" && outcome !== "incident") return;
  logs.getLogger(LATE_READ_SCOPE).emit({
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `GitHub gave no ${fact}: ${outcome}`,
    attributes: { ...attributes, "gh.reads": reads, ...(incident === undefined ? {} : { "gh.incident.name": incident.name, "gh.incident.url": incident.url }) },
  });
}

/** This function gives the incident of the caller. A caller that cannot read the incidents has none. The signal stops the read with its reason. */
async function incidentOf({ incident, signal }: Omit<LateReadIo, "get">): Promise<Incident | undefined> {
  try {
    return await incident?.();
  } catch {
    signal?.throwIfAborted();
    return undefined;
  }
}

/**
 * This function reads until `read` gives a value. The result has the value, or the reason that there is none. It also has the count
 * and the times of the reads. An error of `read` stops the reads and goes to the caller.
 *
 * @param policy - The most reads, the waits and the time limit
 * @param io - The clock, the signal, the read of the incident and the time from the event
 * @param read - One read. It gives `undefined` while GitHub has no answer
 * @param fact - The name of the fact for the telemetry, with no repository and no number
 */
export async function lateRead<T>(policy: LateReadPolicy, io: Omit<LateReadIo, "get">, read: () => Promise<T | undefined>, fact = "fact"): Promise<LateRead<T>> {
  const { backoff, limitMs = Infinity } = policy;
  const start = io.clock.now() - (io.ageMs ?? 0);
  const age = (): number => io.clock.now() - start;
  const at: number[] = [];
  let end: LateRead<unknown>["state"] | "failed" = "failed";
  let incident: Incident | undefined;
  try {
    if (policy.reads >= 1) {
      const value = await retry(
        async () => {
          at.push(age());
          const answer = await read();
          if (answer === undefined) throw new NoAnswerYet();
          return { answer };
        },
        {
          ...backoff,
          tries: policy.reads,
          clock: io.clock,
          signal: io.signal,
          retryable: (error) => error instanceof NoAnswerYet && age() < limitMs,
          // The last wait ends at the limit, so the last read is not before it.
          delayOf: (_, attempt) => Math.min(backoffDelay(backoff, attempt), Math.max(0, limitMs - age())),
        },
      ).catch((error: unknown) => {
        if (!(error instanceof NoAnswerYet)) throw error;
        io.signal?.throwIfAborted();
        return undefined;
      });
      if (value !== undefined) {
        end = "found";
        return { state: end, value: value.answer, reads: at.length, at };
      }
    }
    const none = { value: undefined, reads: at.length, at };
    if (limitMs !== Infinity && age() < limitMs) {
      end = "not-yet";
      return { state: end, ...none };
    }
    incident = await incidentOf(io);
    if (incident === undefined) {
      end = "unknown";
      return { state: end, ...none };
    }
    end = "incident";
    return { state: end, incident, ...none };
  } finally {
    record(fact, end, at.length, at.at(-1) ?? io.ageMs ?? 0, incident);
  }
}

/** The result of a GET that is no answer. */
const NO_ANSWER = { ok: false, data: null } as const;

/**
 * This function gives the reads with the time limit of each GET. A GET that reaches the limit is no answer, also when it does not use its
 * signal. The signal of the caller stops a GET with its reason.
 */
function limited(policy: LateReadPolicy, io: LateReadIo): LateReadIo {
  const get: LateGet = async (path) => {
    const limit = AbortSignal.timeout(policy.readLimitMs ?? LATE_READ_LIMIT_MS);
    const signal = io.signal === undefined ? limit : AbortSignal.any([io.signal, limit]);
    signal.throwIfAborted();
    const settled = new AbortController();
    try {
      return await Promise.race([
        io.get(path, signal),
        new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true, signal: settled.signal })),
      ]);
    } catch (error) {
      io.signal?.throwIfAborted();
      if (limit.aborted) return NO_ANSWER;
      throw error;
    } finally {
      settled.abort();
    }
  };
  return { ...io, get };
}

/** The part of a result with no value: the state, the reads and the incident. */
type NoValue = LateReads & LateEnd;

/** This function gives the state, the reads and the incident of a late read with no value. */
function endOf(got: NoValue): NoValue {
  const { reads, at } = got;
  return got.state === "incident" ? { state: got.state, incident: got.incident, reads, at } : { state: got.state, reads, at };
}

/**
 * The mergeable state of a pull request.
 * - `mergeable`: GitHub can merge the branch.
 * - `conflict`: GitHub cannot merge the branch.
 * - `closed`: the pull request is merged or closed, so GitHub computes no state for it.
 * - `not-yet`, `unknown` and `incident`: GitHub gave no answer in the reads. None of them is a conflict.
 */
export type MergeableState = "mergeable" | "conflict" | "closed" | LateEnd["state"];

/** The result of a read of the mergeable state. */
export interface MergeableRead extends LateReads {
  readonly state: MergeableState;
  /** This value is the head commit of the pull request at the read that gave the state. Null: no answer. */
  readonly head: string | null;
  /** This value is the test merge commit of GitHub. Null: GitHub gave none. */
  readonly testMerge: string | null;
  /** This incident is the reason of the state `incident`. */
  readonly incident?: Incident | undefined;
}

/** A pull request in the API: the path of its repository, for example `/repos/owner/name`, and its number. */
export interface PullAddress {
  readonly repoPath: string;
  readonly number: number;
}

/**
 * This function reads one pull request until GitHub gives its mergeable state. A `null`, a failed read and a body with
 * no such field are no answer.
 */
export async function readMergeable(policy: LateReadPolicy, io: LateReadIo, pull: PullAddress): Promise<MergeableRead> {
  const { get } = limited(policy, io);
  const got = await lateRead(policy, io, async () => {
    const { ok, data } = await get(`${pull.repoPath}/pulls/${pull.number}`);
    if (!ok) return undefined;
    const mergeable = fieldOf(data, "mergeable");
    const answer = { head: textOf(recordOf(data, "head"), "sha") ?? null, testMerge: textOf(data, "merge_commit_sha") ?? null };
    // A closed pull request can keep an old merge value, so its state comes first.
    if (textOf(data, "state") === "closed") return { state: "closed", ...answer } as const;
    return typeof mergeable === "boolean" ? ({ state: mergeable ? "mergeable" : "conflict", ...answer } as const) : undefined;
  }, "mergeable state");
  return got.state === "found" ? { ...got.value, reads: got.reads, at: got.at } : { ...endOf(got), head: null, testMerge: null };
}

/** One pull request of a commit. */
export interface CommitPull {
  readonly number: number;
  /** This value is `open` or `closed`. A merged pull request is closed. Null: the answer has no state. */
  readonly state: string | null;
  /** This time is the time of the merge. Null: the pull request is not merged. */
  readonly mergedAt: string | null;
  /** This name is the branch that the pull request merges into. Null: the answer has no branch. */
  readonly base: string | null;
  /** This value is the page of the pull request. Null: the answer has no page. */
  readonly url: string | null;
}

/** The result of a read of the pull requests of a commit. */
export interface CommitPullsRead extends LateReads {
  /** This value is `found` for one pull request or more. The other values tell that GitHub listed none in the reads. */
  readonly state: "found" | LateEnd["state"];
  readonly pulls: readonly CommitPull[];
  /** This incident is the reason of the state `incident`. */
  readonly incident?: Incident | undefined;
}

/** A commit in the API: the path of its repository, for example `/repos/owner/name`, and its SHA. */
export interface CommitAddress {
  readonly repoPath: string;
  readonly sha: string;
}

function commitPullOf(entry: unknown): CommitPull | undefined {
  const number = numberOf(entry, "number");
  if (number === undefined) return undefined;
  return {
    number,
    state: textOf(entry, "state") ?? null,
    mergedAt: textOf(entry, "merged_at") ?? null,
    base: textOf(recordOf(entry, "base"), "ref") ?? null,
    url: textOf(entry, "html_url") ?? null,
  };
}

/**
 * This function reads the pull requests of a commit until GitHub lists one. GitHub makes this list some seconds after a
 * push, so an empty list is no answer. A commit with no pull request also gives `unknown`, after the last read. The read has all the pages.
 * A page that it cannot read, or an entry with no number, makes the list no answer.
 */
export async function readCommitPulls(policy: LateReadPolicy, io: LateReadIo, commit: CommitAddress): Promise<CommitPullsRead> {
  const reads = limited(policy, io);
  const got = await lateRead(policy, io, () => entriesOf(reads, `${commit.repoPath}/commits/${encodeURIComponent(commit.sha)}/pulls`, {}, commitPullOf), "pull request of a commit");
  return got.state === "found" ? { state: got.state, pulls: got.value, reads: got.reads, at: got.at } : { ...endOf(got), pulls: [] };
}

/** The signal of a read that nobody stops. */
const NEVER = new AbortController().signal;

/** This function gives all the items of a list from `get`, or `undefined` when it cannot read the whole list. */
function itemsOf(io: LateReadIo, path: string, list: RestListQuery): Promise<readonly unknown[] | undefined> {
  const client = {
    request: async ({ path: of, query }: { readonly path: string; readonly query?: Readonly<Record<string, string>> | undefined }) => {
      const { ok, data } = await io.get(`${of}?${new URLSearchParams(query)}`);
      return { status: ok ? 200 : 0, body: data, cached: false };
    },
  };
  return readRestPages(client, path, list, io.signal ?? NEVER);
}

/** This function gives the entries of a list, or `undefined` for a list that it cannot read, a list with a bad entry and an empty list. */
async function entriesOf<T>(io: LateReadIo, path: string, list: RestListQuery, read: (entry: unknown) => T | undefined): Promise<readonly T[] | undefined> {
  const items = await itemsOf(io, path, list);
  const entries = (items ?? []).map(read).filter((entry) => entry !== undefined);
  return items === undefined || entries.length < items.length || entries.length === 0 ? undefined : entries;
}

/** One check run of a commit. */
export interface HeadCheck {
  readonly name: string;
  /** This value is `queued`, `in_progress`, `completed` or another state of GitHub. */
  readonly status: string;
  /** This value is the result of a completed check. Null: the check has no result yet. */
  readonly conclusion: string | null;
  readonly url: string | null;
}

/** The result of a read of the checks of a head. */
export interface HeadChecksRead extends LateReads {
  /** This value is `found` for one check or more. The other values tell that GitHub listed none in the reads. */
  readonly state: "found" | LateEnd["state"];
  readonly checks: readonly HeadCheck[];
  /** This incident is the reason of the state `incident`. */
  readonly incident?: Incident | undefined;
}

function headCheckOf(entry: unknown): HeadCheck | undefined {
  const name = textOf(entry, "name");
  const status = textOf(entry, "status");
  if (name === undefined || status === undefined) return undefined;
  return { name, status, conclusion: textOf(entry, "conclusion") ?? null, url: textOf(entry, "html_url") ?? null };
}

/**
 * This function reads the check runs of a commit until GitHub lists one. A new head has no check for some seconds, so an empty list is
 * not a green head. The read has all the pages. A page that it cannot read, or a check with no name, makes the list no answer.
 *
 * GitHub adds the checks of a head one by one. A caller that needs a given check looks for its name in the result.
 */
export async function readHeadChecks(policy: LateReadPolicy, io: LateReadIo, commit: CommitAddress): Promise<HeadChecksRead> {
  const reads = limited(policy, io);
  const got = await lateRead(policy, io, () => entriesOf(reads, `${commit.repoPath}/commits/${encodeURIComponent(commit.sha)}/check-runs`, { key: "check_runs" }, headCheckOf), "check of a head");
  return got.state === "found" ? { state: got.state, checks: got.value, reads: got.reads, at: got.at } : { ...endOf(got), checks: [] };
}

/** One workflow run of a commit. */
export interface PushRun {
  readonly id: number;
  readonly attempt: number;
  readonly status: string;
  /** This value is the result of a completed run. Null: the run has no result yet. */
  readonly conclusion: string | null;
  readonly event: string;
  /** This text is the workflow file of the run. Null: the answer has no file. */
  readonly path: string | null;
  readonly createdAt: string;
  readonly url: string | null;
}

/** The result of a read of the run of a push. */
export interface PushRunRead extends LateReads {
  /** This value is `found` when the push has a run. The other values tell that GitHub listed none in the reads. */
  readonly state: "found" | LateEnd["state"];
  /** This run is the newest run. Null: GitHub listed none. */
  readonly run: PushRun | null;
  /** This incident is the reason of the state `incident`. */
  readonly incident?: Incident | undefined;
}

/** The runs that count for a push. */
export interface PushRunFilter {
  /** This text is the file name of a workflow, for example `ci.yml`. The default is each workflow. */
  readonly workflow?: string | undefined;
  /** The default is `push`. */
  readonly event?: string | undefined;
}

function pushRunOf(entry: unknown): PushRun | undefined {
  const id = numberOf(entry, "id");
  const status = textOf(entry, "status");
  const event = textOf(entry, "event");
  const createdAt = textOf(entry, "created_at");
  if (id === undefined || status === undefined || event === undefined || createdAt === undefined) return undefined;
  const conclusion = textOf(entry, "conclusion") ?? null;
  return { id, attempt: numberOf(entry, "run_attempt") ?? 1, status, conclusion, event, path: textOf(entry, "path") ?? null, createdAt, url: textOf(entry, "html_url") ?? null };
}

/**
 * This function reads the workflow runs of a commit until GitHub lists one for the event, and gives the newest run. GitHub starts a run
 * some seconds after a push, so an empty list does not tell that the push starts no run. A page that the function cannot read, or an entry
 * that is no run, makes the list no answer, because the newest run can be there.
 *
 * @throws RangeError when the workflow is not a file name
 */
export async function readPushRun(policy: LateReadPolicy, io: LateReadIo, commit: CommitAddress, filter: PushRunFilter = {}): Promise<PushRunRead> {
  const { workflow, event = "push" } = filter;
  if (workflow !== undefined && !/^[\w.-]+\.ya?ml$/.test(workflow)) throw new RangeError("The workflow is not the file name of a workflow, for example ci.yml.");
  const path = `${commit.repoPath}/actions/${workflow === undefined ? "" : `workflows/${workflow}/`}runs`;
  const reads = limited(policy, io);
  const got = await lateRead(policy, io, async () => {
    const runs = await entriesOf(reads, path, { key: "workflow_runs", query: { event, head_sha: commit.sha } }, pushRunOf);
    return runs === undefined ? undefined : [...runs].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id)[0];
  }, "run of a push");
  return got.state === "found" ? { state: got.state, run: got.value, reads: got.reads, at: got.at } : { ...endOf(got), run: null };
}
