/**
 * `@procedures/gh/workflow-rules`: the faults of a workflow file that cost runner minutes, or that let a gate pass by skip.
 *
 * - `pathFilterFaults`: a pull request starts the workflow only by path.
 * - `lockFilterFaults`: each path filter has the lock file, so a dependency update starts the gate.
 * - `paidRunFaults`: a push, a draft and a replaced commit cost no run.
 *
 * Each function takes the text of the file and a YAML parser, for example `parseYaml` of `@procedures/json`. An empty list means that
 * the file keeps the rule. The functions read no file and no API. The names of the shared actions and workflows are data (`WORKFLOW_RULE_NAMES`).
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { GroupExpressionReader } from "./dispatch-group.js";
import { jobsOf, stepsOf, triggersOf, usesPath, type WorkflowYaml } from "./workflow-doc.js";

export type { WorkflowYaml } from "./workflow-doc.js";

/** The names of the shared actions and workflows that the rules look for. Each one is the end of a path in `uses`, before the `@`. */
export interface WorkflowRuleNames {
  /** The action that reads the changed paths in a job of its own. */
  readonly changesAction: string;
  /** The actions that read a list of path patterns from the input `paths`. */
  readonly pathActions: readonly string[];
  /** The shared CI workflow, for the inputs of `offInputs`. */
  readonly ciWorkflow: string;
  /** The shared workflow of the mutation tests, for its input `runners`. */
  readonly mutationWorkflow: string;
}

/** The names of a call that gives none. */
export const WORKFLOW_RULE_NAMES: WorkflowRuleNames = {
  changesAction: "/.github/actions/changes",
  pathActions: ["/.github/actions/changes", "/.github/actions/pass-stamp"],
  ciWorkflow: "/reusable-ci.yml",
  mutationWorkflow: "/reusable-mutation.yml",
};

/** The fault of a text that is no workflow. */
const NO_MAPPING = "the workflow is not a YAML mapping";

/** This function gives a list of texts of a trigger, for example `paths`, or `null` when the trigger does not have it. One text is a list of one. */
function listOf(trigger: unknown, name: string): string[] | null {
  const list = isRecord(trigger) ? trigger[name] : undefined;
  if (typeof list === "string") return [list];
  return Array.isArray(list) ? list.map(String) : null;
}

/**
 * This function gives the faults of a workflow against the rule "a pull request starts it only by path". `paths` are the files of
 * the gate: the path filter of the trigger `pull_request` matches each of them, by its name or by a pattern.
 */
export function pathFilterFaults(text: string, paths: readonly string[], parse: WorkflowYaml, names: Partial<WorkflowRuleNames> = {}): string[] {
  const doc = parse(text);
  if (!isRecord(doc)) return [NO_MAPPING];
  const on = doc["on"] ?? doc["true"];
  if (!isRecord(on) || !("pull_request" in on)) return ["the workflow has no pull_request trigger in a mapping"];
  const filter = listOf(on["pull_request"], "paths");
  const faults = filter === null
    ? ["each pull request starts the workflow: the pull_request trigger has no `paths`"]
    : [...patternFaults(filter), ...paths.filter((path) => !filterMatches(filter, path)).map((path) => `the path filter does not have ${path}`)];
  const action = names.changesAction ?? WORKFLOW_RULE_NAMES.changesAction;
  for (const [id, job] of jobsOf(doc)) {
    if (stepsOf(job).some((step) => usesPath(step["uses"], action))) faults.push(`the job ${id} reads the changed paths in a job of its own, which bills one minute on each run`);
  }
  return faults;
}

/** The lock file of a pnpm repository. It is the default of `lockFilterFaults`. */
export const LOCK_FILE = "pnpm-lock.yaml";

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

/** One step of a path pattern: the test of one character, and the forms that take no character or many. */
interface PatternStep {
  /** The test of a character. */
  readonly takes: (character: string) => boolean;
  /** The step can take no character. */
  readonly skips: boolean;
  /** The step can take one more character. */
  readonly repeats: boolean;
  /** The step takes a path that ends with a `/`, or nothing. */
  readonly folders?: boolean;
}

/** This function reads the characters of a set, for example `a-z0`. It gives `null` for a range that goes down, which GitHub does not accept. */
function setOf(text: string): ((character: string) => boolean) | null {
  const ranges: [string, string][] = [];
  for (let at = 0; at < text.length; at++) {
    const low = text.charAt(at);
    const isRange = text[at + 1] === "-" && at + 2 < text.length;
    const high = isRange ? text.charAt(at + 2) : low;
    if (high < low) return null;
    ranges.push([low, high]);
    if (isRange) at += 2;
  }
  return (character) => ranges.some(([low, high]) => character >= low && character <= high);
}

