/**
 * The reads `gh run list --json` and `gh run view --json` as reads of the REST API.
 *
 * gh makes these reads from the same API, with no ETag. GitHub does not count an answer 304, so a client with conditional requests
 * (`createConditionalGet`) makes a read free when nothing changed. This module gives the path of the read, and it writes the answer in the
 * form of gh, so a caller keeps its code.
 *
 * The module takes only the forms that have one page and the fields of `RUN_FIELDS`. The jobs of a run, a `--jq` filter, a workflow
 * by its name and a list of more than 100 runs need gh: `runRead` gives null for them.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { REPO_PATTERN } from "./ref-patterns.js";

/** The field of the REST API for each field of `gh run --json`. The field `workflowName` needs a read of the workflows. */
const RUN_FIELDS: Readonly<Record<string, string>> = {
  attempt: "run_attempt",
  conclusion: "conclusion",
  createdAt: "created_at",
  databaseId: "id",
  displayTitle: "display_title",
  event: "event",
  headBranch: "head_branch",
  headSha: "head_sha",
  number: "run_number",
  startedAt: "run_started_at",
  status: "status",
  updatedAt: "updated_at",
  url: "html_url",
  workflowDatabaseId: "workflow_id",
  workflowName: "",
};

/** The largest page of the REST API. */
const PAGE = 100;

/** The number of runs that `gh run list` gives with no `--limit`. */
const DEFAULT_LIMIT = "20";

/** The query parameter of each option of `gh run list`, by its long name. */
const LIST_QUERY = { "--branch": "branch", "--commit": "head_sha", "--event": "event", "--status": "status" } as const;

/** The long name of each option with a value that this module knows. */
const OPTIONS: Readonly<Record<string, string>> = { "-R": "--repo", "-w": "--workflow", "-b": "--branch", "-c": "--commit", "-e": "--event", "-s": "--status", "-L": "--limit" };
const LONG: ReadonlySet<string> = new Set([...Object.values(OPTIONS), "--json"]);

/** A read of workflow runs: its path, the repository, and the fields that the caller asks for. */
export interface RunRead {
  readonly path: string;
  readonly repo: string;
  readonly fields: readonly string[];
  /** The value `true` is a list of runs, and `false` is one run. */
  readonly list: boolean;
}

/** This function gives the options of a call by their long names, or null for a word or an option that this module does not know. */
function optionsOf(words: readonly string[]): ReadonlyMap<string, string> | null {
  const options = new Map<string, string>();
  for (let at = 0; at < words.length; at += 2) {
    const name = OPTIONS[words[at] ?? ""] ?? words[at] ?? "";
    const value = words[at + 1];
    if (!LONG.has(name) || value === undefined || value === "" || options.has(name)) return null;
    options.set(name, value);
  }
  return options;
}

/** This function gives the read of the arguments of gh, or null when gh must run. */
export function runRead(args: readonly string[]): RunRead | null {
  const [command, verb, ...rest] = args;
  if (command !== "run" || (verb !== "list" && verb !== "view")) return null;
  const list = verb === "list";
  const id = list ? "" : (rest.shift() ?? "");
  if (!list && !/^\d+$/.test(id)) return null;
  const options = optionsOf(rest);
  const repo = options?.get("--repo") ?? "";
  const fields = (options?.get("--json") ?? "").split(",");
  if (options === null || !REPO_PATTERN.test(repo) || !fields.every((field) => Object.hasOwn(RUN_FIELDS, field))) return null;
  if (!list) return options.size === 2 ? { path: `repos/${repo}/actions/runs/${id}?exclude_pull_requests=true`, repo, fields, list } : null;
  const limit = options.get("--limit") ?? DEFAULT_LIMIT;
  const workflow = options.get("--workflow");
  if (!/^[1-9]\d*$/.test(limit) || Number(limit) > PAGE || (workflow !== undefined && !/^[\w.-]+\.ya?ml$/.test(workflow))) return null;
  const query = new URLSearchParams({ per_page: limit, exclude_pull_requests: "true" });
  for (const [option, name] of Object.entries(LIST_QUERY)) {
    const value = options.get(option);
    if (value !== undefined) query.set(name, value);
  }
  return { path: `repos/${repo}/actions/${workflow === undefined ? "" : `workflows/${workflow}/`}runs?${query}`, repo, fields, list };
}

/** A read of the REST API: a path in, the parsed JSON out. A failed read throws, and its error has the field `status`. */
export type RunGet = (path: string) => Promise<unknown>;

/** This function gives the records of a field of an answer. An answer with no such list is not a read. */
function recordsOf(body: unknown, field: string): Readonly<Record<string, unknown>>[] {
  const list = isRecord(body) ? body[field] : undefined;
  if (!Array.isArray(list) || !list.every(isRecord)) throw new Error(`the answer has no list ${field}`);
  return list;
}

/** This function reads the name of each workflow of the runs. A workflow that the token cannot read has an empty name, as in gh. */
async function workflowNames(repo: string, runs: readonly Readonly<Record<string, unknown>>[], get: RunGet): Promise<ReadonlyMap<unknown, unknown>> {
  if (runs.length === 0) return new Map();
  // The first page only. The loop below reads each workflow of a run that this page does not have.
  const known = recordsOf(await get(`repos/${repo}/actions/workflows?per_page=${PAGE}`), "workflows");
  const names = new Map<unknown, unknown>(known.map((one) => [one["id"], one["name"]]));
  // The list does not have a workflow of another repository, and it has at most one page.
  for (const id of new Set(runs.map((run) => run["workflow_id"]))) {
    if (names.has(id)) continue;
    try {
      const one = await get(`repos/${repo}/actions/workflows/${String(id)}`);
      names.set(id, isRecord(one) ? one["name"] : "");
    } catch (error) {
      if (!isRecord(error) || error["status"] !== 404) throw error;
      names.set(id, "");
    }
  }
  return names;
}

/** This function reads the runs with `get`, and gives them in the form of `gh run --json`: a run with no conclusion has an empty text. */
export async function readRuns(read: RunRead, get: RunGet): Promise<unknown> {
  const body = await get(read.path);
  if (!read.list && !isRecord(body)) throw new Error("the answer is not a run");
  const runs = read.list ? recordsOf(body, "workflow_runs") : [body as Readonly<Record<string, unknown>>];
  const names = read.fields.includes("workflowName") ? await workflowNames(read.repo, runs, get) : new Map<unknown, unknown>();
  const out = runs.map((run) => Object.fromEntries(read.fields.map((field) => [field, (field === "workflowName" ? names.get(run["workflow_id"]) : run[RUN_FIELDS[field] ?? ""]) ?? ""])));
  return read.list ? out : out[0];
}
