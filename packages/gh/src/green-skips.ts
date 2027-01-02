/**
 * The green runs of a workflow whose jobs were skipped. This module has pure functions only.
 *
 * A person reads a green run as "the work ran". A run whose main job was skipped is green too, so a condition that is always false
 * stays hidden. A gate that decides by a time window has this fault: it compares the time of a release with the start of its own run,
 * and it finds no release.
 *
 * The functions tell what a green skip is, what the text of a workflow file says about skips, and the count over many workflows.
 * The procedure `gh.run.skips` reads the runs of one workflow and counts them with these functions.
 */

import { escapeMarkdown } from "@mark1russell7/text";

/** One run of a workflow, as the REST list of runs gives it. */
export interface SkipRun {
  readonly id: number;
  readonly conclusion: string | null;
  readonly createdAt: string;
  readonly event: string;
}

/** One job of a run, as the REST list of jobs gives it. */
export interface SkipJob {
  readonly name: string;
  readonly conclusion: string | null;
}

/** What the text of a workflow file says about gates and skips. */
export interface WorkflowFacts {
  /** The workflow is a gate: it has a gate summary job or it reads the last result of a gate. Its skips have their own rule. */
  readonly gate: boolean;
  /** A job of the workflow can skip: it has an `if` or it calls a reusable workflow. With no such job a green run has no skip. */
  readonly canSkip: boolean;
  /** A step writes to `GITHUB_STEP_SUMMARY`, or the workflow has the gate summary action. A skip can then have its reason there. */
  readonly writesSummary: boolean;
  /** The reusable workflows that the file calls (`owner/repo/.github/workflows/x.yml@ref`), with no ref. */
  readonly shared: readonly string[];
  /** The workflow compares the creation time of a record with the start of its run, and reads no output of the run that it follows. */
  readonly windowGate: boolean;
}