/**
 * This function reads one path pattern of GitHub Actions. `*` matches a part of a name, and `**` a path.
 * `?` is zero or one of the character before it, and `+` is one or more of it. `[abc]` is one character of a set.
 * It gives `null` for a pattern with a set that GitHub does not accept.
 */
function patternSteps(pattern: string): PatternStep[] | null {
  const steps: PatternStep[] = [];
  // A `?` or a `+` counts the part before it only when that part is one character or a set. Else it is itself.
  let countable = false;
  for (const part of patternParts(pattern)) {
    const last = countable ? steps.at(-1) : undefined;
    countable = false;
    if (part === "**/") steps.push({ takes: () => true, skips: true, repeats: true, folders: true });
    else if (part === "**") steps.push({ takes: () => true, skips: true, repeats: true });
    else if (part === "*") steps.push({ takes: (character) => character !== "/", skips: true, repeats: true });
    else if (last !== undefined && part === "?") steps[steps.length - 1] = { ...last, skips: true };
    else if (last !== undefined && part === "+") steps[steps.length - 1] = { ...last, repeats: true };
    else {
      const one = part.slice(-1);
      const takes = part.length > 2 ? setOf(part.slice(1, -1)) : (character: string): boolean => character === one;
      if (takes === null) return null;
      steps.push({ takes, skips: false, repeats: false });
      countable = true;
    }
  }
  return steps;
}

/**
 * This function tells if the steps of a pattern match a whole text. It keeps the set of the steps that the text can be at, so its time is at most
 * the length of the text times the count of steps, also for a pattern with many stars.
 */
function stepsMatch(steps: readonly PatternStep[], text: string): boolean {
  // `at[i]`: the text before this character matches the steps before `i`. `inside[i]`: the step `i` took a character, and can take more.
  let at = new Array<boolean>(steps.length + 1).fill(false);
  let inside = new Array<boolean>(steps.length).fill(false);
  const skip = (): void => steps.forEach((step, i) => { if (at[i] && step.skips) at[i + 1] = true; });
  at[0] = true;
  skip();
  for (const character of text.split("")) {
    const nextAt = new Array<boolean>(steps.length + 1).fill(false);
    const nextInside = new Array<boolean>(steps.length).fill(false);
    steps.forEach((step, i) => {
      if (!(at[i] || inside[i]) || !step.takes(character)) return;
      if (step.repeats) nextInside[i] = true;
      if (step.folders !== true || character === "/") nextAt[i + 1] = true;
    });
    [at, inside] = [nextAt, nextInside];
    skip();
  }
  return at[steps.length] === true;
}

/** This function gives a pattern without the `!` of a negation. */
const patternText = (raw: string): string => (raw.startsWith("!") ? raw.slice(1) : raw);

/**
 * This function tells if a list of patterns, with the meaning of `on.pull_request.paths`, matches a file. The last pattern that matches decides.
 * A pattern that GitHub does not accept matches no file.
 */
export function filterMatches(patterns: readonly string[], file: string): boolean {
  let match = false;
  for (const raw of patterns) {
    const steps = patternSteps(patternText(raw));
    if (steps !== null && stepsMatch(steps, file)) match = !raw.startsWith("!");
  }
  return match;
}

/** This function gives one fault for each pattern that GitHub does not accept. */
function patternFaults(patterns: readonly string[]): string[] {
  return patterns.filter((raw) => patternSteps(patternText(raw)) === null).map((raw) => `GitHub does not accept the path pattern ${raw}: a range of a set goes down`);
}

/** The pull request triggers. */
const PULL_TRIGGERS = ["pull_request", "pull_request_target"] as const;

/**
 * This function gives the faults of a workflow against the rule "a path filter has the lock file". A filter without it starts no gate
 * on a dependency update.
 *
 * - A pull request trigger has `paths` without the lock file, or `paths-ignore` with it, and the workflow has no schedule. A scheduled run
 *   sees the new dependency later, so a schedule is enough for a workflow that no ruleset requires.
 * - A step of an action of `names.pathActions` has `paths` without the lock file. The required check then passes by skip. A
 *   schedule does not cover this form.
 *
 * A trigger with no filter and an action with no input `paths` have no fault, because they match each file.
 */
