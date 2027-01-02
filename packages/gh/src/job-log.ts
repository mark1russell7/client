/**
 * A reader of the log of a GitHub Actions job: the time stamps, the echo of each run step, the groups and the step spans.
 *
 * Each function is pure and takes the text of the log. The caller gets the text with any transport, for example
 * `GET /repos/{owner}/{repo}/actions/jobs/{job}/logs`, or the procedure `gh.run.log`.
 *
 * GitHub prints the script of each run step, its shell and its environment in a group. The group opens at `##[group]Run ` and
 * closes at the next `##[endgroup]`. Those lines are the source of the step, not its output. A script can also print a group with such a
 * title. Its lines do not have the form of the runner, so they are output. A search that reads them as output
 * finds the text of each `echo` command, also when the branch of the command did not run. `outputLines`, `firstOutput` and
 * `jobLogErrors` skip them.
 *
 * A log can have many megabytes. `readJobLog` takes it as a stream of chunks and keeps no line of it. Its result does not depend on
 * the places of the cuts.
 */

/** One line of a job log. */
export interface JobLogLine {
  /** This number is the place of the line in the log, from 0. */
  readonly index: number;
  /** This text is the time stamp of GitHub, or `null` for a line without one. */
  readonly at: string | null;
  /** This text is the line with no time stamp and no control sequence of a terminal. Its spaces stay. */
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
  /** This field is `true` when the group is the echo of a step: its title starts with `Run `, and its lines have the form of the runner. */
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

/** One error line of a job log. Its text has no `##[error]` and no space at its two ends. */
export interface JobLogError extends JobLogLine {
  /** This number is the place in the steps of the log of the step that wrote the line. */
  readonly step: number;
  /** This field is `true` when the line has the mark `##[error]` of GitHub. */
  readonly marked: boolean;
}

/** The rule that finds the error lines of a log. */
export interface JobLogErrorRule {
  /** This pattern finds an error line. */
  readonly error: RegExp;
  /** This pattern finds a line that `error` finds, but that tells no cause. */
  readonly noise: RegExp;
  /** This number is the most error lines, from the start of the log. */
  readonly most: number;
}

/** What a log tells: the count of its lines, its groups, its steps and its error lines. */
export interface JobLogRead {
  readonly lines: number;
  readonly groups: JobLogGroup[];
  readonly steps: JobLogStep[];
  readonly errors: JobLogError[];
}

/** A reader that gets a log in chunks and gives its lines. */
export interface JobLogLineReader {
  /** This function takes the next chunk, a text or its bytes in UTF-8, and gives the lines that end in it. */
  push(chunk: string | Uint8Array): JobLogLine[];
  /** This function ends the log. It gives the last line when that line has no line break, and no line otherwise. */
  end(): JobLogLine[];
}

/**
 * The usual rule: the marks of GitHub Actions and the error lines of compilers, tests and package managers. The last line of each
 * failed step tells only the exit code, so it is noise.
 */
export const JOB_LOG_ERROR_RULE: JobLogErrorRule = {
  error: /##\[error\]|[Ee]rror\b|\bERROR\b|\bERR!|\bERR_[A-Z_]+|\bFAIL\b|\bnot ok \d|^[\u00d7\u2716\u2717] /,
  noise: /Process completed with exit code \d+\.?$/,
  most: 100,
};

// The byte order mark is at the start of a log only. GitHub writes 7 digits of a second.
const BYTE_ORDER_MARK = /^\uFEFF/;
const STAMP = /^\uFEFF?(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)\s?/;
// The control sequences of a terminal (ECMA-48). Each one starts with the escape character. They are a CSI (a color, a move of the cursor),
// an OSC with its end (a link, a title), a character set, and a sequence of one sign.
// oxlint-disable-next-line no-control-regex
const CONTROL = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b\n]*(?:\u0007|\u001b\\)|[ #%()*+][0-9A-Za-z@]|[78=>@-Z\\^_a-z])/g;
const GROUP = /^##\[group\](.*)$/;
const RUN_TITLE = "Run ";
/** The line of the shell, which the runner writes after each script. */
const SHELL_LINE = /^shell: /;
/** The first line of the echo of an action: its inputs, or its environment when it has no input. */
const ACTION_LINE = /^(?:with|env):$/;
const END_GROUP = "##[endgroup]";
const ERROR_MARK = "##[error]";
/** The title of the lines before the first step. */
const SET_UP = "Set up job";
/** The first line of the clean-up of an action, which GitHub writes after the last step. */
const CLEAN_UP = "Post job cleanup.";

/** This function gives the time stamp of one line of a log, or `null` for a line without one. */
export function stampOf(line: string): string | null {
  return STAMP.exec(line)?.[1] ?? null;
}

/** This function gives the text of one line of a log, with no byte order mark, no time stamp, no color code and no other control sequence. */
export function logLineText(line: string): string {
  return line.replace(STAMP, "").replace(BYTE_ORDER_MARK, "").replace(CONTROL, "");
}

/**
 * This function makes a reader of the lines of a log that comes in chunks. A cut can be at any place, also in a line break, in a
 * time stamp or in the bytes of one character. The reader keeps only the line that has no end.
 */
export function jobLogLineReader(): JobLogLineReader {
  // The byte order mark stays in the text, as in a log that is one string. `logLineText` takes it away.
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
  // The parts of the line with no end. They become one text at its line break, so a long line in many chunks costs no more.
  let rest: string[] = [];
  let index = 0;
  const lineOf = (line: string): JobLogLine => ({ index: index++, at: stampOf(line), text: logLineText(line) });
  const take = (text: string): JobLogLine[] => {
    if (text !== "") rest.push(text);
    if (!text.includes("\n")) return [];
    const raw = rest.join("").split(/\r?\n/);
    rest = [raw.pop() ?? ""];
    return raw.map(lineOf);
  };
  return {
    push: (chunk) => take(typeof chunk === "string" ? decoder.decode() + chunk : decoder.decode(chunk, { stream: true })),
    end() {
      const lines = take(decoder.decode());
      const last = rest.join("");
      rest = [];
      return last === "" ? lines : [...lines, lineOf(last)];
    },
  };
}

/** This function splits a job log into its lines. The line break at the end of the log makes no line. */
export function jobLogLines(log: string): JobLogLine[] {
  const reader = jobLogLineReader();
  return [...reader.push(log), ...reader.end()];
}

/** The span of a step while the log comes. */
type OpenSpan = Omit<JobLogStep, "seconds">;

/** An error line with no step: its step is known only at the end of the log. */
type OpenError = Omit<JobLogError, "step"> & { readonly place: number };

/** A group with no end yet. */
interface OpenGroup {
  readonly title: string;
  readonly from: number;
  /** The text after `Run ` in the title, or `undefined` for another title. */
  readonly script: string | undefined;
  /** The count of the spans at the start of the group. A closed echo takes back each span and each error line after it. */
  readonly spans: number;
  readonly errors: number;
  /** This field is `true` when the lines have the form of the echo of the runner. A group with no line has it too. */
  form: boolean;
}

/**
 * This function tells if a line shows that its group is an echo. The runner writes the script, whose first line is the title, and then the
 * shell. For an action it writes the inputs and the environment.
 */
function showsEcho(text: string, script: string, first: boolean): boolean {
  return SHELL_LINE.test(text) || (first && (ACTION_LINE.test(text) || text.trim() === script.trim()));
}

/** This function tells if a pattern finds a place in a text. A `g` or `y` pattern starts at 0. */
function finds(pattern: RegExp, text: string): boolean {
  pattern.lastIndex = 0;
  return pattern.test(text);
}

/** This function adds a time stamp to a span. */
function extend(span: OpenSpan, to: number, startedAt: string | null, endedAt: string | null): OpenSpan {
  return { ...span, to, startedAt: span.startedAt ?? startedAt, endedAt: endedAt ?? span.endedAt };
}

/**
 * This function makes the one pass that finds the groups, the steps and the error lines of a log. It gets the lines one at a time
 * and keeps none of them.
 *
 * An echo with no end is output, and only the end of the log tells it. Thus the pass keeps what it finds in an open echo, and the
 * end of the group takes it back.
 */
function jobLogPass(rule: Partial<JobLogErrorRule>) {
  const { error = JOB_LOG_ERROR_RULE.error, noise = JOB_LOG_ERROR_RULE.noise, most = JOB_LOG_ERROR_RULE.most } = rule;
  const groups: JobLogGroup[] = [];
  const spans: OpenSpan[] = [];
  const errors: OpenError[] = [];
  const seen = new Set<string>();
  let open: OpenGroup | undefined;
  let count = 0;

  const start = (title: string, from: number): void => void spans.push({ title, from, to: from, startedAt: null, endedAt: null });
  /** This function joins the spans from a place to the span before them. */
  const join = (kept: number): void => {
    for (const later of spans.splice(kept)) spans.push(extend(spans.pop() as OpenSpan, later.to, later.startedAt, later.endedAt));
  };
  /** This function ends the open group, at the line of its end or with no end. */
  const close = ({ title, from, script, form, spans: kept, errors: found }: OpenGroup, to: number | null): void => {
    const echo = script !== undefined && form;
    groups.push({ title, from, to, echo });
    open = undefined;
    if (echo && to !== null) {
      join(kept);
      for (const { text } of errors.splice(found)) seen.delete(text);
    }
    if (echo || script === undefined) return;
    // The group of a script starts no step, so its first span goes to the step before it.
    const own = spans[kept - 1] as OpenSpan;
    if (kept === 1) spans[0] = { ...own, title: SET_UP };
    else spans.splice(kept - 2, 2, extend(spans[kept - 2] as OpenSpan, own.to, own.startedAt, own.endedAt));
  };
  const findError = (line: JobLogLine, place: number): void => {
    if (errors.length >= most) return;
    const all = line.text.trim();
    if (!finds(error, all) || finds(noise, all)) return;
    const marked = all.startsWith(ERROR_MARK);
    const text = marked ? all.slice(ERROR_MARK.length).trimStart() : all;
    if (text === "" || seen.has(text)) return;
    seen.add(text);
    errors.push({ ...line, text, marked, place });
  };

  return {
    /** This function takes the next line. */
    add(line: JobLogLine): void {
      const place = count++;
      const title = GROUP.exec(line.text)?.[1];
      const script = title?.startsWith(RUN_TITLE) === true ? title.slice(RUN_TITLE.length) : undefined;
      // The runner does not nest groups, so a new group ends the open one.
      if (open && title !== undefined) close(open, null);
      if (script !== undefined) start(script, place);
      else if (line.text === CLEAN_UP) start(CLEAN_UP, place);
      else if (place === 0) start(SET_UP, place);
      if (title !== undefined) open = { title, from: place, script, spans: spans.length, errors: errors.length, form: true };
      spans.push(extend(spans.pop() as OpenSpan, place + 1, line.at, line.at));
      findError(line, place);
      if (!open || title !== undefined) return;
      if (line.text.startsWith(END_GROUP)) close(open, place);
      else if (open.script !== undefined) open.form = showsEcho(line.text, open.script, place === open.from + 1) || (open.form && place > open.from + 1);
    },
    /** This function ends the log and gives what it tells. */
    end(): JobLogRead {
      if (open) close(open, null);
      let step = 0;
      const found = errors.map(({ place, ...line }) => {
        while ((spans[step]?.to ?? Infinity) <= place) step++;
        return { ...line, step };
      });
      return { lines: count, groups, steps: spans.map((span) => ({ ...span, seconds: secondsBetween(span.startedAt, span.endedAt) })), errors: found };
    },
  };
}

/** This function reads the groups, the steps and the error lines of the lines that the caller holds, in one pass. */
export function readLogLines(lines: readonly JobLogLine[], rule: Partial<JobLogErrorRule> = {}): JobLogRead {
  const pass = jobLogPass(rule);
  for (const line of lines) pass.add(line);
  return pass.end();
}

/**
 * This function reads a log that comes in chunks: its groups, its steps and its error lines. The chunks are texts or bytes in UTF-8,
 * for example the body of an answer. The function keeps no line, so a log of any size needs little memory.
 *
 * It throws the error of the chunks when they break before the end. A part of a log is thus never the result of the whole log.
 */
export async function readJobLog(chunks: Iterable<string | Uint8Array> | AsyncIterable<string | Uint8Array>, rule: Partial<JobLogErrorRule> = {}): Promise<JobLogRead> {
  const reader = jobLogLineReader();
  const pass = jobLogPass(rule);
  for await (const chunk of chunks) for (const line of reader.push(chunk)) pass.add(line);
  for (const line of reader.end()) pass.add(line);
  return pass.end();
}

/**
 * This function gives the groups of a log, in the order of the log. GitHub does not nest groups: the next `##[endgroup]` closes a
 * group, and a new `##[group]` ends a group that is open. Such a group, and a group that is open at the end of the log, has `to` null.
 */
export function jobLogGroups(lines: readonly JobLogLine[]): JobLogGroup[] {
  return readLogLines(lines, { most: 0 }).groups;
}

/**
 * This function gives the error lines of a log, in the order of the log. Each text occurs one time. The echo of a run step is the
 * source of its script, so it holds no error line. An echo with no end keeps its lines, because they can hold the cause.
 */
export function jobLogErrors(lines: readonly JobLogLine[], rule: Partial<JobLogErrorRule> = {}): JobLogError[] {
  return readLogLines(lines, rule).errors;
}

/** This function gives the places of the closed echoes of the scripts, with the two lines of each group. */
function echoPlaces(groups: readonly JobLogGroup[]): Set<number> {
  const places = new Set<number>();
  for (const group of groups) {
    if (group.echo && group.to !== null) for (let i = group.from; i <= group.to; i++) places.add(i);
  }
  return places;
}

/**
 * This function gives the lines that a job wrote: each line of the log but the echo of each run step. The title of the group is
 * the first line of the script, so it is a part of the echo. Only a closed group is an echo: a cut log keeps its lines, because
 * they can hold the cause of a failure. With the groups of `readLogLines`, the function makes no second pass for them.
 */
export function outputLines(lines: readonly JobLogLine[], groups: readonly JobLogGroup[] = jobLogGroups(lines)): JobLogLine[] {
  const echo = echoPlaces(groups);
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
  return readLogLines(lines, { most: 0 }).steps;
}
