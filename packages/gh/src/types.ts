/**
 * Type definitions of the procedures of this package
 *
 * mark procedure new adds the types of each new procedure here. The zod schemas are in
 * `module.ts`: an exported schema needs a written type (isolatedDeclarations).
 */

import type { GroupVerdict } from "./dispatch-group.js";
import type { FateCount, RunFate } from "./head-minutes.js";
import type { ScheduleProblem } from "./scheduled-runs.js";
import type { CheckVerdictWord } from "./checks.js";
import type { Incident } from "./incidents.js";
import type { BehindMergeCode } from "./behind-merge.js";
import type { CommitPull, CommitPullsRead, HeadCheck, HeadChecksRead, MergeableRead, PushRun, PushRunRead } from "./late-reads.js";
import type { ReadFaultKind } from "./read-fault.js";
import type { PullCommit } from "./states.js";
import type { LoggedTestFile } from "./test-log.js";
import type { PullRefForm, PullTextRef } from "./pull-ref.js";

/** The fields of each gh procedure. */
export interface GhCommonInput {
  /** The repository as owner/name (default: the repository of the folder) */
  repo?: string | undefined;
  /** The folder where gh runs */
  cwd?: string | undefined;
  /** The time limit of the command, in milliseconds */
  timeoutMs?: number | undefined;
}

/** A list of the JSON objects that gh gives. */
export interface GhListOutput {
  items: Array<Record<string, unknown>>;
}

/** A list that a limit can cut. */
export interface GhCutListOutput<T extends Record<string, unknown> = Record<string, unknown>> {
  items: T[];
  /** True when GitHub has more items than the limit of the call */
  cut: boolean;
}

/** One workflow run as gh gives it: the fields that the procedures ask for, and each other field of gh. */
export interface GhRunItem {
  /** The id of the run */
  databaseId?: number | undefined;
  workflowName?: string | undefined;
  displayTitle?: string | undefined;
  headBranch?: string | undefined;
  headSha?: string | undefined;
  event?: string | undefined;
  /** queued, in_progress, completed or one more state of GitHub */
  status?: string | undefined;
  /** success, failure or one more conclusion. It is an empty text while the run is open */
  conclusion?: string | null | undefined;
  url?: string | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
  /** The jobs of the run. Only `gh.run.view` gives them */
  jobs?: Array<Record<string, unknown>> | undefined;
  [field: string]: unknown;
}

/** One JSON object that gh gives. */
export interface GhItemOutput {
  item: Record<string, unknown>;
}

/** What gh made: its URL. */
export interface GhCreatedOutput {
  url: string;
}

export interface GhPrListInput extends GhCommonInput {
  state?: "open" | "closed" | "merged" | "all" | undefined;
  author?: string | undefined;
  base?: string | undefined;
  head?: string | undefined;
  search?: string | undefined;
  limit?: number | undefined;
}
export type GhPrListOutput = GhCutListOutput;

export interface GhPrViewInput extends GhCommonInput {
  /** The number, the branch or the URL of the pull request */
  pr: string;
}
export type GhPrViewOutput = GhItemOutput;

export interface GhFaultKindInput {
  /** The exit code of the command, or null when it did not start or passed its time limit */
  code: number | null;
  stdout?: string | undefined;
  stderr?: string | undefined;
}
export interface GhFaultKindOutput {
  /** The fault. It is absent when the command passed */
  fault?: { kind: ReadFaultKind; text: string; away: boolean };
}

export interface GhPrRefInput {
  /** The ref: `12`, `#12`, `owner/name#12` or a URL */
  text: string;
}
/** The ref of the text and its forms. A text that is not a ref gives an empty object. */
export interface GhPrRefOutput {
  ref?: PullTextRef | undefined;
  /** The ref in each form. The forms `short` and `url` need the repository. */
  forms?: Partial<Record<PullRefForm, string>> | undefined;
}

export interface GhPrChecksInput extends GhCommonInput {
  pr: string;
}
export type GhPrChecksOutput = GhListOutput;

