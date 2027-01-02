// The jobs of .github/workflows/ci.yml that a pull request needs.
//
// Some jobs of CI test a few packages against real servers or on Windows. Their result can change only with an input. This
// script computes the inputs, so no person keeps a list of paths:
//
//   1. The packages that the job names after `--filter`, and each workspace package that they use, at each depth.
//   2. The npm packages of these packages, from the lock file, at each depth.
//   3. The text of the job in the workflow, the settings of the workflow for each job, and the local actions and the scripts
//      that the job names.
//   4. Each file that this script does not know. A new file at the root thus starts each job.
//
// The dry run of the mutation lane has a run for each part of a package. A run starts when its entry of mutation.json, its npm
// packages or the call of the shared workflow changes. The nightly and each push to main start all the jobs of rule 1.
//
// Start it on the merge commit of a pull request: node scripts/job-plan.ts. It compares HEAD with its first parent. The
// output `jobs` starts with the word "plan", so it is never empty when the script ends well. The output `lane` has the
// runs of the dry run, and `mutation` tells if there is one.
// The tests: node --test scripts/job-plan.test.ts.

import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { dependencyOnly, lockfileChange, toolJobs } from "@mark1russell7/conventions/select";
import { packageRuns, parseLane } from "@mark1russell7/rigor-mutation";
import { readCommandLine } from "./lib/command-line.ts";
import { root, workspacePackages, type Manifest } from "./lib/workspace.ts";

/** The jobs of `ci.yml` that this plan can leave out. */
export const PLANNED_JOBS = ["mongo", "sql", "stores", "windows"] as const;

export const WORKFLOW = ".github/workflows/ci.yml";
const NIGHTLY = ".github/workflows/nightly.yml";
const LANE = "mutation.json";
const LOCKFILE = "pnpm-lock.yaml";
const PACKAGE = /^packages\/([^/]+)\/(.+)$/;
const FILTER = /--filter "?(@[\w-]+\/[\w-]+)/g;
const LOCAL_ACTION = /uses: \.\/(\.github\/actions\/[\w-]+)/g;

/** The files of a package that no job of the plan reads: its texts for a person, its API report and its coverage floor. */
const NO_INPUT = /\.md$|^test\/api\/|^coverage-floor\.json$/;

/** The tests of a package. A build leaves them out, so they are an input only of a job that names their package. */
const TEST_FILE = /\.test\.tsx?$/;

/** The scripts of the root manifest that an install starts. Each other script has an effect only on a job that names it. */
const INSTALL_SCRIPTS: ReadonlySet<string> = new Set(["preinstall", "install", "postinstall", "prepare", "pnpm:devPreinstall"]);

/** The files out of `packages/` that change no job of the plan. A job that names one of them still starts. */
const NO_EFFECT = [
  /^(?:\.changeset|\.github|harness|notes|scripts)\//,
  /^[^/]+\.md$/,
  /^(?:LICENSE|\.gitattributes|\.gitignore|\.dependency-cruiser\.ts|mutation(?:-(?:costs|disables|gaps))?\.json|programs\.json|renovate\.json|ste\.config\.json|tsconfig\.scripts\.json|wraps\.kinds\.json)$/,
];

/** The files that decide the plan: a change of one of them starts each job. */
const PLAN_FILES: ReadonlySet<string> = new Set(["scripts/job-plan.ts", "scripts/lib/workspace.ts"]);
/** The jobs of `ci.yml` that decide the plan: a change of the text of one of them starts each job. */
const PLAN_JOBS = ["plan", "ci-ok"];

/** One workspace package: its folder in `packages/` and its manifest. */
export interface PlanPackage {
  readonly dir: string;
  readonly manifest: Manifest;
}

/** The change of a pull request: the paths, and the text of a file before and after it. */
export interface Change {
  readonly paths: readonly string[];
  readonly before: (path: string) => string | undefined;
  readonly after: (path: string) => string | undefined;
}

