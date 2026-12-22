/**
 * The reads of GitHub that have no answer yet at the first read.
 *
 * GitHub computes some answers in the background. The first read of `mergeable` of a pull request is `null`, and the
 * pull requests of a new commit are an empty list. Neither value is an answer. These functions read again with the
 * backoff of a policy on a clock. After the last read, the result is `unknown`, so a caller cannot take it for a no.
 *
 * The loop is `retry` of `@mark1russell7/service`. This module gives only each read and its stop rule.
 */

import { retry, type Backoff } from "@mark1russell7/service";
import type { Clock } from "@mark1russell7/service/clock";
import { fieldOf, numberOf, recordOf, textOf } from "@mark1russell7/optional/read";

/** The policy of a late read: the most reads, and the wait before each read after the first. */
export interface LateReadPolicy {
  /** This count is the most reads. With a count below 1, the function does not read, and the result is `unknown`. */
  readonly reads: number;
  /** This backoff gives the wait before each read after the first, in milliseconds. */
  readonly backoff: Backoff;
}

/** The default policy of a late read: 5 reads with 10 seconds between them. */
export const LATE_READ_DEFAULTS: LateReadPolicy = { reads: 5, backoff: { base: 10_000, factor: 1 } };

/** One GET of the REST API. `ok` is true for an answer 2xx, and `data` is its JSON body. */
export type LateGet = (path: string) => Promise<{ readonly ok: boolean; readonly data: unknown }>;

/** The reads of a late read, the clock of its waits, and the signal that stops it. */
export interface LateReadIo {
  readonly get: LateGet;
  /** This clock gives the waits between the reads. A test gives a fake clock. */
  readonly clock: Clock;
  /** This signal stops the waits. The read then throws the reason of the signal. */
  readonly signal?: AbortSignal | undefined;
}

/** A read that has no answer yet. The retry starts again only after this error. */
class NoAnswerYet extends Error {
  override readonly name = "NoAnswerYet";
}

/**
 * This function reads until `read` gives a value, and gives the value and the count of the reads. The value is
 * `undefined` when the last read has no answer. An error of `read` stops the reads.
 */
export async function lateRead<T>(policy: LateReadPolicy, io: Omit<LateReadIo, "get">, read: () => Promise<T | undefined>): Promise<{ readonly value: T | undefined; readonly reads: number }> {
  let reads = 0;
  if (policy.reads < 1) return { value: undefined, reads };
  try {
    const value = await retry(
      async (attempt) => {
        reads = attempt;
        const answer = await read();
        if (answer === undefined) throw new NoAnswerYet();
        return answer;
      },
      { ...policy.backoff, tries: policy.reads, clock: io.clock, signal: io.signal, retryable: (error) => error instanceof NoAnswerYet },
    );
    return { value, reads };
  } catch (error) {
    if (!(error instanceof NoAnswerYet)) throw error;
    io.signal?.throwIfAborted();
    return { value: undefined, reads };
  }
}

/**
 * The mergeable state of a pull request.
 * - `mergeable`: GitHub can merge the branch.
 * - `conflict`: GitHub cannot merge the branch.
 * - `closed`: the pull request is merged or closed, so GitHub computes no state for it.
 * - `unknown`: GitHub gave no answer in the reads. It is not a conflict.
 */
export type MergeableState = "mergeable" | "conflict" | "closed" | "unknown";

/** The result of a read of the mergeable state. */
export interface MergeableRead {
  readonly state: MergeableState;
  /** This value is the head commit of the pull request at the read that gave the state. Null: no answer. */
  readonly head: string | null;
  /** This value is the test merge commit of GitHub. Null: GitHub gave none. */
  readonly testMerge: string | null;
  /** This count is the reads that the function made. */
  readonly reads: number;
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
  const { value, reads } = await lateRead(policy, io, async () => {
    const { ok, data } = await io.get(`${pull.repoPath}/pulls/${pull.number}`);
    if (!ok) return undefined;
    const mergeable = fieldOf(data, "mergeable");
    const answer = { head: textOf(recordOf(data, "head"), "sha") ?? null, testMerge: textOf(data, "merge_commit_sha") ?? null };
    if (typeof mergeable === "boolean") return { state: mergeable ? "mergeable" : "conflict", ...answer } as const;
    return textOf(data, "state") === "closed" ? ({ state: "closed", ...answer } as const) : undefined;
  });
  return { ...(value ?? { state: "unknown", head: null, testMerge: null }), reads };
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
export interface CommitPullsRead {
  /** This value is `found` for one pull request or more. `unknown` tells that GitHub listed none in the reads. */
  readonly state: "found" | "unknown";
  readonly pulls: readonly CommitPull[];
  /** This count is the reads that the function made. */
  readonly reads: number;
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
 * push, so an empty list is no answer. A commit with no pull request also gives `unknown`, after the last read.
 */
export async function readCommitPulls(policy: LateReadPolicy, io: LateReadIo, commit: CommitAddress): Promise<CommitPullsRead> {
  const { value, reads } = await lateRead(policy, io, async () => {
    const { ok, data } = await io.get(`${commit.repoPath}/commits/${encodeURIComponent(commit.sha)}/pulls`);
    if (!ok || !Array.isArray(data)) return undefined;
    const pulls = data.map(commitPullOf).filter((pull) => pull !== undefined);
    return pulls.length > 0 ? pulls : undefined;
  });
  return value === undefined ? { state: "unknown", pulls: [], reads } : { state: "found", pulls: value, reads };
}
