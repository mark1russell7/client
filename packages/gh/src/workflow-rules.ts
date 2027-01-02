/**
 * `@procedures/gh/workflow-rules`: the faults of a workflow file that cost runner minutes, or that let a gate pass by skip.
 *
 * - `pathFilterFaults`: a pull request starts the workflow only by path.
 * - `lockFilterFaults`: each path filter has the lock file, so a dependency update starts the gate.
 * - `paidRunFaults`: a push, a draft and a replaced commit cost no run.
 *
 * Each function takes the text of the file and a YAML parser, for example `parseYaml` of `@procedures/json`. An empty list means that
 * the file keeps the rule. The functions read no file and no API.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { escapeRegExp } from "@mark1russell7/text";

/** The parser of a YAML text. It gives the value of the document. */
export type WorkflowYaml = (text: string) => unknown;

/** The fault of a text that is no workflow. */
const NO_MAPPING = "the workflow is not a YAML mapping";

/** This function gives the triggers of a workflow by their event. The one-event form and the list form give triggers with no filter. */
function triggersOf(doc: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  // YAML 1.1 reads the key `on` as the boolean true, so a parser of that version gives the key "true".
  const on = doc["on"] ?? doc["true"];
  if (isRecord(on)) return on;
  if (typeof on === "string") return { [on]: null };
  return Array.isArray(on) ? Object.fromEntries(on.map((event) => [String(event), null])) : {};
}

/** This function gives the jobs of a workflow by their id. */
function jobsOf(doc: Readonly<Record<string, unknown>>): [string, Readonly<Record<string, unknown>>][] {
  const jobs = isRecord(doc["jobs"]) ? doc["jobs"] : {};
  return Object.entries(jobs).map(([id, job]) => [id, isRecord(job) ? job : {}]);
}