export interface GhPrVerdictInput extends GhCommonInput {
  pr: string;
}
/** The verdict of the newest checks of the head of a pull request */
export interface GhPrVerdictOutput {
  pr: number;
  /** The head commit that the checks belong to */
  head: string;
  verdict: CheckVerdictWord;
  failed: string[];
  pending: string[];
  unread: number;
  superseded: number;
  cancelledCopies: number;
}

export type GhPrStacksInput = GhCommonInput;
/** One open pull request with its place in a stack */
export interface GhPrStackItem {
  pr: number;
  branch: string;
  base: string;
  title: string;
  draft: boolean;
  /** 1 for a pull request on a branch with no open pull request, 2 for its child */
  depth: number;
  /** The number of the parent. It is absent at depth 1 */
  parent?: number | undefined;
}
export interface GhPrStacksOutput {
  /** Each open pull request, a parent before its children */
  items: GhPrStackItem[];
  /** The largest depth, or 0 with no open pull request */
  deepest: number;
}

export interface GhPrRestackInput extends GhCommonInput {
  /** The parent: its number, branch or URL */
  pr: string;
}
export interface GhPrRestackOutput {
  parent: { pr: number; state: string; branch: string; base: string; head: string };
  steps: Array<{ pr: number; branch: string; move: string[]; rebase: string[] | null; push: string[] | null }>;
}

export interface GhPrHotSpotsInput extends GhCommonInput {
  /** The first day of the window, YYYY-MM-DD (default: 7 days before now) */
  since?: string | undefined;
  /** Only the pull requests into this branch */
  base?: string | undefined;
  /** The most rows (default 20) */
  top?: number | undefined;
  /** The count above which a file is a hot spot (default 15) */
  limit?: number | undefined;
}
export interface GhPrHotSpotsOutput {
  since: string;
  /** The count of the merged pull requests of the window */
  pulls: number;
  rows: Array<{ file: string; prs: number; over: boolean }>;
  /** The pull requests with so many files that GitHub cuts the list */
  cut: number[];
}

export interface GhPrCommitsInput extends GhCommonInput {
  repo: string;
  pr: number;
  last?: number | undefined;
}
export interface GhPrCommitsOutput {
  /** The count of all the commits of the pull request. */
  total: number;
  /** The commits in the order of GitHub: the last one is the head. */
  commits: PullCommit[];
}

export interface GhPrCreateInput extends GhCommonInput {
  title: string;
  body: string;
  base?: string | undefined;
  head?: string | undefined;
  draft?: boolean | undefined;
}
export type GhPrCreateOutput = GhCreatedOutput;

export interface GhRunListInput extends GhCommonInput {
  workflow?: string | undefined;
  branch?: string | undefined;
  status?: string | undefined;
  limit?: number | undefined;
}
export type GhRunListOutput = GhCutListOutput<GhRunItem>;

export interface GhRunViewInput extends GhCommonInput {
  /** The id of the run */
  run: number;
}
export interface GhRunViewOutput {
  item: GhRunItem;
}

export interface GhRunRerunInput extends GhCommonInput {
  run: number;
  /** Only the jobs that failed */
  failedOnly?: boolean | undefined;
}
export interface GhRunRerunOutput {
  run: number;
}

export interface GhReleaseListInput extends GhCommonInput {
  limit?: number | undefined;
}
export type GhReleaseListOutput = GhCutListOutput;

export interface GhReleaseViewInput extends GhCommonInput {
  /** The tag of the release (default: the latest release) */
  tag?: string | undefined;
}
export type GhReleaseViewOutput = GhItemOutput;

export interface GhIssueListInput extends GhCommonInput {
  state?: "open" | "closed" | "all" | undefined;
  label?: string | undefined;
  author?: string | undefined;
  search?: string | undefined;
  limit?: number | undefined;
}
export type GhIssueListOutput = GhCutListOutput;

export interface GhIssueViewInput extends GhCommonInput {
  /** The number or the URL of the issue */
  issue: string;
}
export type GhIssueViewOutput = GhItemOutput;

export interface GhIssueCreateInput extends GhCommonInput {
  title: string;
  body: string;
  labels?: string[] | undefined;
}
export type GhIssueCreateOutput = GhCreatedOutput;