/** What a change starts: the reason of each job, and of each run of the mutation lane. A job with no reason does not start. */
export interface JobPlan {
  readonly jobs: ReadonlyMap<string, string | undefined>;
  readonly lane: ReadonlyMap<string, string>;
}

/** This function gives the text of one job of a workflow, with no comment line. It is empty for an unknown job. */
export function jobText(workflow: string, id: string): string {
  const text = new RegExp(`^  ${id}:\\n(?:(?: {3}.*)?\\n)*`, "m").exec(`${workflow}\n`)?.[0] ?? "";
  return text.split("\n").filter((line) => line.trim() !== "" && !/^\s*#/.test(line)).join("\n");
}

/** This function gives the settings of a workflow for each of its jobs: the text before the jobs, without its name and its events. */
function settingsText(workflow: string): string {
  const lines = (workflow.split(/^jobs:$/m)[0] ?? "").split("\n").filter((line) => line.trim() !== "" && !/^\s*#/.test(line));
  let kept = true;
  return lines.filter((line) => (/^\S/.test(line) ? (kept = !/^(?:name|on):/.test(line)) : kept)).join("\n");
}

/** This function tells that a change of `ci.yml` alters the settings of each job, or a job that decides the plan. */
function planChanged({ paths, before, after }: Change): boolean {
  if (!paths.includes(WORKFLOW)) return false;
  const [old, now] = [before(WORKFLOW) ?? "", after(WORKFLOW) ?? ""];
  return settingsText(old) !== settingsText(now) || PLAN_JOBS.some((id) => jobText(old, id) !== jobText(now, id));
}

/** This function gives the names of the packages after each `--filter` of a job. */
const namedIn = (job: string): string[] => [...job.matchAll(FILTER)].map(([, name]) => name!);

/** This function gives the folders of the packages that a job tests, with each workspace package that they use. */
export function packagesOf(job: string, workspace: readonly PlanPackage[]): Set<string> {
  const byName = new Map(workspace.map((found) => [found.manifest.name, found] as const));
  const named = namedIn(job);
  if (named.length === 0) throw new Error(`the job names no package after --filter:\n${job}`);
  const folders = new Set<string>();
  const visit = (name: string): void => {
    const found = byName.get(name);
    if (found === undefined || folders.has(found.dir)) return;
    folders.add(found.dir);
    const { dependencies, peerDependencies, optionalDependencies, devDependencies } = found.manifest;
    for (const next of Object.keys({ ...dependencies, ...peerDependencies, ...optionalDependencies, ...(devDependencies as object | undefined) })) visit(next);
  };
  for (const name of named) {
    if (!byName.has(name)) throw new Error(`no package of the workspace has the name ${name}`);
    visit(name);
  }
  return folders;
}

const parsed = (text: string | undefined): Record<string, unknown> => (text === undefined ? {} : (JSON.parse(text) as Record<string, unknown>));
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** This function tells that a manifest changed only its version, as each release does. */
function versionOnly(before: string | undefined, after: string | undefined): boolean {
  return before !== undefined && after !== undefined && same({ ...parsed(before), version: "" }, { ...parsed(after), version: "" });
}

/** This function gives the root manifest with only the scripts that an install starts, and with no setting of the checks. */
function rootManifest(text: string | undefined): string | undefined {
  if (text === undefined) return undefined;
  const { scripts = {}, conventions: _rules, sitePages: _pages, ...rest } = parsed(text) as { scripts?: Record<string, string>; conventions?: unknown; sitePages?: unknown };
  return JSON.stringify({ ...rest, scripts: Object.fromEntries(Object.entries(scripts).filter(([name]) => INSTALL_SCRIPTS.has(name))) });
}

/** This function tells that a file of the root changed only a version of an npm package, a setting of a check, or a script that no install starts. */
function rootUnchanged(path: string, before: string | undefined, after: string | undefined): boolean {
  const [old, now] = path === "package.json" ? [rootManifest(before), rootManifest(after)] : [before, after];
  return old === now || dependencyOnly(path, old, now);
}

/** What the lock file changes: each package folder with a new resolved package, and the reason that holds for all of them. */
function lockChange({ paths, before, after }: Change): { readonly folders: ReadonlyMap<string, string>; readonly everything: string | undefined } {
  if (!paths.includes(LOCKFILE)) return { folders: new Map(), everything: undefined };
  const { everything, importers } = lockfileChange(before(LOCKFILE), after(LOCKFILE));
  // A tool of the root that only the checks of the repository start is not an input of a test
  const tools = importers.find(({ id }) => id === ".")?.deps ?? [];
  const unknown = tools.length > 0 && toolJobs(tools) === undefined ? tools.find((name) => toolJobs([name]) === undefined) : undefined;
  return {
    folders: new Map(importers.map(({ id, deps }) => [id.replace(/^packages\//, ""), `${deps[0] ?? "a package"} in ${LOCKFILE}`])),
    everything: everything ?? (unknown === undefined ? undefined : `${unknown} in ${LOCKFILE}`),
  };
}

/** This function gives the first changed file that can change each job, or undefined. */
function globalReason(change: Change): string | undefined {
  const { paths, before, after } = change;
  if (planChanged(change)) return `the plan or the settings of the jobs in ${WORKFLOW}`;
  return paths.find((path) => {
    if (PLAN_FILES.has(path)) return true;
    if (PACKAGE.test(path) || path === LOCKFILE || NO_EFFECT.some((pattern) => pattern.test(path))) return false;
    // The lock file has the effect of a new version in these two files
    if (path === "package.json" || path === "pnpm-workspace.yaml") return !rootUnchanged(path, before(path), after(path));
    return true;
  });
}

/** This function gives the reason to start a job, or undefined when no input of the job changed. */
function jobReason(id: string, change: Change, workspace: readonly PlanPackage[], lock: ReturnType<typeof lockChange>, everything: string | undefined): string | undefined {
  const job = jobText(change.after(WORKFLOW) ?? "", id);
  const folders = packagesOf(job, workspace);
  const named = new Set(namedIn(job));
  const tested = new Set(workspace.filter(({ manifest }) => named.has(manifest.name ?? "")).map(({ dir }) => dir));
  if (everything !== undefined) return everything;
  if (change.paths.includes(WORKFLOW) && job !== jobText(change.before(WORKFLOW) ?? "", id)) return `the job in ${WORKFLOW}`;
  const actions = [...job.matchAll(LOCAL_ACTION)].map(([, action]) => `${action}/`);
  const file = change.paths.find((path) => {
    const [, dir, rest] = PACKAGE.exec(path) ?? [];
    if (dir === undefined || rest === undefined) return actions.some((action) => path.startsWith(action)) || job.includes(path);
    if (!folders.has(dir) || NO_INPUT.test(rest) || (TEST_FILE.test(rest) && !tested.has(dir))) return false;
    return rest !== "package.json" || !(versionOnly(change.before(path), change.after(path)) || dependencyOnly(path, change.before(path), change.after(path)));
  });
  return file ?? [...folders].map((dir) => lock.folders.get(dir)).find((reason) => reason !== undefined);
}

/** The fields of an entry of the lane that only the score reads. A dry run has no score. */
const scoreless = ({ gate: _gate, gateOver: _over, parts: _parts, cuts: _cuts, ...rest }: Record<string, unknown>): Record<string, unknown> => rest;

/** This function gives the reason of each run of the lane that a change can break. */
function lanePlan(change: Change, lock: ReturnType<typeof lockChange>): Map<string, string> {
  const text = change.after(LANE);
  if (text === undefined) return new Map();
  const lane = parseLane(JSON.parse(text));
  const { packages: now, ...fields } = parsed(text) as { packages: Record<string, Record<string, unknown>> };
  const { packages: old = {}, ...oldFields } = parsed(change.before(LANE)) as { packages?: Record<string, Record<string, unknown>> };
  const caller = change.paths.includes(NIGHTLY) && jobText(change.before(NIGHTLY) ?? "", "lane") !== jobText(change.after(NIGHTLY) ?? "", "lane");
  const everything = lock.everything ?? (caller ? `the job lane in ${NIGHTLY}` : same(fields, oldFields) ? undefined : `the settings of ${LANE}`);
  const reasons = Object.entries(now).flatMap(([name, entry]) => {
    const before = old[name];
    const whole = everything ?? (before === undefined || !same(scoreless(entry), scoreless(before)) ? `${name} in ${LANE}` : lock.folders.get(String(entry["dir"]).replace(/^packages\//, "")));
    return packageRuns(lane, name).flatMap((run): [string, string][] => {
      if (whole !== undefined) return [[run, whole]];
      const part = run.slice(name.length + 1).replace(/\.\d+$/, "");
      const of = (from: Record<string, unknown>): unknown => ["parts", "cuts"].map((field) => (from[field] as Record<string, unknown> | undefined)?.[part]);
      return same(of(entry), of(before!)) ? [] : [[run, `${name}.${part} in ${LANE}`]];
    });
  });
  return new Map(reasons);
}

/** This function gives the jobs and the runs of the mutation lane that a change starts. */
export function jobPlan(change: Change, workspace: readonly PlanPackage[] = workspacePackages()): JobPlan {
  const lock = lockChange(change);
  const everything = globalReason(change) ?? lock.everything;
  return {
    jobs: new Map(PLANNED_JOBS.map((id) => [id, jobReason(id, change, workspace, lock, everything)])),
    lane: lanePlan(change, lock),
  };
}

/** This function gives the lines for the file of `GITHUB_OUTPUT`. */
export function outputsOf({ jobs, lane }: JobPlan): string {
  const started = [...jobs].filter(([, reason]) => reason !== undefined).map(([id]) => id);
  return `jobs=${["plan", ...started].join(" ")}\nlane=${[...lane.keys()].join(" ")}\nmutation=${lane.size > 0}\n`;
}

/** This function gives the plan as a table for the summary of the job. */
export function planTable({ jobs, lane }: JobPlan): string {
  const row = (name: string, reason: string | undefined): string => `| ${name} | ${reason === undefined ? "no" : "yes"} | ${reason ?? "no input changed"} |`;
  const runs = lane.size === 0 ? [row("The dry run of the mutation lane", undefined)] : [...lane].map(([run, reason]) => row(`The dry run of ${run}`, reason));
  return ["| Job | Starts | Reason |", "| --- | --- | --- |", ...[...jobs].map(([id, reason]) => row(id, reason)), ...runs, ""].join("\n");
}

/** This function reads the change between two commits from git. */
export function changeOf(base: string, head: string): Change {
  const git = (...args: string[]): string => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 2 ** 28, stdio: ["ignore", "pipe", "ignore"] });
  const paths = git("diff", "--name-only", "--no-renames", base, head).split("\n").filter(Boolean);
  const texts = new Map<string, string | undefined>();
  const read = (commit: string) => (path: string): string | undefined => {
    const key = `${commit}:${path}`;
    if (!texts.has(key)) {
      const exists = git("ls-tree", "--name-only", commit, "--", path).trim() !== "";
      texts.set(key, exists ? git("show", key) : undefined);
    }
    return texts.get(key);
  };
  return { paths, before: read(base), after: read(head) };
}

if (import.meta.main) {
  // HEAD is the merge of the pull request, and its first parent is the base of that merge
  const { positionals } = readCommandLine(process.argv.slice(2), { positionals: 2 }, "node scripts/job-plan.ts [<base> <head>]");
  const [base = "HEAD^1", head = "HEAD"] = positionals;
  const plan = jobPlan(changeOf(base, head));
  const table = planTable(plan);
  process.stdout.write(table);
  const { GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, table);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, outputsOf(plan));
}
