/**
 * `@procedures/gh/scheduled-runs`: the schedules of the workflows of GitHub Actions, and the runs that GitHub made for them.
 *
 * - A workflow is scheduled when its file has `on: schedule` with one or more `cron` lines.
 * - The newest completed scheduled run of the workflow is red: it failed, timed out or did not start. That is a problem.
 * - The workflow has no scheduled run for some periods: that is a problem too. GitHub stops the schedules of a repository
 *   with no activity for 60 days, and a cron line can be wrong.
 * - The period is the largest gap between two times of the cron lines. Thus a cron for the work days only has a period of
 *   3 days. The times are UTC, as GitHub runs them.
 * - GitHub can drop a scheduled event under high load. `schedulePeriods` and `dropRecord` count these events, and
 *   `reconcileDue` gives the period that a caller can start by hand.
 *
 * The times come from `@mark1russell7/algebra/cron`. This module has no I/O and reads no clock. The procedure
 * `gh.workflow.schedule` reads the file and the runs. The entry `/cron-history` has the cron lines of the past.
 */

import { fireTimes, nextFire, parseCron, type Cron } from "@mark1russell7/algebra/cron";

const MIN_MS = 60_000;
const DAY_MS = 24 * 60 * MIN_MS;

/** GitHub can start a scheduled run late. A run this much after its time still counts as on time. */
export const SCHEDULE_GRACE_MS: number = 60 * MIN_MS;

/** The conclusions of a red run. */
export const RED_CONCLUSIONS: readonly string[] = ["failure", "timed_out", "startup_failure"];

/** The largest value of each field of a cron line, in the order of the fields. */
const FIELD_HIGH: readonly number[] = [59, 23, 31, 12, 7];

/**
 * This function reads one cron line as GitHub reads it, or gives `null` for a line that it cannot read. A line has 5 fields.
 * GitHub takes a step after one number: `20/15` starts at 20. GitHub does not take a macro, for example `@daily`.
 */
export function gitHubCron(line: string): Cron | null {
  const fields = line.trim().split(/\s+/);
  if (fields.length !== FIELD_HIGH.length) return null;
  const full = fields.map((field, i) => field.split(",").map((part) => part.replace(/^(\w+)\/(\d+)$/, `$1-${FIELD_HIGH[i]}/$2`)).join(",")).join(" ");
  const read = parseCron(full);
  return read.ok ? read.cron : null;
}

const readable = (lines: readonly string[]): Cron[] => lines.map(gitHubCron).filter((cron): cron is Cron => cron !== null);

/** This function gives the times of the schedules in a window, sorted and with no repeats. The window sets the count, so there is no other limit. */
function timesOf(crons: readonly Cron[], from: number, to: number): number[] {
  const times = crons.map((cron) => fireTimes(cron, from, to, { limit: Number.MAX_SAFE_INTEGER }));
  return [...new Set(times.flat())].sort((a, b) => a - b);
}

/** This function tells if a schedule has the same times on each day. */
const eachDay = (cron: Cron): boolean => cron.days.length === 31 && cron.months.length === 12 && cron.weekdays.length === 7;

/**
 * This function gives the largest gap between two times of the cron lines, in ms, over two years from `from`. A schedule
 * that runs once in that time has a period of one year. It gives `null` when no line is readable or none runs.
 */
export function cronPeriodMs(lines: readonly string[], from: number = Date.UTC(2026, 0, 1)): number | null {
  const crons = readable(lines);
  // The times of a schedule of each day repeat after one day, so two days have each gap.
  const times = timesOf(crons, from, from + (crons.every(eachDay) ? 2 : 2 * 366) * DAY_MS);
  if (times.length === 0) return null;
  if (times.length === 1) return 366 * DAY_MS;
  return times.reduce((gap, time, i) => (i === 0 ? 0 : Math.max(gap, time - (times[i - 1] ?? time))), 0);
}