export interface GhIssueCommentInput extends GhCommonInput {
  /** The number or the URL of the issue or the pull request */
  issue: string;
  body: string;
}
export type GhIssueCommentOutput = GhCreatedOutput;

export interface GhWorkflowRunInput extends GhCommonInput {
  /** The name, the file name or the id of the workflow */
  workflow: string;
  /** The branch or the tag to run the workflow on (default: the default branch) */
  ref?: string | undefined;
  /** The inputs of the workflow. Each one goes to gh as `-f key=value`. */
  inputs?: Record<string, string> | undefined;
}
export interface GhWorkflowRunOutput {
  workflow: string;
  ref?: string | undefined;
  /** The URL of the new run, when gh prints it */
  url?: string | undefined;
  /** The id of the new run, when gh prints its URL */
  run?: number | undefined;
}

export interface GhRunDownloadInput extends GhCommonInput {
  /** The id of the run */
  run: number;
  /** Only the artifacts with these names */
  names?: string[] | undefined;
  /** Only the artifacts with names that match these glob patterns */
  patterns?: string[] | undefined;
  /** The folder for the artifacts (default: the folder where gh runs) */
  dir?: string | undefined;
}
export interface GhRunDownloadOutput {
  run: number;
  /** The folder of the artifacts */
  dir: string;
}

/** A step of the output of gh.run.log. */
export interface GhRunLogStep {
  /** The first line of the script, or the action */
  title: string;
  /** The time from the first line to the last line, in seconds. Null when the log has no time stamps */
  seconds: number | null;
}

/** An output line of gh.run.log. */
export interface GhRunLogLine {
  /** The time stamp of GitHub, or null */
  at: string | null;
  text: string;
  /** The place of the step of the line in `steps` */
  step: number;
}

/** An error line of gh.run.log. Its text has no mark of GitHub. */
export interface GhRunLogError extends GhRunLogLine {
  /** True for a line with the mark `##[error]` of GitHub */
  marked: boolean;
}

export type GhAccountLoginInput = Omit<GhCommonInput, "repo">;
export interface GhAccountLoginOutput {
  /** The login of the user of the token */
  login: string;
}

export interface GhAccountReposInput extends Omit<GhCommonInput, "repo"> {
  /** The login of an organization */
  organization?: string | undefined;
  /** The login of a user. GitHub gives only the public repositories of this list */
  user?: string | undefined;
  /** The repositories to give (default all) */
  visibility?: "all" | "public" | "private" | undefined;
  /** The most pages of 100 repositories (default 30) */
  mostPages?: number | undefined;
}
export interface GhAccountRepo {
  name: string;
  fullName: string;
  private: boolean;
  archived: boolean;
  disabled: boolean;
}
export interface GhAccountReposOutput {
  repositories: GhAccountRepo[];
  total: number;
}

export interface GhCommitRollupInput extends GhCommonInput {
  /** The repository as owner/name */
  repo: string;
  /** The SHA of the commit */
  sha: string;
}
export interface GhCommitRollupOutput {
  sha: string;
  /** The state from the newest run of each check: SUCCESS, FAILURE, ERROR, PENDING, EXPECTED or NONE */
  state: string;
  /** The state of GitHub, which counts each replaced run. Null for a commit with no check */
  github: string | null;
  /** The names of the red checks */
  failed: string[];
  /** The count of the checks */
  total: number;
}

export interface GhRunWaitingInput extends GhCommonInput {
  /** The repository as owner/name */
  repo: string;
  /** The name or the file of the workflow (default release.yml) */
  workflow?: string | undefined;
}
export interface GhRunWaitingOutput {
  workflow: string;
  /** False when the default branch does not have the workflow */
  exists: boolean;
  /** The runs that wait and that a new run can cancel */
  waiting: Array<{ run: number; status: string }>;
  /** The reason to hold a merge. Absent when no run waits */
  hold?: string;
}