/** This function gives the steps of a job. */
function stepsOf(job: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>>[] {
  return Array.isArray(job["steps"]) ? job["steps"].filter(isRecord) : [];
}

/** This function gives a list of texts of a trigger, for example `paths`, or `null` when the trigger does not have it. */
function listOf(trigger: unknown, name: string): string[] | null {
  const list = isRecord(trigger) ? trigger[name] : undefined;
  return Array.isArray(list) ? list.map(String) : null;
}

/**
 * This function gives the faults of a workflow against the rule "a pull request starts it only by path". `paths` are the files of
 * the gate: the path filter of the trigger `pull_request` has each of them.
 */
export function pathFilterFaults(text: string, paths: readonly string[], parse: WorkflowYaml): string[] {
  const doc = parse(text);
  if (!isRecord(doc)) return [NO_MAPPING];
  const on = doc["on"] ?? doc["true"];
  if (!isRecord(on) || !("pull_request" in on)) return ["the workflow has no pull_request trigger in a mapping"];
  const filter = listOf(on["pull_request"], "paths");
  const faults = filter === null ? ["each pull request starts the workflow: the pull_request trigger has no `paths`"] : paths.filter((path) => !filter.includes(path)).map((path) => `the path filter does not have ${path}`);
  for (const [id, job] of jobsOf(doc)) {
    if (stepsOf(job).some((step) => String(step["uses"] ?? "").includes("/.github/actions/changes@"))) faults.push(`the job ${id} reads the changed paths in a job of its own, which bills one minute on each run`);
  }
  return faults;
}

/** The lock file of a pnpm repository. It is the default of `lockFilterFaults`. */
export const LOCK_FILE = "pnpm-lock.yaml";

/** The actions that read a list of path patterns from the input `paths`. */
const PATH_ACTIONS = ["/.github/actions/changes@", "/.github/actions/pass-stamp@"];

/** This function divides a path pattern into its parts: folders, a path, a name, an escaped character, a set of characters or one character. It reads the pattern one time. */
function patternParts(pattern: string): string[] {
  const parts: string[] = [];
  const lastEnd = pattern.lastIndexOf("]");
  for (let at = 0; at < pattern.length; at += parts.at(-1)!.length) {
    const two = pattern.slice(at, at + 2);
    // A `[` with no `]` after it, or with nothing in the set, is one character.
    const end = pattern[at] === "[" && at < lastEnd ? pattern.indexOf("]", at) : -1;
    if (two === "**") parts.push(pattern[at + 2] === "/" && (at === 0 || pattern[at - 1] === "/") ? "**/" : two);
    else if (end > at + 1) parts.push(pattern.slice(at, end + 1));
    else parts.push(two.startsWith("\\") ? two : pattern.charAt(at));
  }
  return parts;
}

/**
 * This function turns one path pattern of GitHub Actions into a regular expression. `*` matches a part of a name, and `**` a path.
 * `?` is zero or one of the character before it, and `+` is one or more of it. `[abc]` is one character of a set.
 */
function patternToRegExp(pattern: string): RegExp {
  let source = "";
  // A `?` or a `+` counts the part before it only when that part is one character or a set. Else it is itself.
  let countable = false;
  for (const part of patternParts(pattern)) {
    const count = countable && (part === "?" || part === "+");
    countable = false;
    if (part === "**/") source += "(?:.*/)?";
    else if (part === "**") source += ".*";
    else if (part === "*") source += "[^/]*";
    else if (count) source += part;
    else {
      source += part.length > 2 ? `[${part.slice(1, -1).replace(/[\\\]^[]/g, "\\$&")}]` : escapeRegExp(part.slice(-1));
      countable = true;
    }
  }
  return new RegExp(`^${source}$`);
}

/** This function tells if a list of patterns, with the meaning of `on.pull_request.paths`, matches a file. The last pattern that matches decides. */
export function filterMatches(patterns: readonly string[], file: string): boolean {
  let match = false;
  for (const raw of patterns) {
    const negated = raw.startsWith("!");
    if (patternToRegExp(negated ? raw.slice(1) : raw).test(file)) match = !negated;
  }
  return match;
}

/**
 * This function gives the faults of a workflow against the rule "a path filter has the lock file". A filter without it starts no gate
 * on a dependency update.
 *
 * - The trigger `pull_request` has `paths` without the lock file, and the workflow has no schedule. A scheduled run sees the new
 *   dependency later, so a schedule is enough for a workflow that no ruleset requires.
 * - A step of the action `changes` or `pass-stamp` has `paths` without the lock file. The required check then passes by skip. A
 *   schedule does not cover this form.
 *
 * A trigger with no `paths` and an action with no input `paths` have no fault, because they match each file.
 */
export function lockFilterFaults(text: string, parse: WorkflowYaml, lock: string = LOCK_FILE): string[] {
  const doc = parse(text);
  if (!isRecord(doc)) return [NO_MAPPING];
  const triggers = triggersOf(doc);
  const faults: string[] = [];
  const filter = listOf(triggers["pull_request"], "paths");
  if (filter !== null && !filterMatches(filter, lock) && !("schedule" in triggers))
    faults.push(`a dependency update starts no run: the path filter of the pull_request trigger does not have ${lock}, and the workflow has no schedule trigger`);
  for (const [id, job] of jobsOf(doc)) {
    for (const step of stepsOf(job)) {
      const uses = String(step["uses"] ?? "");
      const action = PATH_ACTIONS.find((name) => uses.includes(name));
      const input = isRecord(step["with"]) ? step["with"]["paths"] : undefined;
      if (action === undefined || typeof input !== "string") continue;
      // The action leaves out an empty line and a line that starts with `#`
      const patterns = input.split("\n").map((line) => line.trim()).filter((line) => line !== "" && !line.startsWith("#"));
      if (patterns.length > 0 && !filterMatches(patterns, lock))
        faults.push(`a dependency update passes by skip: the input paths of the action ${action.slice("/.github/actions/".length, -1)} in the job ${id} does not have ${lock}`);
    }
  }
  return faults;
}

/** The types of a trigger `pull_request` that run only on an explicit request: a label. A run of them is not a run of each push. */
const EXPLICIT_TYPES: ReadonlySet<string> = new Set(["labeled", "unlabeled"]);
/** The pull request triggers. */
const PULL_TRIGGERS = ["pull_request", "pull_request_target"];
/** The condition of a job that skips a draft pull request: a negation of the draft field. */
const SKIPS_DRAFT = /!\s*github\.event\.pull_request\.draft\b|github\.event\.pull_request\.draft\s*==\s*false/;
/** A term of a condition that is false on a pull request: "the event is not pull_request", or "the event is workflow_dispatch". */
const NO_PULL_REQUEST = /^github\.event_name\s*(?:!=\s*'pull_request'|==\s*'workflow_dispatch')$/;
/** The contexts that give the same text for each push of one pull request. */
const PULL_GROUP = /github\.(?:ref|ref_name|head_ref|event\.pull_request\.number|event\.number)\b/;

/**
 * This function tells if a job starts on no pull request: one term of its condition is false there, and `&&` joins all the terms.
 * A condition with `||` or with a group in parentheses gives false. A call with no argument, for example `cancelled()`, is no group.
 */
export function startsOnNoPullRequest(condition: string): boolean {
  const text = condition.trim();
  const body = (text.startsWith("${{") && text.endsWith("}}") ? text.slice(3, -2) : text).replace(/\b\w+\(\)/g, "call");
  return !body.includes("||") && !body.includes("(") && body.split("&&").some((term) => NO_PULL_REQUEST.test(term.trim()));
}

/** The options of the rules of a paid run. */
export interface PaidRunOptions {
  /** The inputs that each call of `reusable-ci.yml` sets to false, because each job of them bills a minute and protects nothing in the repository. */
  readonly offInputs?: readonly string[] | undefined;
  /** The value that each call of `reusable-mutation.yml` gives to its input `runners`. With no value there, the jobs run on the machines of GitHub. */
  readonly mutationRunners?: string | undefined;
}

/** This function gives the faults of the concurrency group of a workflow that starts on each push of a pull request. */
function groupFaults(concurrency: unknown): string[] {
  const start = "a newer push does not cancel the run of its pull request";
  const cancel = isRecord(concurrency) ? concurrency["cancel-in-progress"] : undefined;
  const faults = cancel === true || (typeof cancel === "string" && cancel.includes("pull_request")) ? [] : [`${start}: the workflow has no concurrency with cancel-in-progress for a pull request`];
  if (isRecord(concurrency) && !PULL_GROUP.test(String(concurrency["group"] ?? ""))) faults.push(`${start}: the concurrency group does not name the pull request`);
  return faults;
}

/**
 * This function gives the faults of a workflow of a private repository, where each job of each run bills a minute or more:
 *
 * - The workflow has no trigger `push`: the run of the pull request is the required check.
 * - A newer push cancels the run of its pull request. The name of the group has the ref, the head branch or the number of the pull request.
 * - Each job that a push can start skips a draft pull request, or starts on no pull request.
 * - With such a job, the trigger has the type `ready_for_review`, so a draft that becomes ready gets its run.
 * - Each call of the reusable workflows keeps `options`.
 *
 * A trigger with only the types `labeled` and `unlabeled` runs on an explicit request, so the rules of each push do not apply to it.
 */
export function paidRunFaults(text: string, parse: WorkflowYaml, options: PaidRunOptions = {}): string[] {
  const doc = parse(text);
  if (!isRecord(doc)) return [NO_MAPPING];
  const on = triggersOf(doc);
  const jobs = jobsOf(doc);
  const faults = "push" in on ? ["a push starts a paid run: the workflow has a push trigger"] : [];
  const pullTypes = PULL_TRIGGERS.filter((trigger) => trigger in on).map((trigger) => listOf(on[trigger], "types"));
  if (pullTypes.some((types) => types === null || types.some((type) => !EXPLICIT_TYPES.has(type)))) {
    faults.push(...groupFaults(doc["concurrency"]));
    let skips = 0;
    for (const [id, job] of jobs) {
      const condition = String(job["if"] ?? "");
      if (SKIPS_DRAFT.test(condition)) skips++;
      else if (!startsOnNoPullRequest(condition)) faults.push(`the job ${id} runs on a draft pull request: its condition does not skip a draft`);
    }
    if (skips > 0 && pullTypes.some((types) => types === null || !types.includes("ready_for_review"))) faults.push("a draft that becomes ready gets no run: the pull request trigger has no type ready_for_review");
  }
  for (const [id, job] of jobs) {
    const uses = String(job["uses"] ?? "");
    const inputs = isRecord(job["with"]) ? job["with"] : {};
    if (uses.includes("/reusable-ci.yml@")) {
      for (const input of options.offInputs ?? []) if (inputs[input] !== false) faults.push(`the job ${id} does not set ${input} to false, so each pull request run bills one more minute`);
    }
    const runners = options.mutationRunners;
    if (runners !== undefined && uses.includes("/reusable-mutation.yml@") && inputs["runners"] !== runners) faults.push(`the job ${id} does not give ${runners} to runners, so its mutation run bills GitHub minutes`);
  }
  return faults;
}