/** This function gives the times of the cron lines from `from` (included) to `to` (not included), sorted and with no repeats. */
export function cronTimes(lines: readonly string[], from: number, to: number): number[] {
  return Number.isFinite(from) && Number.isFinite(to) && to > from ? timesOf(readable(lines), from, to) : [];
}

/** This function gives the first time of the cron lines after `after` (not included), or `null` when there is none. */
export function nextCronTime(lines: readonly string[], after: number): number | null {
  const times = readable(lines).map((cron) => nextFire(cron, after)).filter((time): time is number => time !== undefined);
  return times.length === 0 ? null : Math.min(...times);
}

/**
 * The window of the record of the dropped periods. GitHub can drop a scheduled event under high load.
 *
 * - A period runs from one time of the cron lines to the next time. A scheduled run serves the period in which GitHub made it.
 * - A caller can start the current period one time when its grace passed and GitHub made no scheduled run in it. Such a start serves the period too.
 * - A period that GitHub served gets no start. A scheduled run that comes after the grace and after the start makes a second run.
 *   The record counts such a period, so the rate of the second runs is measured.
 * - A green run of the workflow on the default branch fills its period, for each event. Such a period needs no start.
 */
export const RECONCILE_WINDOW_MS: number = 7 * DAY_MS;

/** The grace of a period: SCHEDULE_GRACE_MS, or half of a shorter period. GitHub can make the run of the period late. */
export function periodGrace(slot: number, next: number): number {
  return Math.min(SCHEDULE_GRACE_MS, (next - slot) / 2);
}

/** One period of a schedule, and the runs that served it. */
export interface Period {
  /** The time of the cron lines that begins the period. */
  readonly slot: number;
  /** The next time: the end of the period. */
  readonly next: number;
  /** GitHub made a scheduled run in the period. */
  readonly scheduled: boolean;
  /** The caller started the workflow for the period. */
  readonly started: boolean;
  /** The event of a green run that filled a period with no scheduled run, or `null`. */
  readonly filled: string | null;
}

/** A green push run of this age or less fills a period of a shorter cron. For example, a site has a cron of each 3 hours, and its pushes deploy it each day. */
export const PUSH_FRESH_MS: number = 12 * 60 * MIN_MS;

/** The events of a run that a push starts, directly or through another workflow. */
const PUSH_EVENTS: ReadonlySet<string> = new Set(["push", "workflow_run"]);

/**
 * This function gives the green run that fills a period, or `null`. `greens` are the green runs of the workflow on the default branch.
 *
 * - A green run of any event in the period fills it.
 * - The fallback: the newest green push run is `PUSH_FRESH_MS` old or less at the end of the period, or at `now`. It counts only for a period that is
 *   shorter than this limit, so a push of the day does not fill a nightly.
 */
export function fillOf(p: { readonly slot: number; readonly next: number }, greens: readonly GreenRun[], now: number): GreenRun | null {
  const at = Math.min(now, p.next);
  const before = greens.map((run) => ({ run, t: Date.parse(run.created_at) })).filter(({ t }) => t <= at && t < p.next);
  const inside = before.find(({ t }) => t >= p.slot);
  if (inside) return inside.run;
  if (p.next - p.slot >= PUSH_FRESH_MS) return null;
  return before.find(({ run, t }) => PUSH_EVENTS.has(run.event ?? "") && at - t <= PUSH_FRESH_MS)?.run ?? null;
}

/**
 * This function gives the periods of a schedule from `from` to `now`, with the runs that served each one. `scheduled` are the
 * times at which GitHub made the scheduled runs, and `started` are the slots that the caller started. A period whose grace has
 * not passed is not in the list, because GitHub can still make its run. A `from` that is not finite gives no period: the
 * caller does not know where the schedule begins. `filled` gives the event of the green run that filled a slot.
 */