export interface GhRunTestsInput extends GhCommonInput {
  /** The id of the run */
  run: number;
  /** Only the jobs with this text in their name */
  name?: string | undefined;
}
export interface GhRunTestJob {
  job: number;
  name: string;
  conclusion: string | null;
  /** False when GitHub has no log of the job */
  read: boolean;
  /** The count of the test files in the log */
  files: number;
  /** The sum of the times of the test files */
  seconds: number;
}
export interface GhRunTestFile extends LoggedTestFile {
  /** The id of the job that ran the file */
  readonly job: number;
}
export interface GhRunTestsOutput {
  run: number;
  jobs: GhRunTestJob[];
  files: GhRunTestFile[];
}

export interface GhRunSkipsInput extends GhCommonInput {
  /** The workflow: its file name, its name or its id */
  workflow: string;
  /** Only the runs of this branch */
  branch?: string | undefined;
  /** The most green runs (default 20). Each run costs one request */
  limit?: number | undefined;
}
export interface GhRunSkipsOutput {
  /** The count of the green runs that the call read */
  runs: number;
  /** The green runs with a skipped job, the newest run first */
  skips: Array<{ run: number; createdAt: string; event: string; skipped: string[]; noneRan: boolean }>;
  /** The most green skips in a row */
  streak: number;
}

export interface GhRunHeadMinutesInput extends GhCommonInput {
  /** The repository as owner/name */
  repo: string;
  /** The name of the workflow, as its field `name` has it */
  workflow: string;
  /** The start of the window, in ISO 8601. A run at this time counts */
  from: string;
  /** The end of the window, in ISO 8601. A run at this time does not count */
  to: string;
}
export interface GhRunHeadMinutesOutput {
  fates: Record<RunFate, FateCount>;
  /** The part of `replaced` on pull requests that were not a draft at any time */
  neverDraft: FateCount;
  pulls: number;
  drafted: number;
  /** The heads that the read does not have. With a count above 0, the minutes are the least value */
  lostHeads: number;
}

export interface GhRunChangeInput {
  /** The folder of the checkout, where git runs */
  cwd?: string | undefined;
  /** Read the body of now from the GitHub API */
  live?: boolean | undefined;
  /** The names of the two variables of a dispatched run, when the step has other names */
  variables?: { pullRequest: string; base: string } | undefined;
}
export interface GhRunChangeOutput {
  /** The change (absent for a run with no pull request) */
  change?: { number: number; body: string; from: string; dispatched: boolean } | undefined;
  /** The reason that the run has no change */
  reason?: "no-run" | "base-checkout" | "merge-queue" | "other-event" | undefined;
  /** The source of the body: `live` or the `event` of the start of the run */
  source?: "live" | "event" | undefined;
  /** The reason that a read of the live body gives the body of the event */
  note?: string | undefined;
}

/** A rule of `gh.workflow.faults`. */
export type GhWorkflowRule = "path" | "lock" | "paid";
export interface GhWorkflowFaultsInput {
  /** The text of the workflow file */
  text: string;
  /** The rules (default `lock`) */
  rules?: GhWorkflowRule[] | undefined;
  /** For `path`: the files that the path filter must have */
  paths?: string[] | undefined;
  /** For `lock`: the lock file (default `pnpm-lock.yaml`) */
  lock?: string | undefined;
  /** For `paid`: the inputs that each call of `reusable-ci.yml` sets to false */
  offInputs?: string[] | undefined;
  /** For `paid`: the value of the input `runners` of each call of `reusable-mutation.yml` */
  mutationRunners?: string | undefined;
}
export interface GhWorkflowFaultsOutput {
  faults: Array<{ rule: GhWorkflowRule; text: string }>;
}

