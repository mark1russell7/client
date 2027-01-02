/**
 * gh.workflow.schedule procedure
 *
 * The schedule of a workflow, the periods that GitHub served or dropped, and the problem of its newest runs
 */

import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { versionsFromAnswer, versionsQuery, type VersionsAnswer } from "../../../cron-history.js";
import { cronPeriodMs, cronTimes, dropRecord, fillOf, nextCronTime, RECONCILE_WINDOW_MS, scheduleProblem, schedulePeriods, type GreenRun, type ScheduledRun } from "../../../scheduled-runs.js";
import type { GhWorkflowScheduleInput, GhWorkflowScheduleOutput } from "../../../types.js";
import { ghApi } from "../api.js";
import { ghGraphqlBody } from "../graphql.js";

const DAY_MS = 86_400_000;
/** The runs of one page of the REST API. */
const PAGE = 100;
/** The most pages of the scheduled runs of a window. */
const PAGES_MOST = 10;

const REPO = z.object({ full_name: z.string(), default_branch: z.string() });
const WORKFLOW = z.object({ name: z.string(), path: z.string(), state: z.string(), html_url: z.string() });
const RUNS = z.object({
  workflow_runs: z.array(z.object({ id: z.number(), status: z.string(), conclusion: z.string().nullable(), created_at: z.string(), html_url: z.string(), event: z.string() })),
});

const isoOf = (ms: number): string => new Date(ms).toISOString();

/**
 * This function reads the cron lines of a workflow and their history, its scheduled runs in the window, and its newest green runs. It
 * counts the periods with no scheduled run from the last change of the cron lines. It starts no run.
 */
export async function ghWorkflowSchedule(input: GhWorkflowScheduleInput, ctx: ProcedureContext): Promise<GhWorkflowScheduleOutput> {
  const { workflow, days, ...common } = input;
  const get = async (path: string, fields: Record<string, string | number> = {}): Promise<unknown> => (await ghApi({ ...common, endpoint: `repos/{owner}/{repo}${path}`, fields }, ctx)).data;
  const now = Date.now();
  const start = now - (days === undefined ? RECONCILE_WINDOW_MS : days * DAY_MS);

  const repo = REPO.parse(await get(""));
  const { name, path, state, html_url: url } = WORKFLOW.parse(await get(`/actions/workflows/${workflow}`));
  const key = `${repo.full_name} ${path.replace(/^.*\//, "")}`;
  const read = versionsFromAnswer([key], (await ghGraphqlBody(versionsQuery([key], start, now), common, ctx)) as VersionsAnswer)[key];
  if (read === undefined || "error" in read) throw new Error(`gh.workflow.schedule: the history of ${path} does not read: ${read?.error ?? "no answer"}`);

  const current = read.versions.at(-1);
  const crons = [...(current?.lines ?? [])];
  const period = cronPeriodMs(crons, now);
  const base = { name, path, url, state, crons };
  if (current === undefined || period === null) return base;

  const since = Date.parse(current.at);
  const from = Math.max(start, since);
  const scheduled: ScheduledRun[] = [];
  for (let page = 1; ; page++) {
    const { workflow_runs: runs } = RUNS.parse(await get(`/actions/workflows/${workflow}/runs`, { event: "schedule", created: `>=${isoOf(from)}`, per_page: PAGE, page }));
    scheduled.push(...runs);
    if (runs.length < PAGE) break;
    if (page === PAGES_MOST) throw new Error(`gh.workflow.schedule: the window has more than ${PAGES_MOST * PAGE} scheduled runs. Give fewer days`);
  }
  // With no run in the window, the newest scheduled run before it tells since when GitHub makes none.
  const runs = scheduled.length > 0 ? scheduled : RUNS.parse(await get(`/actions/workflows/${workflow}/runs`, { event: "schedule", per_page: 1 })).workflow_runs;
  const greens: GreenRun[] = RUNS.parse(await get(`/actions/workflows/${workflow}/runs`, { status: "success", branch: repo.default_branch, per_page: PAGE })).workflow_runs;

  const slots = cronTimes(crons, from, now);
  const filled = new Map<number, string>();
  slots.forEach((slot, i) => {
    const green = fillOf({ slot, next: slots[i + 1] ?? nextCronTime(crons, slot) ?? now }, greens, now);
    if (green !== null) filled.set(slot, green.event ?? "any event");
  });
  const record = dropRecord(schedulePeriods({ crons, scheduled: scheduled.map((run) => Date.parse(run.created_at)), started: [], filled, from, now }));
  const problem = scheduleProblem({ repo: repo.full_name, name, crons, runs, scheduledSince: since, workflowUrl: url, now, file: workflow, green: greens[0] ?? null, state });
  // GitHub starts no run of a workflow that is not active.
  const next = state === "active" ? nextCronTime(crons, now) : null;
  return {
    ...base,
    since: isoOf(since),
    periodMs: period,
    ...(next === null ? {} : { next: isoOf(next) }),
    record: { slots: record.slots, scheduled: record.scheduled, dropped: record.dropped, filled: record.filled, unserved: record.unserved, ...(record.rate === null ? {} : { rate: record.rate }), ...(record.newestDrop === null ? {} : { newestDrop: record.newestDrop }) },
    ...(problem === null ? {} : { problem: { kind: problem.kind, text: problem.text, url: problem.url } }),
  };
}
