/**
 * gh.workflow.schedule procedure
 *
 * The schedule of a workflow, the periods that GitHub served or dropped, and the problem of its newest runs
 */

import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { CRON_SETTLE_MS, versionsFromAnswer, versionsQuery, type VersionsAnswer } from "../../../cron-history.js";
import { readRuns } from "../../../open-runs.js";
import { cronPeriodMs, cronTimes, dropRecord, fillOf, nextCronTime, RECONCILE_WINDOW_MS, scheduleProblem, schedulePeriods, type GreenRun, type ScheduledRun } from "../../../scheduled-runs.js";
import type { GhWorkflowScheduleInput, GhWorkflowScheduleOutput } from "../../../types.js";
import { ghApi } from "../api.js";
import { ghGraphqlBody } from "../graphql.js";

const DAY_MS = 86_400_000;
/** The runs of one page of the REST API. */
const PAGE = 100;
/** The most pages of the scheduled runs and of the green runs of a window. */
const PAGES_MOST = 10;
/** The newest scheduled runs, of any time, that tell the problem. */
const NEWEST = 10;

const REPO = z.object({ full_name: z.string(), default_branch: z.string() });
const WORKFLOW = z.object({ name: z.string(), path: z.string(), state: z.string(), html_url: z.string() });
const RUNS = z.object({
  total_count: z.number().optional(),
  workflow_runs: z.array(z.object({ id: z.number(), status: z.string(), conclusion: z.string().nullable(), created_at: z.string(), html_url: z.string(), event: z.string() })),
});

const isoOf = (ms: number): string => new Date(ms).toISOString();

/**
 * This function reads the cron lines of a workflow and their history, its scheduled runs and its green runs in the window, and its newest
 * scheduled runs. It counts the periods with no scheduled run from the last change of the cron lines. GitHub can take time to take a new schedule,
 * so the periods in the first `CRON_SETTLE_MS` after a change do not count. The newest runs tell the problem, so it is the same for each window. It starts no run.
 */
export async function ghWorkflowSchedule(input: GhWorkflowScheduleInput, ctx: ProcedureContext): Promise<GhWorkflowScheduleOutput> {
  const { workflow, days, ...common } = input;
  const get = async (path: string, fields: Record<string, string | number> = {}): Promise<unknown> => (await ghApi({ ...common, endpoint: `repos/{owner}/{repo}${path}`, fields }, ctx)).data;
  const readPage = async (fields: Record<string, string | number>) => {
    const { total_count: total, workflow_runs } = RUNS.parse(await get(`/actions/workflows/${workflow}/runs`, fields));
    return { runs: workflow_runs, total };
  };
  const { parseYaml } = await import("@procedures/json");
  const now = Date.now();
  const start = now - (days === undefined ? RECONCILE_WINDOW_MS : days * DAY_MS);

  const repo = REPO.parse(await get(""));
  const { name, path, state, html_url: url } = WORKFLOW.parse(await get(`/actions/workflows/${workflow}`));
  const key = `${repo.full_name} ${path.replace(/^.*\//, "")}`;
  const read = versionsFromAnswer([key], (await ghGraphqlBody(versionsQuery([key], start, now), common, ctx)) as VersionsAnswer, { parse: (text) => parseYaml(text) })[key];
  if (read === undefined || "error" in read) throw new Error(`gh.workflow.schedule: the history of ${path} does not read: ${read?.error ?? "no answer"}`);

  const current = read.versions.at(-1);
  const crons = [...(current?.lines ?? [])];
  const period = cronPeriodMs(crons, now);
  const base = { name, path, url, state, crons };
  if (current === undefined || crons.length === 0) return base;

  const since = Date.parse(current.at);
  const from = since > start ? since + CRON_SETTLE_MS : start;
  const { runs: scheduled, whole } = await readRuns("scheduled runs of a workflow", PAGES_MOST, (page) => readPage({ event: "schedule", created: `>=${isoOf(Math.max(start, since))}`, per_page: PAGE, page }));
  if (!whole) throw new Error(`gh.workflow.schedule: the window has more than ${PAGES_MOST * PAGE} scheduled runs. Give fewer days`);
  const runs: readonly ScheduledRun[] = (await readPage({ event: "schedule", per_page: NEWEST })).runs;
  const green = { status: "success", branch: repo.default_branch };
  const inWindow = await readRuns("green runs of a workflow", PAGES_MOST, (page) => readPage({ ...green, created: `>=${isoOf(start)}`, per_page: PAGE, page }));
  // With no green run in the window, the newest one before it tells since when the workflow is not green.
  const greens: readonly GreenRun[] = inWindow.runs.length > 0 ? inWindow.runs : (await readPage({ ...green, per_page: 1 })).runs;

  const slots = cronTimes(crons, from, now);
  const filled = new Map<number, string>();
  slots.forEach((slot, i) => {
    const fill = fillOf({ slot, next: slots[i + 1] ?? nextCronTime(crons, slot) ?? now }, greens, now);
    if (fill !== null) filled.set(slot, fill.event ?? "any event");
  });
  const record = dropRecord(schedulePeriods({ crons, scheduled: scheduled.map((run) => Date.parse(run.created_at)), started: [], filled, from, now }));
  const problem = scheduleProblem({ repo: repo.full_name, name, crons, runs, scheduledSince: since, workflowUrl: url, now, file: workflow, green: greens[0] ?? null, state });
  const next = nextCronTime(crons, now);
  return {
    ...base,
    since: isoOf(since),
    ...(period === null ? {} : { periodMs: period }),
    ...(next === null ? {} : { next: isoOf(next) }),
    ...(inWindow.whole ? {} : { greensCut: true }),
    record: { slots: record.slots, scheduled: record.scheduled, dropped: record.dropped, filled: record.filled, unserved: record.unserved, ...(record.rate === null ? {} : { rate: record.rate }), ...(record.newestDrop === null ? {} : { newestDrop: record.newestDrop }) },
    ...(problem === null ? {} : { problem: { kind: problem.kind, text: problem.text, url: problem.url } }),
  };
}
