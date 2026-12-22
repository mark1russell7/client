/**
 * A reader of the log of a GitHub Actions job: the time stamps, the echo of each run step, the groups and the step spans.
 *
 * Each function is pure and takes the text of the log. The caller gets the text with any transport, for example
 * `GET /repos/{owner}/{repo}/actions/jobs/{job}/logs`, or the procedure `gh.run.log`.
 *
 * GitHub prints the script of each run step, its shell and its environment in a group. The group opens at `##[group]Run ` and
 * closes at the next `##[endgroup]`. Those lines are the source of the step, not its output. A search that reads them as output
 * finds the text of each `echo` command, also when the branch of the command did not run. `outputLines` and `firstOutput` skip them.
 */

/** One line of a job log. */
export interface JobLogLine {
  /** This number is the place of the line in the log, from 0. */
  readonly index: number;
  /** This text is the time stamp of GitHub, or `null` for a line without one. */
  readonly at: string | null;
  /** This text is the line with no time stamp and no color code. Its spaces stay. */
  readonly text: string;
}

/** A closed or an open group of a job log. */
export interface JobLogGroup {
  /** This text is the title after `##[group]`. */
  readonly title: string;
  /** This number is the index of the line `##[group]`. */
  readonly from: number;
  /** This number is the index of the line `##[endgroup]`, or `null` for a group with no end. */
  readonly to: number | null;
  /** This field is `true` when the group is the echo of a step: its title starts with `Run `. */
  readonly echo: boolean;
}

/** The lines of one step of a job log. */
export interface JobLogStep {
  /** This text is the title after `##[group]Run `: the first line of the script, or the action. */
  readonly title: string;
  /** This number is the index of the first line of the step. */
  readonly from: number;
  /** This number is the index after the last line of the step. */
  readonly to: number;
  /** This text is the first time stamp of the step, or `null`. */
  readonly startedAt: string | null;
  /** This text is the last time stamp of the step, or `null`. */
  readonly endedAt: string | null;
  /** This number is the time from the first stamp to the last stamp, in seconds, or `null` with no stamp. */
  readonly seconds: number | null;
}

// The byte order mark is on the first line of a log only. GitHub writes 7 digits of a second.
const STAMP = /^\uFEFF?(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)\s?/;
// The color and style codes of a terminal (SGR). They start with the escape character.
// oxlint-disable-next-line no-control-regex
const COLOR = /\u001b\[[0-9;]*m/g;
const GROUP = /^##\[group\](.*)$/;
const RUN_TITLE = "Run ";
const END_GROUP = "##[endgroup]";
/** The first line of the clean-up of an action, which GitHub writes after the last step. */
const CLEAN_UP = "Post job cleanup.";

/** This function gives the time stamp of one line of a log, or `null` for a line without one. */
export function stampOf(line: string): string | null {
  return STAMP.exec(line)?.[1] ?? null;
}

/** This function gives the text of one line of a log, with no time stamp and no color code. */
export function logLineText(line: string): string {
  return line.replace(STAMP, "").replace(COLOR, "");
}

/** This function splits a job log into its lines. The line break at the end of the log makes no line. */
export function jobLogLines(log: string): JobLogLine[] {
  const raw = log.split(/\r?\n/);
  if (raw.at(-1) === "") raw.pop();
  return raw.map((line, index) => ({ index, at: stampOf(line), text: logLineText(line) }));
}

/**
 * This function gives the groups of a log, in the order of the log. GitHub does not nest groups: the next `##[endgroup]` closes a
 * group, and a `##[group]` between the two is a line of the group. A group with no end has `to` null.
 */
export function jobLogGroups(lines: readonly JobLogLine[]): JobLogGroup[] {
  const out: JobLogGroup[] = [];
  let open: { title: string; from: number } | undefined;
  const push = (group: { title: string; from: number }, to: number | null) => out.push({ ...group, to, echo: group.title.startsWith(RUN_TITLE) });
  for (const [from, line] of lines.entries()) {
    const title = GROUP.exec(line.text)?.[1];
    if (title !== undefined) open ??= { title, from };
    else if (open && line.text.startsWith(END_GROUP)) {
      push(open, from);
      open = undefined;
    }
  }
  if (open) push(open, null);
  return out;
}

/** This function gives the places in `lines` of the closed echoes of the scripts, with the two lines of each group. */
function echoPlaces(lines: readonly JobLogLine[]): Set<number> {
  const places = new Set<number>();
  for (const group of jobLogGroups(lines)) {
    if (group.echo && group.to !== null) for (let i = group.from; i <= group.to; i++) places.add(i);
  }
  return places;
}

/**
 * This function gives the lines that a job wrote: each line of the log but the echo of each run step. The title of the group is
 * the first line of the script, so it is a part of the echo. Only a closed group is an echo: a cut log keeps its lines, because
 * they can hold the cause of a failure.
 */
export function outputLines(lines: readonly JobLogLine[]): JobLogLine[] {
  const echo = echoPlaces(lines);
  return lines.filter((_, i) => !echo.has(i));
}

/** This function gives the first output line of a log that matches a pattern, with the match, or `null`. A `g` or `y` pattern starts at 0. */
export function firstOutput(lines: readonly JobLogLine[], pattern: RegExp): { readonly line: JobLogLine; readonly match: RegExpExecArray } | null {
  for (const line of outputLines(lines)) {
    pattern.lastIndex = 0;
    const match = pattern.exec(line.text);
    if (match) return { line, match };
  }
  return null;
}

/** This function gives the seconds between two time stamps, or `null` when one is absent. */
function secondsBetween(from: string | null, to: string | null): number | null {
  if (from === null || to === null) return null;
  return (Date.parse(to) - Date.parse(from)) / 1000;
}

/**
 * This function splits a log into the spans of its steps. The spans cover each line one time. The lines before the first step
 * have the title `Set up job`, and each clean-up of an action has the title `Post job cleanup.`. A composite action prints
 * one echo for each of its run steps, so it gives more than one span. The names of the steps are in the jobs API, not in the log.
 */
export function jobLogSteps(lines: readonly JobLogLine[]): JobLogStep[] {
  const starts = new Map<number, string>();
  for (const group of jobLogGroups(lines)) if (group.echo) starts.set(group.from, group.title.slice(RUN_TITLE.length));
  const echo = echoPlaces(lines);
  for (const [i, line] of lines.entries()) if (line.text === CLEAN_UP && !echo.has(i)) starts.set(i, CLEAN_UP);
  if (lines.length > 0 && !starts.has(0)) starts.set(0, "Set up job");
  const order = [...starts].sort((a, b) => a[0] - b[0]);
  return order.map(([from, title], i) => {
    const to = order[i + 1]?.[0] ?? lines.length;
    const stamps = lines.slice(from, to).flatMap((line) => (line.at === null ? [] : [line.at]));
    const startedAt = stamps[0] ?? null;
    const endedAt = stamps.at(-1) ?? null;
    return { title, from, to, startedAt, endedAt, seconds: secondsBetween(startedAt, endedAt) };
  });
}