export interface GhWorkflowGroupInput extends GhCommonInput {
  /** The file name of the workflow */
  workflow: string;
  /** The branch or the tag of the dispatch (default: the default branch) */
  ref?: string | undefined;
  /** The inputs of the dispatch, as name=value. A run with inputs that waits can lose them */
  inputs?: string[] | undefined;
}
export interface GhGroupRun {
  run: number;
  url: string;
  status: string;
  event: string;
  branch: string;
  sha: string;
}
export interface GhWorkflowGroupOutput {
  ref: string;
  /** The group as text (absent when the workflow has none) */
  group?: string | undefined;
  /** The ids of the jobs with a group of their own. The verdict does not read these groups */
  jobGroups: string[];
  verdict: GroupVerdict["kind"];
  reason?: string | undefined;
  /** The runs that a dispatch cancels */
  cancels: GhGroupRun[];
  /** The runs that a dispatch waits for */
  behind: GhGroupRun[];
  /** The active runs that the reader cannot place */
  unsure: GhGroupRun[];
  /** The run to wait for before a dispatch with inputs. A newer run replaces a waiting run, and its inputs are lost */
  waitFirst?: GhGroupRun | undefined;
  /** The other workflow files with the same text of the group. A run of them also holds the group, and the answer does not read their runs */
  sharedWith: string[];
  /** False when the answer does not read each active run of a status, or when `sharedWith` names a file */
  complete: boolean;
}

export interface GhWorkflowScheduleInput extends GhCommonInput {
  /** The file name of the workflow */
  workflow: string;
  /** The days of the window (default 7) */
  days?: number | undefined;
}
export interface GhWorkflowScheduleOutput {
  name: string;
  path: string;
  url: string;
  state: string;
  /** The cron lines of now. An empty list: the workflow has no schedule */
  crons: string[];
  /** The time of the commit that last changed the cron lines */
  since?: string | undefined;
  /** The largest gap between two times of the cron lines, in milliseconds */
  periodMs?: number | undefined;
  /** The next time of the cron lines */
  next?: string | undefined;
  record?: { slots: number; scheduled: number; dropped: number; filled: number; unserved: number; rate?: number | undefined; newestDrop?: string | undefined } | undefined;
  /** True when the window has more green runs than the procedure reads, so `filled` can be too low */
  greensCut?: boolean | undefined;
  problem?: { kind: ScheduleProblem["kind"]; text: string; url: string } | undefined;
}

export interface GhCallParseInput {
  /** The words of the command after `gh`: the first one is `api` */
  words: string[];
}
export interface GhCallParseOutput {
  endpoint?: string | undefined;
  /** The method that gh sends */
  method: string;
  fields: Array<{ flag: string; name: string; value: string; word: number }>;
  input?: string | undefined;
}

export interface GhRunMergedInput extends GhCommonInput {
  /** The number of the merged pull request */
  pr: number;
}
export interface GhRunMergedOutput {
  pr: number;
  runs: Array<{ run: number; workflow: string; branch: string; event: string; status: string; url: string }>;
  /** The count of the commits that the call did not compare. With 0, the list is complete */
  unread: number;
}

export interface GhRunLogInput extends GhCommonInput {
  /** The id of the job */
  job: number;
  /** Only the lines that contain this text */
  contains?: string | undefined;
  /** The most lines, from the end of the log (default 200) */
  limit?: number | undefined;
}
export interface GhRunLogOutput {
  job: number;
  steps: GhRunLogStep[];
  /** The error lines of the log (at most 20), one time each. The lines that GitHub marked come first in the choice */
  errors: GhRunLogError[];
  /** The count of the error lines before the limit of 20 */
  errorTotal: number;
  lines: GhRunLogLine[];
  /** The count of the matching lines before the limit */
  total: number;
}

/** The common input of a procedure that reads again until GitHub has an answer. */
export interface GhLateReadInput extends GhCommonInput {
  /** The most reads (default 5) */
  reads?: number | undefined;
  /** The wait between two reads, in milliseconds (default 10,000) */
  waitMs?: number | undefined;
  /** The most time from the event to the last read, in milliseconds (default no limit) */
  limitMs?: number | undefined;
  /** The time from the event to this call, in milliseconds (default 0). A caller that reads one time in each of its rounds gives it with `limitMs` */
  ageMs?: number | undefined;
  /** True reads the incidents of GitHub from its status page when GitHub gave no answer (default false) */
  incidents?: boolean | undefined;
}
/** The incident of GitHub that explains a late fact */
export interface GhLateIncident {
  name: string;
  url: string;
  /** False: GitHub ended the incident some minutes ago */
  open: boolean;
}
/** The reads of a late fact */
export interface GhLateReadOutput {
  /** The reads that the procedure made */
  reads: number;
  /** The start of each read, in milliseconds from the event. With no `ageMs`, the event is the start of the call */
  at: number[];
  /** The incident of the state `incident` */
  incident?: GhLateIncident | undefined;
}

