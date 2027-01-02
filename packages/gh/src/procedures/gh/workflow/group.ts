/**
 * gh.workflow.group procedure
 *
 * What a dispatch of a workflow does to the runs of its concurrency group
 */

import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { dispatchGroups, pendingInputsRisk, workflowGroups, type GroupRun } from "../../../dispatch-group.js";
import { readOpenRuns } from "../../../open-runs.js";
import type { GhGroupRun, GhWorkflowGroupInput, GhWorkflowGroupOutput } from "../../../types.js";
import { ghApi } from "../api.js";
import { ghGraphqlData } from "../graphql.js";

/** The runs of one page of the REST API. */
const PAGE = 100;
/** The most pages of the runs of one state. */
const PAGES_MOST = 5;

const CONTENT = z.object({ content: z.string() });
const RUNS = z.object({
  total_count: z.number().optional(),
  workflow_runs: z.array(z.object({ id: z.number(), html_url: z.string(), status: z.string(), event: z.string(), head_branch: z.string().nullable(), head_sha: z.string() })),
});

const FOLDER = z.object({
  repository: z.object({ object: z.object({ entries: z.array(z.object({ name: z.string(), object: z.object({ text: z.string().nullish() }).nullish() })) }).nullish() }),
});

/** This query gives the texts of all the workflow files at a ref. */
const FOLDER_QUERY = "query($owner: String!, $name: String!, $folder: String!) { repository(owner: $owner, name: $name) { object(expression: $folder) { ... on Tree { entries { name object { ... on Blob { text } } } } } } }";

/** This function gives the text of a group with one space between its words. */
const groupText = (group: string): string => group.trim().replace(/\s+/g, " ");

/**
 * This function loads the reader of workflow files. `@mark1russell7/conventions` is an optional peer dependency, because it is large and
 * only this procedure uses it.
 */
async function conventions(): Promise<typeof import("@mark1russell7/conventions")> {
  try {
    return await import("@mark1russell7/conventions");
  } catch (error) {
    throw new Error("gh.workflow.group: install @mark1russell7/conventions, which reads the expressions of a concurrency group", { cause: error });
  }
}

const plain = (run: GroupRun): GhGroupRun => ({ run: run.id, url: run.url, status: run.status, event: run.event, branch: run.branch, sha: run.sha });

/**
 * This function reads the workflow file at the ref and the active runs of the workflow. It tells which runs a dispatch cancels, and
 * which run it waits for. It starts no run and stops no run.
 *
 * A group is one for the whole repository. The function reads the runs of one workflow only, so `sharedWith` names each other file with the same
 * text of the group, in the workflow or in a job. The answer is then not complete.
 */
export async function ghWorkflowGroup(input: GhWorkflowGroupInput, ctx: ProcedureContext): Promise<GhWorkflowGroupOutput> {
  const { workflow, ref: given, inputs, ...common } = input;
  const get = async (path: string, fields: Record<string, string | number> = {}): Promise<unknown> => (await ghApi({ ...common, endpoint: `repos/{owner}/{repo}${path}`, fields }, ctx)).data;
  const { evaluateExpression, parseWorkflow } = await conventions();
  const { dispatchVerdict, groupNeedsCommit } = dispatchGroups(evaluateExpression);

  const repository = async () => z.object({ full_name: z.string(), default_branch: z.string() }).parse(await get(""));
  const home = given === undefined ? await repository() : undefined;
  const ref = given ?? home!.default_branch;
  const file = CONTENT.parse(await get(`/contents/.github/workflows/${workflow}`, { ref }));
  const { concurrency, jobGroups } = workflowGroups(parseWorkflow(workflow, Buffer.from(file.content, "base64").toString("utf8")));
  const answer = { ref, jobGroups: [...jobGroups], ...(concurrency === null ? {} : { group: concurrency.group }) };
  if (concurrency === null) return { ...answer, verdict: "free", reason: "the workflow has no concurrency group", cancels: [], behind: [], unsure: [], sharedWith: [], complete: true };

  // A group with the name or the file of its workflow is never the group of another file.
  const sharedWith: string[] = [];
  if (!/github\.workflow/.test(concurrency.group)) {
    const [owner = "", repoName = ""] = (common.repo ?? home?.full_name ?? (await repository()).full_name).split("/");
    const folder = FOLDER.parse(await ghGraphqlData(FOLDER_QUERY, common, ctx, { owner, name: repoName, folder: `${ref}:.github/workflows` })).repository.object?.entries ?? [];
    for (const { name, object } of folder) {
      if (name === workflow || !/\.ya?ml$/.test(name) || object?.text == null) continue;
      const other = parseWorkflow(name, object.text);
      if ([other.concurrency, ...other.jobs.map((job) => job.concurrency)].some((one) => one !== null && groupText(one.group) === groupText(concurrency.group))) sharedWith.push(name);
    }
  }

  const sha = groupNeedsCommit(concurrency) ? z.object({ sha: z.string() }).parse(await get(`/commits/${encodeURIComponent(ref)}`)).sha : null;
  const { runs, cut } = await readOpenRuns("open runs of a workflow", PAGES_MOST, async (status, page) => {
    const { total_count: total, workflow_runs } = RUNS.parse(await get(`/actions/workflows/${workflow}/runs`, { status, per_page: PAGE, page }));
    return { runs: workflow_runs, total };
  });
  const active = runs.map((run): GroupRun => ({ id: run.id, url: run.html_url, status: run.status, event: run.event, branch: run.head_branch ?? "", sha: run.head_sha }));
  const verdict = dispatchVerdict(concurrency, { ref, sha }, active);
  const risk = pendingInputsRisk(verdict, inputs ?? []);
  return {
    ...answer,
    verdict: verdict.kind,
    ...(verdict.kind === "waits" ? {} : { reason: verdict.reason }),
    cancels: verdict.kind === "cancels" ? verdict.runs.map(plain) : [],
    behind: verdict.kind === "cancels" || verdict.kind === "waits" ? verdict.behind.map(plain) : [],
    unsure: (verdict.kind === "unknown" ? verdict.runs : verdict.kind === "cancels" ? [...(verdict.mayCancel ?? []), ...(verdict.unsure ?? [])] : []).map(plain),
    ...(risk === null ? {} : { waitFirst: plain(risk) }),
    sharedWith,
    complete: cut.length === 0 && sharedWith.length === 0,
  };
}