export function lockFilterFaults(text: string, parse: WorkflowYaml, lock: string = LOCK_FILE, names: Partial<WorkflowRuleNames> = {}): string[] {
  const doc = parse(text);
  if (!isRecord(doc)) return [NO_MAPPING];
  const triggers = triggersOf(doc);
  const faults: string[] = [];
  const start = "a dependency update starts no run: the path filter";
  for (const trigger of PULL_TRIGGERS) {
    const filter = listOf(triggers[trigger], "paths");
    const ignored = listOf(triggers[trigger], "paths-ignore");
    faults.push(...patternFaults([...(filter ?? []), ...(ignored ?? [])]));
    if ("schedule" in triggers) continue;
    if (filter !== null && !filterMatches(filter, lock)) faults.push(`${start} of the ${trigger} trigger does not have ${lock}, and the workflow has no schedule trigger`);
    if (ignored !== null && filterMatches(ignored, lock)) faults.push(`${start} of the ${trigger} trigger ignores ${lock}, and the workflow has no schedule trigger`);
  }
  for (const [id, job] of jobsOf(doc)) {
    for (const step of stepsOf(job)) {
      const action = (names.pathActions ?? WORKFLOW_RULE_NAMES.pathActions).find((name) => usesPath(step["uses"], name));
      const input = isRecord(step["with"]) ? step["with"]["paths"] : undefined;
      if (action === undefined || typeof input !== "string") continue;
      const patterns = input.split("\n").map((line) => line.trim()).filter((line) => line !== "");
      faults.push(...patternFaults(patterns));
      if (patterns.length > 0 && !filterMatches(patterns, lock))
        faults.push(`a dependency update passes by skip: the input paths of the action ${action.replace(/^.*\//, "")} in the job ${id} does not have ${lock}`);
    }
  }
  return faults;
}

/** The types of a trigger `pull_request` that run only on an explicit request: a label. A run of them is not a run of each push. */
const EXPLICIT_TYPES: ReadonlySet<string> = new Set(["labeled", "unlabeled"]);
/** The path of the draft field in the event of a pull request. */
const DRAFT = "github.event.pull_request.draft";
/** A condition with a test that is false for a draft pull request, in any part. */
const TESTS_DRAFT = /!\s*github\.event\.pull_request\.draft\b|github\.event\.pull_request\.draft\s*==\s*false/;
/** A term that is only that test. */
const SKIPS_DRAFT = /^(?:!\s*github\.event\.pull_request\.draft|github\.event\.pull_request\.draft\s*==\s*false)$/;
/** A term that compares the event with a name. */
const EVENT_TERM = /^github\.event_name\s*(!=|==)\s*'(\w+)'$/;
/** The contexts that give the same text for each push of one pull request. */
const PULL_GROUP = /github\.(?:ref|ref_name|head_ref|event\.pull_request\.number|event\.number)\b/;

/** This function gives the expression of a condition without its marks. */
function bodyOf(condition: string): string {
  const text = condition.trim();
  return text.startsWith("${{") && text.endsWith("}}") ? text.slice(3, -2).trim() : text;
}

/**
 * This function tells if a condition is false on an event of a pull request. `draft` is the state of the pull request, or `undefined` when the
 * answer must hold for each state. An unknown value gives false, because the job can then run.
 *
 * With no reader, it reads the terms of `||` and `&&` as texts. It cannot read a group in parentheses, so such a condition gives `undefined`.
 */
function isFalseOn(condition: string, event: string, draft: boolean | undefined, evaluate: GroupExpressionReader | undefined): boolean | undefined {
  const body = bodyOf(condition);
  if (body === "") return false;
  const read = evaluate?.(body, event, undefined, (path) => (path === DRAFT && draft !== undefined ? String(draft) : undefined));
  if (read !== undefined) return read.truthy === false;
  // A call with no argument, for example `cancelled()`, is no group.
  const plain = body.replace(/\b\w+\(\)/g, "call");
  if (plain.includes("(")) return undefined;
  const isFalse = (term: string): boolean => {
    const [, sign, name] = EVENT_TERM.exec(term) ?? [];
    return (draft === true && SKIPS_DRAFT.test(term)) || (sign === "!=" && name === event) || (sign === "==" && name !== event);
  };
  return plain.split("||").every((part) => part.split("&&").some((term) => isFalse(term.trim())));
}

