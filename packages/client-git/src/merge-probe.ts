/**
 * `@procedures/git/merge-probe`: the merge test of a pull request. It fetches the base branch and the head of the pull
 * request into a bare cache, and then does `git merge-tree --write-tree`. It uses no work tree and no index, and it changes
 * no checkout.
 *
 * Reason: GitHub gives the merge state UNKNOWN for a stale branch, and it starts no `pull_request` run for a pull request
 * with a conflict. A program that waits for the checks of such a pull request sees no run and no conflict.
 *
 * - The caller can give `run`, so a test gives a fake git. The default stops the whole tree of git at its time limit.
 * - The cache is one bare repository for each repository on GitHub. Each test fetches the base branch and the head of the pull
 *   request again, so the answer is of the current base.
 * - `objects` is an object store to borrow from, for example the objects of a local clone. Then the fetch gets only the
 *   objects that the clone does not have. The cache does not write to that store.
 * - The trees that a merge test makes go to a temporary folder, so a test leaves no object in the cache.
 * - The fetch uses the credential helper of the GitHub CLI, and git asks for nothing (`NO_PROMPT_ENV`).
 *
 * This entry point registers no procedures. The procedure of the merge test is `git.merge.probe`.
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { answerCode, runCommand } from "@procedures/shell/command";
import { GH_CREDENTIAL_ARGS } from "./network.js";
import { GitRepoFiles, nodeGitFileAccess } from "./repo-files.js";
import { gitSubcommand } from "./shared-tree.js";
import { startStep } from "./step-duration.js";

/** The name of the tracer of the merge test */
export const MERGE_PROBE_SCOPE = "@procedures/git/merge-probe";

/** The names of the attributes of the span of a merge test. The span has no name of a repository, a branch or a path. */
export const MERGE_PROBE_ATTRIBUTES = {
  /** The end of the test: `clean`, `conflict` or `failed` */
  outcome: "procedure.git.merge_probe.outcome",
  /** The count of the paths with a conflict */
  conflicts: "procedure.git.merge_probe.conflicts",
  /** The class of the failure: the step of git, for example `fetch` */
  errorType: "error.type",
} as const;