export interface GhPrMergeableInput extends GhLateReadInput {
  /** The number of the pull request */
  pr: number;
}
export interface GhPrMergeableOutput extends GhLateReadOutput {
  pr: number;
  state: MergeableRead["state"];
  head: string | null;
  testMerge: string | null;
}

export interface GhPrBehindInput extends GhCommonInput {
  /** The number of the pull request */
  pr: number;
  /** The most hours from the commit of the merge base to the read (default 24) */
  maxBaseAgeHours?: number | undefined;
  /** The most reads of the mergeable state (default 5) */
  reads?: number | undefined;
  /** The wait between two reads of the mergeable state, in milliseconds (default 10000) */
  waitMs?: number | undefined;
}
export interface GhPrBehindOutput {
  pr: number;
  /** The head commit of the pull request */
  head: string;
  /** The base branch */
  base: string;
  /** The commits of the head that are not in the base branch, or null when GitHub gave no count */
  ahead: number | null;
  /** The commits of the base branch that are not in the head */
  behind: number;
  /** The hours from the commit of the merge base to the read, or null when GitHub gave no time */
  baseAgeHours: number | null;
  /** The decision of the rule. It is absent for a branch that is not behind */
  verdict?: { merge: boolean; code: BehindMergeCode; reason: string; files: string[] } | undefined;
}

export interface GhCommitPullsInput extends GhLateReadInput {
  /** The SHA of the commit */
  sha: string;
}
export interface GhCommitPullsOutput extends GhLateReadOutput {
  sha: string;
  /** `unknown`: GitHub listed no pull request in the reads */
  state: CommitPullsRead["state"];
  pulls: CommitPull[];
}

export interface GhCommitChecksInput extends GhLateReadInput {
  /** The SHA of the commit */
  sha: string;
}
export interface GhCommitChecksOutput extends GhLateReadOutput {
  sha: string;
  /** `unknown`: GitHub listed no check in the reads */
  state: HeadChecksRead["state"];
  checks: HeadCheck[];
}

export interface GhCommitRunInput extends GhLateReadInput {
  /** The SHA of the commit */
  sha: string;
  /** The file name of the workflow (default each workflow) */
  workflow?: string | undefined;
  /** The event of the run (default push) */
  event?: string | undefined;
}
export interface GhCommitRunOutput extends GhLateReadOutput {
  sha: string;
  /** `unknown`: GitHub listed no run in the reads */
  state: PushRunRead["state"];
  run: PushRun | null;
}

export interface GhStatusIncidentsInput {
  /** The words that name the services (default Actions and Pages) */
  services?: string[] | undefined;
}
export interface GhStatusIncidentsOutput {
  incidents: Incident[];
  /** The incident of now, from 30 minutes before its start to 15 minutes after its end */
  current: Incident | null;
}

/** A value of a field of gh.api. A string goes as `-f`, another value as `-F` (gh converts its type). */
export type GhApiFieldValue = string | number | boolean | null;

/** The HTTP methods of gh.api. */
export type GhApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface GhApiInput extends GhCommonInput {
  /** The endpoint, for example `repos/{owner}/{repo}/pulls` or `graphql` */
  endpoint: string;
  /** The HTTP method (default GET) */
  method?: GhApiMethod | undefined;
  /** The parameters. GET sends them in the query, the other methods in the JSON body. */
  fields?: Record<string, GhApiFieldValue> | undefined;
  /** A JSON body. gh reads it from a temporary file (`--input`). */
  body?: unknown;
  /** Get all the pages of the result */
  paginate?: boolean | undefined;
  /** The most tries of a read (default 1). A write gets one try. */
  tries?: number | undefined;
}
export interface GhApiOutput {
  /** The parsed JSON of the response. An empty response gives null. */
  data: unknown;
}

