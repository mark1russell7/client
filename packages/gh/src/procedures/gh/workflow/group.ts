/**
 * gh.workflow.group procedure
 *
 * What a dispatch of a workflow does to the runs of its concurrency group
 */

import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { ACTIVE_RUN_STATUSES, dispatchGroups, pendingInputsRisk, workflowGroups, type GroupRun } from "../../../dispatch-group.js";
import type { GhGroupRun, GhWorkflowGroupInput, GhWorkflowGroupOutput } from "../../../types.js";
import { ghApi } from "../api.js";

/** The runs of one page of the REST API. */
const PAGE = 100;

const CONTENT = z.object({ content: z.string() });
const RUNS = z.object({
  workflow_runs: z.array(z.object({ id: z.number(), html_url: z.string(), status: z.string(), event: z.string(), head_branch: z.string().nullable(), head_sha: z.string() })),
});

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
 */
export async function ghWorkflowGroup(input: GhWorkflowGroupInput, ctx: ProcedureContext): Promise<GhWorkflowGroupOutput> {
  const { workflow, ref: given, inputs, ...common } = input;
  const get = async (path: string, fields: Record<string, string | number> = {}): Promise<unknown> => (await ghApi({ ...common, endpoint: `repos/{owner}/{repo}${path}`, fields }, ctx)).data;
  const { evaluateExpression, parseWorkflow } = await conventions();
  const { dispatchVerdict, groupNeedsCommit } = dispatchGroups(evaluateExpression);

  const ref = given ?? z.object({ default_branch: z.string() }).parse(await get("")).default_branch;
  const file = CONTENT.parse(await get(`/contents/.github/workflows/${workflow}`, { ref }));
  const text = Buffer.from(file.content, "base64").toString("utf8");
  const { parseYaml } = await import("@procedures/json");
  const { concurrency, jobGroups } = workflowGroups(parseWorkflow(workflow, text), parseYaml(text));
  const answer = { ref, jobGroups: [...jobGroups], ...(concurrency === null ? {} : { group: concurrency.group }) };
  if (concurrency === null) return { ...answer, verdict: "free", reason: "the workflow has no concurrency group", cancels: [], behind: [], unsure: [], complete: true };

  const sha = groupNeedsCommit(concurrency) ? z.object({ sha: z.string() }).parse(await get(`/commits/${encodeURIComponent(ref)}`)).sha : null;
  // A run can change its state between two reads, so its id counts one time.
  const found = new Map<number, GroupRun>();
  let complete = true;
  for (const status of ACTIVE_RUN_STATUSES) {
    const { workflow_runs: runs } = RUNS.parse(await get(`/actions/workflows/${workflow}/runs`, { status, per_page: PAGE }));
    for (const run of runs) found.set(run.id, { id: run.id, url: run.html_url, status: run.status, event: run.event, branch: run.head_branch ?? "", sha: run.head_sha });
    if (runs.length === PAGE) complete = false;
  }
  const verdict = dispatchVerdict(concurrency, { ref, sha }, [...found.values()]);
  const risk = pendingInputsRisk(verdict, inputs ?? []);
  return {
    ...answer,
    verdict: verdict.kind,
    ...(verdict.kind === "waits" ? {} : { reason: verdict.reason }),
    cancels: verdict.kind === "cancels" ? verdict.runs.map(plain) : [],
    behind: verdict.kind === "cancels" || verdict.kind === "waits" ? verdict.behind.map(plain) : [],
    unsure: verdict.kind === "unknown" ? verdict.runs.map(plain) : [],
    ...(risk === null ? {} : { waitFirst: plain(risk) }),
    complete,
  };
}