const GATE_ACTION = /\.github\/actions\/gate-summary@|last-result/;
const HAS_IF = /^\s*(?:-\s+)?if\s*:/m;
const CALLS_SHARED = /^\s*uses\s*:\s*['"]?([\w.-]+\/[\w.-]+\/\.github\/workflows\/[\w.-]+\.ya?ml)@/gm;
const CALLS_LOCAL = /^\s*uses\s*:\s*['"]?\.\/\.github\/workflows\/[\w.-]+\.ya?ml/m;
const STEP_SUMMARY = /GITHUB_STEP_SUMMARY/;
const CREATED_TIME = /\b(?:createdAt|created_at|publishedAt|published_at)\b/;
const RUN_START = /\b(?:run_started_at|runStartedAt|startedAt|started_at|workflow_run\.created_at)\b/;
const FOLLOWED_RUN = /\bworkflow_run\.(?:id|head_sha|head_branch|conclusion|artifacts?)\b|\bgh\s+run\s+(?:view|download)\b|\bevent\.workflow_run\.outputs\b/;

/** This function reads the facts of a workflow file from its text. The read is of the text only, so it is a hint and not a proof. */
export function workflowFacts(text: string): WorkflowFacts {
  const gate = GATE_ACTION.test(text);
  const shared = [...new Set([...text.matchAll(CALLS_SHARED)].map((m) => m[1] ?? ""))].filter((s) => s !== "");
  return {
    gate,
    canSkip: HAS_IF.test(text) || shared.length > 0 || CALLS_LOCAL.test(text),
    writesSummary: STEP_SUMMARY.test(text) || gate,
    shared,
    windowGate: CREATED_TIME.test(text) && RUN_START.test(text) && !FOLLOWED_RUN.test(text),
  };
}

/** The name of a gate summary job: it ends in `OK`, for example `CI OK`. A reusable workflow gives `caller / CI OK`. */
const GATE_JOB = /(?:^|[\s/])OK$/;

/** This function tells if a job is a gate summary job. A gate summary reads a skip with its own rule (gate-summary, last-result). */
export function isGateJob(name: string): boolean {
  return GATE_JOB.test(name.trim());
}

/** The skip of a green run. `noneRan` is true when each job except the gate summary jobs was skipped: the run did no work. */
export interface GreenSkip {
  readonly skipped: readonly string[];
  readonly noneRan: boolean;
}

/**
 * This function gives the skip of a run, or `null`. A run is a green skip when its conclusion is `success`. At least one of its jobs
 * must also have the conclusion `skipped`, and that job is not a gate summary job.
 */
export function greenSkipOf(run: Pick<SkipRun, "conclusion">, jobs: readonly SkipJob[]): GreenSkip | null {
  if (run.conclusion !== "success") return null;
  const work = jobs.filter((job) => !isGateJob(job.name));
  const skipped = work.filter((job) => job.conclusion === "skipped").map((job) => job.name);
  if (skipped.length === 0) return null;
  return { skipped, noneRan: skipped.length === work.length };
}

/** One workflow of one repository, with the runs that the caller read. */
export interface WorkflowCase {
  readonly repo: string;
  readonly path: string;
  readonly facts: WorkflowFacts;
  /** The green runs since the start day. */
  readonly greenRuns: number;
  /** The green runs whose jobs the caller read. It is at most `greenRuns`. */
  readonly jobsRead: number;
  readonly skips: readonly { readonly run: SkipRun; readonly skip: GreenSkip }[];
  /** The most green skips in a row among the runs that were read, in the order of their creation. */
  readonly streak?: number;
}

/** One row of the count: a workflow that is not a gate and has a green skip. */
export interface SkipRow {
  readonly repo: string;
  readonly path: string;
  readonly greenRuns: number;
  readonly jobsRead: number;
  readonly greenSkips: number;
  /** The most green skips in a row among the runs that were read. With `streakKnown: false` it is 1, the least value of a row. */
  readonly streak: number;
  /** False when the case gave no streak. Then `streak` is not a measured value. */
  readonly streakKnown: boolean;
  /** The green skips in which no job ran. */
  readonly noneRan: number;
  readonly jobs: readonly string[];
  readonly firstAt: string;
  readonly lastAt: string;
  readonly shared: readonly string[];
  /** The text of the workflow writes a step summary: a skip can have its reason there. The read is of the text only. */
  readonly writesSummary: boolean;
}

/** The count over all workflows. */
export interface SkipCount {
  /** The rows, the most green skips first. Only workflows that are not gates. */
  readonly rows: readonly SkipRow[];
  readonly workflows: number;
  readonly gates: number;
  /** The workflows that cannot skip: no `if` and no call of a reusable workflow. */
  readonly cannotSkip: number;
  readonly repos: readonly string[];
  /** The green runs with a skipped job, over all rows. A job that an input of a shared workflow turns off is in this count. */
  readonly skippedRuns: number;
  /** The green runs in which no job ran. `skippedRuns` is the wide count. */
  readonly noneRanRuns: number;
  /** The count of green skips by reusable workflow that the skipping workflow calls. */
  readonly bySharedWorkflow: Readonly<Record<string, number>>;
  /** The workflows with a green skip and no step summary in their text. */
  readonly silent: number;
  /** The workflows with a time window and no read of the run that they follow. */
  readonly windowGates: readonly string[];
}

/** This function counts the green skips of the workflows that are not gates. A gate keeps its own rule, so it is out of the count. */
export function countGreenSkips(cases: readonly WorkflowCase[]): SkipCount {
  const rows: SkipRow[] = [];
  let gates = 0;
  let cannotSkip = 0;
  const bySharedWorkflow: Record<string, number> = {};
  for (const c of cases) {
    if (c.facts.gate) {
      gates += 1;
      continue;
    }
    if (!c.facts.canSkip) cannotSkip += 1;
    if (c.skips.length === 0) continue;
    const times = c.skips.map((s) => s.run.createdAt).sort();
    rows.push({
      repo: c.repo,
      path: c.path,
      greenRuns: c.greenRuns,
      jobsRead: c.jobsRead,
      greenSkips: c.skips.length,
      streak: c.streak ?? 1,
      streakKnown: c.streak !== undefined,
      noneRan: c.skips.filter((s) => s.skip.noneRan).length,
      jobs: [...new Set(c.skips.flatMap((s) => s.skip.skipped))].sort(),
      firstAt: times[0] ?? "",
      lastAt: times[times.length - 1] ?? "",
      shared: c.facts.shared,
      writesSummary: c.facts.writesSummary,
    });
    for (const name of c.facts.shared) bySharedWorkflow[name] = (bySharedWorkflow[name] ?? 0) + c.skips.length;
  }
  rows.sort((a, b) => b.greenSkips - a.greenSkips || a.repo.localeCompare(b.repo) || a.path.localeCompare(b.path));
  return {
    rows,
    workflows: cases.length,
    gates,
    cannotSkip,
    repos: [...new Set(rows.map((r) => r.repo))].sort(),
    skippedRuns: rows.reduce((n, r) => n + r.greenSkips, 0),
    noneRanRuns: rows.reduce((n, r) => n + r.noneRan, 0),
    bySharedWorkflow,
    silent: rows.filter((r) => !r.writesSummary).length,
    windowGates: cases.filter((c) => !c.facts.gate && c.facts.windowGate).map((c) => `${c.repo}/${c.path}`).sort(),
  };
}

/** This function gives the most green skips in a row. `flags` are the green runs of one workflow that were read, with their skip flag. */
export function longestSkipStreak(flags: readonly { readonly createdAt: string; readonly skipped: boolean }[]): number {
  const ordered = [...flags].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let best = 0;
  let now = 0;
  for (const f of ordered) {
    now = f.skipped ? now + 1 : 0;
    if (now > best) best = now;
  }
  return best;
}

/** This function gives a name as code on one line. Code cannot hold a backtick, so a name with one is plain text. */
function codeOf(name: string): string {
  return name.includes("`") ? escapeMarkdown(name) : `\`${name.replace(/\s+/g, " ").trim()}\``;
}

/**
 * This function writes the summary text of a green run with a skipped job: the name of each skipped job and its reason. The reason is
 * the `if` condition or the text of the cause that the workflow knows. With no reason, the text says so, so a gap is visible. Each job has one line, and no name and no reason can write Markdown.
 */
export function skipSummaryText(skipped: readonly { readonly job: string; readonly reason?: string | undefined }[]): string {
  if (skipped.length === 0) return "No job was skipped.\n";
  const lines = skipped.map(({ job, reason }) => `- ${codeOf(job)} was skipped. ${reason !== undefined && reason.trim() !== "" ? `Reason: ${escapeMarkdown(reason.trim())}` : "Reason: the workflow gave none."}`);
  return `### Skipped jobs\n\nThis run is green, and these jobs did not run:\n\n${lines.join("\n")}\n`;
}