/** The variables that stop each question of git and of Git Credential Manager to a person. */
export const NO_PROMPT_ENV: Readonly<Record<string, string>> = Object.freeze({ GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" });

/** The pull request to test: its repository, its number, the name of its base branch and the full id of its head commit. */
export interface MergeProbeTarget {
  readonly owner: string;
  readonly repo: string;
  readonly n: string | number;
  readonly base: string;
  readonly head: string;
}

/** The result of one git command of a merge test. `code` is null when git did not start or passed its time limit. */
export interface ProbeRunResult {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** The options of one git command: its folder, its time limit and the variables to add. */
export interface ProbeRunOptions {
  /** The folder of the repository, when it exists. The arguments name it too, with `--git-dir`. */
  readonly cwd?: string;
  readonly timeoutMs?: number;
  readonly env?: Readonly<Record<string, string>>;
  /** The signal that stops git. */
  readonly signal?: AbortSignal | undefined;
}

/** This function runs one git command with argv and no shell. It does not throw. */
export type ProbeRun = (cmd: "git", args: readonly string[], options?: ProbeRunOptions) => Promise<ProbeRunResult>;

/**
 * The result of a merge test: the conflicting paths, a clean merge, or a failure of git with its reason. `movedTo` is the head of
 * the pull request when it is not the head of the target. Then the result is of an old head, and the caller tests the new one.
 */
export type MergeProbe = (
  | { readonly outcome: "conflict"; readonly paths: readonly string[] }
  | { readonly outcome: "clean" }
  | { readonly outcome: "failed"; readonly why: string }
) & { readonly movedTo?: string };

/** The options of a merge test. */
export interface MergeProbeOptions {
  /** The folder of the bare caches: `<cache>/<owner>/<repo>.git`. */
  readonly cache: string;
  /** An object store to borrow from (`GIT_ALTERNATE_OBJECT_DIRECTORIES`), or none. */
  readonly objects?: string | undefined;
  /**
   * This function tells if a path exists. The path is a folder that `git init` makes at its end, so a whole cache gets no second
   * `git init`, and an empty folder gets one. The default reads the disk.
   */
  readonly exists?: ((path: string) => boolean) | undefined;
  /** The URL of the repository to fetch. The default is the repository on GitHub. */
  readonly url?: string | undefined;
  /** The time limit of the fetch in milliseconds. The default is `MERGE_PROBE_FETCH_MS`. */
  readonly fetchMs?: number | undefined;
  /** The time limit of each other git command in milliseconds. The default is `MERGE_PROBE_GIT_MS`. */
  readonly gitMs?: number | undefined;
  /** The signal that stops the test. Then the outcome is `failed`. */
  readonly signal?: AbortSignal | undefined;
}

/** The time limit of the fetch. The first fetch into an empty cache gets all the objects of the repository. */
export const MERGE_PROBE_FETCH_MS = 120_000;
/** The time limit of `git init` and of `git merge-tree`. */
export const MERGE_PROBE_GIT_MS = 30_000;

/** The flags of each fetch of the cache: no maintenance, no gc and no commit graph after the fetch. */
const LEAN = ["-c", "maintenance.auto=false", "-c", "gc.auto=0", "-c", "fetch.writeCommitGraph=false"] as const;

const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
/** The name of a repository on GitHub, for example `.github`. It is a part of a URL and of a path, so a first "-" is safe. */
const REPO = /^[A-Za-z0-9_.-]+$/;
/** What `git check-ref-format` refuses in the name of a branch. A first "-" is an option for git. */
// eslint-disable-next-line no-control-regex
const NO_BRANCH = /^-|[\u0000- \u007f~^:?*[\\]|\.\.|@\{|\/\/|(?:^|\/)\.|^\/|[/.]$|\.lock(?:\/|$)|^@?$/;
/** A full commit id (SHA-1 or SHA-256) */
const SHA = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i;
/** The id of a tree in the output of `merge-tree --write-tree` (SHA-1 or SHA-256) */
const TREE = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;

/** The default runner: `runCommand`, which stops the whole tree of git at the time limit. */
const runGit: ProbeRun = async (_cmd, args, options) => {
  const result = await runCommand("git", { args: [...args], cwd: options?.cwd, timeout: options?.timeoutMs, signal: options?.signal, env: { ...options?.env, LC_ALL: "C" }, maxOutputBytes: 16 * 1024 * 1024 });
  return { code: answerCode(result) ?? null, stdout: result.stdout, stderr: result.error ?? result.stderr };
};

/** This function gives the reason why the target is not safe for the argv of git, or undefined for a good target. */
export function badTarget(t: MergeProbeTarget): string | undefined {
  if (!NAME.test(t.owner) || !REPO.test(t.repo) || /^\.+$/.test(t.owner) || /^\.+$/.test(t.repo)) return `the repository name ${t.owner}/${t.repo} is not plain`;
  if (!/^\d+$/.test(String(t.n))) return `the pull request number ${String(t.n)} is not a number`;
  if (NO_BRANCH.test(t.base)) return `the base branch name ${t.base} is not plain`;
  if (!SHA.test(t.head)) return `the head ${t.head} is not a full commit id`;
  return undefined;
}

const linesOf = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

/** This function gives the first line of the error of a git command, for the text of a failed test. */
export function reasonOf(what: string, r: ProbeRunResult): string {
  const lines = linesOf(`${r.stderr}\n${r.stdout}`);
  const line = lines.find((text) => /^(fatal|error)\b/i.test(text)) ?? lines[0];
  return `git ${what}: ${line ?? (r.code === null ? "did not end" : `exit ${r.code}`)}`.slice(0, 160);
}

/** This function gives the id of the tree in the output of `merge-tree --write-tree`, or undefined for a merge that did not start. */
export function mergedTree(out: string): string | undefined {
  const [first = ""] = out.split(/\r?\n|\0/, 1);
  return TREE.test(first) ? first : undefined;
}

/**
 * This function gives the conflicted paths in the output of `merge-tree --write-tree --name-only`: the lines after the tree id.
 * It also reads the output of `-z`. Only there, git quotes no path.
 */
export function conflictedPaths(out: string): string[] {
  if (out.includes("\0")) {
    if (mergedTree(out) === undefined) return [];
    const fields = out.split("\0").slice(1);
    return fields.slice(0, fields.indexOf(""));
  }
  const lines = out.split("\n").map((line) => line.trim());
  const start = lines.findIndex((line) => TREE.test(line));
  if (start < 0) return [];
  const end = lines.indexOf("", start);
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

/** The folder of the bare cache of a repository. */
export const cacheDir = (cache: string, t: Pick<MergeProbeTarget, "owner" | "repo">): string => join(cache, t.owner, `${t.repo}.git`);

/** A bare cache after its fetch: its folder, the variables of each git command in it, and the ref of the base branch. Or the reason of a failure. */
export type CacheFetch = { readonly dir: string; readonly env: Readonly<Record<string, string>>; readonly base: string } | { readonly why: string };

/** The ref of the head of a pull request in the cache. */
export const pullRef = (n: string | number): string => `refs/remotes/pull/${String(n)}`;

/**
 * This function gives the ref of a base branch in the cache. Its name has no folder, because the ref of a branch `a` that is gone
 * stops a ref `a/b`.
 */
const baseRef = (base: string): string => `refs/remotes/base/${createHash("sha256").update(base).digest("hex")}`;

/** This function gives a folder as one entry of `GIT_ALTERNATE_OBJECT_DIRECTORIES`. Git reads a quoted entry with the delimiter in it. */
const alternate = (folder: string): string => (folder.includes(delimiter) || folder.startsWith('"') ? JSON.stringify(folder) : folder);

/** This function gives the variables of a git command that writes its objects to a folder and reads the objects of the cache. */
const writesTo = (folder: string, dir: string, objects: string | undefined): Readonly<Record<string, string>> => ({
  GIT_OBJECT_DIRECTORY: folder,
  GIT_ALTERNATE_OBJECT_DIRECTORIES: [alternate(join(resolve(dir), "objects")), ...(objects ? [objects] : [])].join(delimiter),
});

/**
 * This function fetches the base branch and the heads of pull requests into the bare cache of their repository. It makes the cache when
 * none exists. The caller examines the names first (`badTarget`).
 */
export async function fetchCache(t: Pick<MergeProbeTarget, "owner" | "repo" | "base">, pulls: readonly (string | number)[], options: MergeProbeOptions, run: ProbeRun = runGit): Promise<CacheFetch> {
  const dir = cacheDir(options.cache, t);
  const env = { ...NO_PROMPT_ENV, ...(options.objects ? { GIT_ALTERNATE_OBJECT_DIRECTORIES: options.objects } : {}) };
  if (!(options.exists ?? existsSync)(join(dir, "objects", "info"))) {
    const init = await run("git", ["init", "-q", "--bare", dir], { timeoutMs: options.gitMs ?? MERGE_PROBE_GIT_MS, env: NO_PROMPT_ENV, signal: options.signal });
    if (init.code !== 0) return { why: reasonOf("init", init) };
  }
  const base = baseRef(t.base);
  const url = options.url ?? `https://github.com/${t.owner}/${t.repo}.git`;
  const refs = [`+refs/heads/${t.base}:${base}`, ...pulls.map((n) => `+refs/pull/${String(n)}/head:${pullRef(n)}`)];
  const args = [...LEAN, ...GH_CREDENTIAL_ARGS, "--git-dir", dir, "fetch", "-q", "--no-tags", "--no-write-fetch-head", "--no-recurse-submodules", url, ...refs];
  const fetch = await run("git", args, { cwd: dir, timeoutMs: options.fetchMs ?? MERGE_PROBE_FETCH_MS, env, signal: options.signal });
  return fetch.code === 0 ? { dir, env, base } : { why: reasonOf("fetch", fetch) };
}

async function testMerge(t: MergeProbeTarget, options: MergeProbeOptions, run: ProbeRun): Promise<MergeProbe> {
  const bad = badTarget(t);
  if (bad !== undefined) return { outcome: "failed", why: bad };
  let made: string | undefined;
  let moved: { readonly movedTo?: string } = {};
  try {
    const cache = await fetchCache(t, [t.n], options, run);
    if ("why" in cache) return { outcome: "failed", why: cache.why };
    const { dir, env, base } = cache;
    const now = new GitRepoFiles(resolve(dir), nodeGitFileAccess()).ref(pullRef(t.n));
    if (now !== null && now !== t.head.toLowerCase()) moved = { movedTo: now };
    made = await mkdtemp(join(tmpdir(), "git-merge-probe-"));
    const args = ["-c", "core.quotePath=false", "--git-dir", dir, "merge-tree", "--write-tree", "-z", "--name-only", "--no-messages", base, t.head.toLowerCase()];
    const merge = await run("git", args, { cwd: dir, timeoutMs: options.gitMs ?? MERGE_PROBE_GIT_MS, env: { ...env, ...writesTo(made, dir, options.objects) }, signal: options.signal });
    if (merge.code === 0) return { outcome: "clean", ...moved };
    // Exit 1 is also the exit of "not something we can merge" (a head that the fetch did not bring). A conflict writes
    // the id of its tree first: no tree id is a failure, not a conflict.
    if (merge.code === 1 && mergedTree(merge.stdout) !== undefined) return { outcome: "conflict", paths: conflictedPaths(merge.stdout), ...moved };
    return { outcome: "failed", why: reasonOf("merge-tree", merge), ...moved };
  } catch (e) {
    return { outcome: "failed", why: `git: ${e instanceof Error ? e.message : String(e)}`.slice(0, 160), ...moved };
  } finally {
    try {
      if (made !== undefined) await rm(made, { recursive: true, force: true });
    } catch {
      // A folder that stays is no fault of the test: the system cleans its temporary folder
    }
  }
}

/**
 * This function tests the merge of the head of a pull request into the current base branch. It does not throw.
 * `merge-tree` exits 0 for a clean merge, and 1 with a tree id for a conflict. Each other end is a failure. The test is one
 * span with the outcome, and the git commands are its children.
 */
export async function probeMerge(t: MergeProbeTarget, options: MergeProbeOptions, run: ProbeRun = runGit): Promise<MergeProbe> {
  return trace.getTracer(MERGE_PROBE_SCOPE).startActiveSpan("git.merge_probe", { kind: SpanKind.INTERNAL }, async (span) => {
    const timer = startStep("git.merge_probe");
    // The step of a failure is the git command that started last, and no part of its text
    let step = "target";
    const result = await testMerge(t, options, (cmd, args, given) => {
      step = gitSubcommand(args);
      return run(cmd, args, given);
    });
    timer.end(result.outcome, result.outcome === "failed" ? step : undefined);
    span.setAttribute(MERGE_PROBE_ATTRIBUTES.outcome, result.outcome);
    if (result.outcome === "conflict") span.setAttribute(MERGE_PROBE_ATTRIBUTES.conflicts, result.paths.length);
    if (result.outcome === "failed") {
      // The reason can hold the name of a repository or a path, so the span gets only the step
      span.setAttribute(MERGE_PROBE_ATTRIBUTES.errorType, step);
      span.setStatus({ code: SpanStatusCode.ERROR });
    }
    span.end();
    return result;
  });
}

/** This function gives the short text of the conflicting paths: at most `limit` names, then "and N more". */
export function pathsText(paths: readonly string[], limit = 4): string {
  if (!paths.length) return "paths that git did not name";
  const shown = paths.slice(0, limit).join(", ");
  return paths.length > limit ? `${shown} and ${paths.length - limit} more` : shown;
}

/** The files of a repository for which the version of the base branch wins a conflict, for example generated files. */
export interface TakeBaseRule {
  /** This function tells if the version of the base branch wins for a path. */
  readonly test: (path: string) => boolean;
  /** The name of these files in the text, for example `docs/generated/*`. */
  readonly label: string;
}

/**
 * This function gives the next step of a pull request with a merge conflict. The step merges the base into the branch, and takes
 * the base version of each file of `takeBase`. Then it repairs the other paths and pushes. `paths` is undefined when only GitHub
 * told the conflict.
 */
export function conflictNext(t: Pick<MergeProbeTarget, "base">, paths?: readonly string[], takeBase?: TakeBaseRule): string {
  const take = takeBase === undefined ? [] : [`take the version of origin/${t.base} for each ${takeBase.label} file (git checkout origin/${t.base} -- <path>)`];
  const merge = `git fetch origin ${t.base}, then git merge origin/${t.base} into the branch (no rebase)`;
  if (paths === undefined) return [merge, `git merge-tree --write-tree origin/${t.base} HEAD lists the conflicting paths`, ...take, "fix the other paths", "commit the merge and push"].join("; ");
  const other = takeBase === undefined ? paths : paths.filter((path) => !takeBase.test(path));
  return [merge, ...(other.length < paths.length ? take : []), ...(other.length ? [`fix ${pathsText(other, 6)}`] : []), "commit the merge and push"].join("; ");
}