/** The options of `startsOnNoPullRequest`. */
export interface ConditionOptions {
  /** The reader of an expression, for example `evaluateExpression` of `@mark1russell7/conventions`. With none, the function compares the terms as texts. */
  readonly evaluate?: GroupExpressionReader | undefined;
  /** The pull request events of the workflow. The default is `pull_request`. */
  readonly events?: readonly string[] | undefined;
}

/**
 * This function tells if a job starts on no pull request: its condition is false for each event of `options.events`.
 * With no reader, a condition with a group in parentheses gives false. A call with no argument, for example `cancelled()`, is no group.
 */
export function startsOnNoPullRequest(condition: string, options: ConditionOptions = {}): boolean {
  return (options.events ?? ["pull_request"]).every((event) => isFalseOn(condition, event, undefined, options.evaluate) === true);
}

/** The options of the rules of a paid run. */
export interface PaidRunOptions {
  /** The inputs that each call of `reusable-ci.yml` sets to false, because each job of them bills a minute and protects nothing in the repository. */
  readonly offInputs?: readonly string[] | undefined;
  /** The value that each call of `reusable-mutation.yml` gives to its input `runners`. With no value there, the jobs run on the machines of GitHub. */
  readonly mutationRunners?: string | undefined;
  /** The names of the shared workflows. The default is `WORKFLOW_RULE_NAMES`. */
  readonly names?: Partial<WorkflowRuleNames> | undefined;
  /** The reader of an expression, for example `evaluateExpression` of `@mark1russell7/conventions`. With none, the rules compare the conditions as texts. */
  readonly evaluate?: GroupExpressionReader | undefined;
}

/** This function tells if `cancel-in-progress` is true for each pull request event. */
function cancelsOn(cancel: unknown, events: readonly string[], evaluate: GroupExpressionReader | undefined): boolean {
  if (typeof cancel !== "string") return cancel === true;
  return events.every((event) => {
    const truthy = evaluate?.(bodyOf(cancel), event)?.truthy;
    if (truthy !== undefined) return truthy;
    const [, sign, name] = EVENT_TERM.exec(bodyOf(cancel)) ?? [];
    return sign === undefined ? cancel.includes("pull_request") : (name === event) === (sign === "==");
  });
}

/** This function gives the faults of the concurrency group of a workflow that starts on each push of a pull request. */
function groupFaults(concurrency: unknown, events: readonly string[], evaluate: GroupExpressionReader | undefined): string[] {
  const start = "a newer push does not cancel the run of its pull request";
  const faults = cancelsOn(isRecord(concurrency) ? concurrency["cancel-in-progress"] : undefined, events, evaluate) ? [] : [`${start}: the workflow has no concurrency with cancel-in-progress for a pull request`];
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
  // A trigger with only the types of a label is no start of each push.
  const pulls = PULL_TRIGGERS.filter((trigger) => trigger in on).map((event) => ({ event, types: listOf(on[event], "types") })).filter(({ types }) => types === null || types.some((type) => !EXPLICIT_TYPES.has(type)));
  if (pulls.length > 0) {
    const events = pulls.map(({ event }) => event);
    const { evaluate } = options;
    faults.push(...groupFaults(doc["concurrency"], events, evaluate));
    let skips = 0;
    for (const [id, job] of jobs) {
      const condition = String(job["if"] ?? "");
      // A condition that no reader can read passes when it tests the draft field in any part.
      if (events.some((event) => !(isFalseOn(condition, event, true, evaluate) ?? TESTS_DRAFT.test(condition)))) faults.push(`the job ${id} runs on a draft pull request: its condition does not skip a draft`);
      else if (!startsOnNoPullRequest(condition, { evaluate, events })) skips++;
    }
    if (skips > 0 && pulls.some(({ types }) => types === null || !types.includes("ready_for_review"))) faults.push("a draft that becomes ready gets no run: the pull request trigger has no type ready_for_review");
  }
  const names = { ...WORKFLOW_RULE_NAMES, ...options.names };
  for (const [id, job] of jobs) {
    const inputs = isRecord(job["with"]) ? job["with"] : {};
    if (usesPath(job["uses"], names.ciWorkflow)) {
      for (const input of options.offInputs ?? []) if (inputs[input] !== false) faults.push(`the job ${id} does not set ${input} to false, so each pull request run bills one more minute`);
    }
    const runners = options.mutationRunners;
    if (runners !== undefined && usesPath(job["uses"], names.mutationWorkflow) && inputs["runners"] !== runners) faults.push(`the job ${id} does not give ${runners} to runners, so its mutation run bills GitHub minutes`);
  }
  return faults;
}