export function schedulePeriods(w: {
  readonly crons: readonly string[];
  readonly scheduled: readonly number[];
  readonly started: readonly number[];
  readonly filled?: ReadonlyMap<number, string>;
  readonly from: number;
  readonly now: number;
}): Period[] {
  const slots = cronTimes(w.crons, w.from, w.now);
  const last = slots[slots.length - 1];
  if (last === undefined) return [];
  const after = nextCronTime(w.crons, last) ?? last + 366 * DAY_MS;
  const started = new Set(w.started);
  const out: Period[] = [];
  slots.forEach((slot, i) => {
    const next = slots[i + 1] ?? after;
    if (w.now < slot + periodGrace(slot, next)) return;
    const scheduled = w.scheduled.some((t) => t >= slot && t < next);
    out.push({ slot, next, scheduled, started: started.has(slot), filled: scheduled ? null : w.filled?.get(slot) ?? null });
  });
  return out;
}

/** The record of the periods of one workflow in a window. */
export interface DropRecord {
  /** The periods whose grace passed. */
  readonly slots: number;
  /** The periods with a scheduled run. */
  readonly scheduled: number;
  /** The periods that the caller started. */
  readonly started: number;
  /** The periods with a scheduled run and a start of the caller: a second run. */
  readonly both: number;
  /** The periods with no scheduled run: GitHub dropped them. */
  readonly dropped: number;
  /** The dropped periods that a green run of another event filled. */
  readonly filled: number;
  /** The periods with no scheduled run, no start and no green run. */
  readonly unserved: number;
  /** dropped / slots, or `null` with no period. */
  readonly rate: number | null;
  /** The slot of the newest dropped period, as an ISO time. */
  readonly newestDrop: string | null;
}

/** This function gives the record of a list of periods. */
export function dropRecord(periods: readonly Period[]): DropRecord {
  const dropped = periods.filter((p) => !p.scheduled);
  const newest = dropped[dropped.length - 1];
  return {
    slots: periods.length,
    scheduled: periods.length - dropped.length,
    started: periods.filter((p) => p.started).length,
    both: periods.filter((p) => p.started && p.scheduled).length,
    dropped: dropped.length,
    filled: dropped.filter((p) => p.filled !== null).length,
    unserved: dropped.filter((p) => !p.started && p.filled === null).length,
    rate: periods.length ? dropped.length / periods.length : null,
    newestDrop: newest ? new Date(newest.slot).toISOString() : null,
  };
}

/**
 * This function gives the slot of the period that the caller can start at this time, or `null`. It is the period of `now`: its grace passed,
 * and GitHub made no scheduled run in it. The caller did not start it, and no green run filled it. `tried` are the slots with a failed start, or of a
 * workflow that GitHub turned off: they get no second start.
 */
export function reconcileDue(periods: readonly Period[], now: number, tried: ReadonlySet<number> = new Set()): number | null {
  const p = periods[periods.length - 1];
  if (!p || now >= p.next || p.scheduled || p.started || p.filled !== null || tried.has(p.slot)) return null;
  return p.slot;
}

/** A line `key: value` of a YAML text, also as an item of a list. */
interface YamlLine {
  /** The column of the key. */
  readonly column: number;
  /** The line starts an item of a list. */
  readonly item: boolean;
  readonly key: string;
  readonly value: string;
}

// The next functions read a line one time from left to right. A regular expression for the same work can read it again from each character.

/** This function gives a line of a YAML text without its comment. A `#` starts a comment at the start of the line or after a white space. */
function withoutComment(line: string): string {
  for (let at = line.indexOf("#"); at !== -1; at = line.indexOf("#", at + 1)) {
    if (at === 0 || line.charAt(at - 1).trim() === "") return line.slice(0, at);
  }
  return line;
}

/** This function reads a line `key: value` or `- key: value`. It gives `undefined` for a line with no colon. */
function yamlLine(line: string): YamlLine | undefined {
  const colon = line.indexOf(":");
  if (colon === -1) return undefined;
  const head = line.slice(0, colon);
  const text = head.trimStart();
  const item = text.startsWith("-");
  const key = item ? text.slice(1).trimStart() : text;
  return { column: head.length - key.length, item, key: key.trimEnd(), value: line.slice(colon + 1).trim() };
}

/** This function removes one quote at the start and one at the end of a value. */
function unquoted(value: string): string {
  return value.replace(/^['"]/, "").replace(/['"]$/, "");
}

/**
 * This function tells if a workflow file has the trigger workflow_dispatch in its `on`: in a list, in a map, or as the one event.
 * Only a workflow with this trigger can start by the API, so a caller cannot start the missed period of another workflow.
 */
export function hasDispatchTrigger(yaml: string): boolean {
  const lines = yaml.split(/\r?\n/).map(withoutComment);
  const at = lines.findIndex((l) => /^(?:on|"on"|'on')\s*:/.test(l));
  if (at < 0) return false;
  const rest = (lines[at] ?? "").replace(/^[^:]*:/, "");
  if (rest.trim()) return /\bworkflow_dispatch\b/.test(rest);
  for (const l of lines.slice(at + 1)) {
    if (/^\S/.test(l)) break;
    if (/^\s+(?:-\s*)?workflow_dispatch\s*(?::|$)/.test(l)) return true;
  }
  return false;
}

/** A scheduled run, as the runs API gives it. */
export interface ScheduledRun {
  readonly id: number;
  readonly status: string;
  readonly conclusion: string | null;
  readonly created_at: string;
  readonly html_url: string;
  /** "workflow_dispatch" for a run that the caller started for a dropped period. Else the run is a scheduled run. */
  readonly event?: string;
}

/** A problem of one scheduled workflow. */
export interface ScheduleProblem {
  readonly kind: "red" | "red-streak" | "missing" | "schedule-off";
  readonly key: string;
  readonly url: string;
  readonly text: string;
  /** For "red-streak": the time of the oldest red run of the streak. */
  readonly since?: string;
  /** For "missing": the time of the newest run that counts (or of the cron line), so the check can find repositories that stopped together. */
  readonly newest?: number;
}

/** The periods of a schedule with no green run before `scheduleProblem` names it. GitHub drops scheduled runs under load, so one missed period is normal. */
export const MISSING_PERIODS: number = 3;

/** The newest green run of a workflow, of any event: push, workflow_run, workflow_dispatch or schedule. */
export interface GreenRun {
  readonly created_at: string;
  readonly event?: string;
}

const days = (ms: number): string => {
  const h = Math.round(ms / (60 * MIN_MS));
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} days`;
};

/** The number of red runs in a row that makes a streak. */
export const RED_STREAK_MIN: number = 2;

const isRed = (r: ScheduledRun): boolean => r.status === "completed" && r.conclusion !== null && RED_CONCLUSIONS.includes(r.conclusion);

/**
 * This function gives the red runs in a row at the head of a list of runs, the newest first. A run that still runs is passed over.
 * A completed run that is not red (green, cancelled or skipped) ends the streak. The list is empty when the newest completed run is not red.
 */
export function redStreak(runs: readonly ScheduledRun[]): ScheduledRun[] {
  const streak: ScheduledRun[] = [];
  for (const r of runs) {
    if (r.status !== "completed") continue;
    if (!isRed(r)) break;
    streak.push(r);
  }
  return streak;
}

const stamp = (r: ScheduledRun): string => `${r.created_at.slice(0, 16).replace("T", " ")} UTC`;

/**
 * This function gives the problem of one scheduled workflow, or `null`. `runs` are its scheduled runs and the runs that the caller
 * started for dropped periods (event `workflow_dispatch`), the newest first. Thus a start of the caller serves its period.
 * `scheduledSince` is the time of the commit that last changed a cron line. A new schedule without a run is no problem
 * until `MISSING_PERIODS` periods after it. An older workflow file or an older run does not change this. `workflowUrl` is the page of the runs of the workflow.
 * - `green` is the newest green run of any event. A push deploy after the last scheduled run keeps the site fresh, so it counts as a run.
 * - `state` is the state of the workflow. A state other than "active" (for example disabled_inactivity) stops the schedule: a problem at once.
 * - The order is the state, then the missing periods, then the red runs. A schedule that stopped stays stopped after the repair of its
 *   last red run, so the red run is not the problem to name.
 */
export function scheduleProblem(w: {
  readonly repo: string;
  readonly name: string;
  readonly crons: readonly string[];
  readonly runs: readonly ScheduledRun[];
  readonly scheduledSince?: number | undefined;
  readonly workflowUrl: string;
  readonly now: number;
  /** The file name of the workflow, for the key of a workflow that GitHub turned off. */
  readonly file?: string | undefined;
  readonly green?: GreenRun | null | undefined;
  readonly state?: string | undefined;
}): ScheduleProblem | null {
  if (w.state !== undefined && w.state !== "active") {
    return {
      kind: "schedule-off",
      key: `schedule-off:${w.repo}:${w.file ?? w.name}`,
      url: w.workflowUrl,
      text: `${w.repo} ${w.name}: GitHub turned the workflow off (${w.state}), so its schedule makes no run.`,
    };
  }
  return missingProblem(w) ?? redProblem(w);
}

/** The input of `scheduleProblem`. */
type ScheduledWorkflow = Parameters<typeof scheduleProblem>[0];

/** This function gives the problem of a schedule whose newest run is too old, or `null`. */
function missingProblem(w: ScheduledWorkflow): ScheduleProblem | null {
  const period = cronPeriodMs(w.crons);
  if (period === null) return null;
  const lastRun = w.runs[0] ? Date.parse(w.runs[0].created_at) : undefined;
  const fromRun = lastRun !== undefined && (w.scheduledSince === undefined || lastRun >= w.scheduledSince);
  const base = fromRun ? lastRun : w.scheduledSince;
  if (base === undefined || !Number.isFinite(base)) return null;
  const green = w.green ? Date.parse(w.green.created_at) : NaN;
  const fromGreen = Number.isFinite(green) && green > base;
  const newest = fromGreen ? green : base;
  const late = w.now - newest;
  const limit = MISSING_PERIODS * period + SCHEDULE_GRACE_MS;
  if (late <= (fromGreen && PUSH_EVENTS.has(w.green?.event ?? "") ? Math.max(limit, PUSH_FRESH_MS) : limit)) return null;
  const last = fromGreen
    ? `its last green run (${w.green?.event ?? "any event"}) was ${days(late)} ago`
    : w.runs[0]?.event === "workflow_dispatch" ? `its last run, started by hand for a dropped period, was ${days(late)} ago` : `its last scheduled run was ${days(late)} ago`;
  const since = fromRun || fromGreen ? last : `it has had no scheduled run in the ${days(late)} since its schedule was added`;
  return {
    kind: "missing",
    key: `missing:${w.repo}:${w.name}`,
    url: w.workflowUrl,
    text: `${w.repo} ${w.name}: ${since}, with no green run of any event since, and its schedule runs at least every ${days(period)}. GitHub can have stopped the schedule (60 days without activity), or the cron line is wrong.`,
    newest,
  };
}

/** This function gives the problem of a schedule whose newest completed runs are red, or `null`. */
function redProblem(w: ScheduledWorkflow): ScheduleProblem | null {
  const done = w.runs.find((r) => r.status === "completed");
  const streak = redStreak(w.runs);
  if (done && streak.length >= RED_STREAK_MIN) {
    // The key holds the newest run, so a third red run gives a new problem.
    return {
      kind: "red-streak",
      key: `red-streak:${w.repo}:${done.id}`,
      url: done.html_url,
      since: streak.at(-1)?.created_at ?? done.created_at,
      text: `${w.repo} ${w.name}: ${streak.length} scheduled runs in a row are red. The newest of ${stamp(done)} is ${done.conclusion}. Runs, newest first: ${streak.map((r) => `${stamp(r)} ${r.html_url}`).join(", ")}.`,
    };
  }
  if (done && done.conclusion && RED_CONCLUSIONS.includes(done.conclusion)) {
    const when = `${done.created_at.slice(0, 16).replace("T", " ")} UTC`;
    return {
      kind: "red",
      key: `red:${w.repo}:${done.id}`,
      url: done.html_url,
      text: done.event === "workflow_dispatch"
        ? `${w.repo} ${w.name}: the run of ${when} is red (${done.conclusion}). It was started by hand because GitHub made no scheduled run in its period.`
        : `${w.repo} ${w.name}: the scheduled run of ${when} is red (${done.conclusion}).`,
    };
  }
  return null;
}

/**
 * This function gives the UTC times ("HH:MM") of the night runs of a workflow file that uses the shared action `nightly-tick`. Such a workflow has an hourly cron, but each day has one night run: the first tick after the time `after`.
 * The action itself starts a night run at the next tick when GitHub drops a tick. A step that calls the action from a
 * shared workflow is not in the text of the caller, so this function does not find it.
 */
export function nightlyTickTimes(yaml: string): string[] {
  const out: string[] = [];
  const lines = yaml.split(/\r?\n/).map(withoutComment);
  for (let i = 0; i < lines.length; i++) {
    const uses = yamlLine(lines[i] ?? "");
    if (uses?.key !== "uses") continue;
    const action = unquoted(uses.value);
    if (/['"\s]/.test(action) || !(action.endsWith("/nightly-tick") || action.includes("/nightly-tick@"))) continue;
    // The keys of the step start at the column of `uses`. A line that starts left of it ends the step.
    const { column } = uses;
    for (let j = i + 1; j < lines.length; j++) {
      const l = (lines[j] ?? "");
      if (l.trim() === "") continue;
      if (l.search(/\S/) < column) break;
      const after = yamlLine(l);
      const time = after?.key === "after" && !after.item ? unquoted(after.value) : "";
      if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) { out.push(time); break; }
    }
  }
  return [...new Set(out)];
}

/**
 * This function gives the cron lines of a workflow file, or [] when the file has no `schedule`. A workflow that uses the
 * action nightly-tick gives one daily line for each of its night times, not its hourly cron. The action recovers the
 * dropped hourly ticks itself. A start for each dropped tick starts the night jobs again.
 */
export function cronLines(yaml: string): string[] {
  const lines = yaml.split(/\r?\n/).map(yamlLine);
  if (!lines.some((line) => line?.key === "schedule" && !line.item)) return [];
  const nightly = nightlyTickTimes(yaml);
  if (nightly.length > 0) return nightly.map((t) => `${Number(t.slice(3))} ${Number(t.slice(0, 2))} * * *`);
  const out: string[] = [];
  for (const line of lines) {
    if (line?.key !== "cron") continue;
    const quote = /^['"]/.exec(line.value)?.[0] ?? "";
    const rest = line.value.slice(quote.length);
    // The line ends at its quote. Without a quote, it ends at a comment.
    const end = rest.search(/['"#]/);
    const cron = (end === -1 ? rest : rest.slice(0, end)).trim();
    if (cron !== "" && (quote === "" || rest.charAt(end) === quote)) out.push(cron);
  }
  return out;
}

/** This function gives the name of a workflow file: its top `name:` line, or the file name. */
export function workflowName(yaml: string, file: string): string {
  const lines = yaml.split(/\r?\n/).map(yamlLine);
  const value = lines.find((line) => line?.key === "name" && line.column === 0 && line.value !== "")?.value ?? "";
  const quoted = value.length > 2 && /^['"]/.test(value) && value.endsWith(value.charAt(0));
  return (quoted ? value.slice(1, -1).trim() : value) || file.replace(/^.*\//, "");
}
