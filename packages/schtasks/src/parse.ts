/**
 * The parser of the output of `schtasks /Query /FO CSV`, with and without `/V`. It is a pure
 * function with no process.
 *
 * - The output has a header row, then one row for each task. A query of more than one folder
 *   repeats the header row before the tasks of each folder. The parser skips each copy.
 * - The text of the header and of the values is in the language of the host. So the parser reads
 *   each column by its position, and the column count tells the layout: 3 columns without `/V`,
 *   28 columns with `/V`. Each row also keeps all its fields by the header text.
 * - The typed status and the typed state come from the English words. On a host in another
 *   language, they are `other` and undefined, and the raw texts stay in the row.
 * - The times stay text: schtasks writes them in the date format of the host.
 */

import { parseCsv } from "@procedures/json/csv";

/** The fields of the 3 columns of `schtasks /Query /FO CSV`, in order */
export const QUERY_COLUMNS = ["name", "nextRunTime", "status"] as const;

/** The fields of the 28 columns of `schtasks /Query /FO CSV /V`, in order */
export const QUERY_VERBOSE_COLUMNS = [
  "host",
  "name",
  "nextRunTime",
  "status",
  "logonMode",
  "lastRunTime",
  "lastResult",
  "author",
  "taskToRun",
  "startIn",
  "comment",
  "scheduledTaskState",
  "idleTime",
  "powerManagement",
  "runAsUser",
  "deleteIfNotRescheduled",
  "stopAfter",
  "schedule",
  "scheduleType",
  "startTime",
  "startDate",
  "endDate",
  "days",
  "months",
  "repeatEvery",
  "repeatUntilTime",
  "repeatUntilDuration",
  "repeatStopIfStillRunning",
] as const;

/** The status of a task: from the English status word, or `other` */
export type TaskStatus = "ready" | "running" | "disabled" | "queued" | "other";

/** The English status words of schtasks */
const STATUS_WORDS: Readonly<Record<string, TaskStatus>> = {
  Ready: "ready",
  Running: "running",
  Disabled: "disabled",
  Queued: "queued",
};

/** The text of schtasks for a field with no value */
const NO_VALUE = "N/A";

/** One row of a query: one task, with the typed fields and the raw fields. */
export interface ScheduledTaskRow {
  /** The full name of the task, with its folders, for example `\Tools\Backup` */
  readonly name: string;
  /** The folder of the task, with a `\` at the end, for example `\Tools\` */
  readonly folder: string;
  /** The status: `ready`, `running`, `disabled`, `queued` or `other` */
  readonly status: TaskStatus;
  /** The status text as schtasks wrote it, for example `Ready` or `Could not start` */
  readonly statusText: string;
  /** The next run time as schtasks wrote it, in the date format of the host. Absent for N/A. */
  readonly nextRunTime?: string;
  /** With `/V`: the last run time as schtasks wrote it. Absent for N/A. */
  readonly lastRunTime?: string;
  /** With `/V`: the result code of the last run, for example 0, or 267011 for a task that did not run. */
  readonly lastResult?: number;
  /** With `/V`: true for an enabled task, false for a disabled task, from the English words. */
  readonly enabled?: boolean;
  /** With `/V`: the command line of the program of the task */
  readonly taskToRun?: string;
  /** With `/V`: the user that the task runs as */
  readonly runAsUser?: string;
  /** All the fields of the row, by the header text of the host */
  readonly fields: Readonly<Record<string, string>>;
}

/** An output of schtasks that the parser cannot read */
export class SchtasksOutputError extends Error {
  override readonly name: string = "SchtasksOutputError";
  /** The class of the failure */
  readonly code = "SCHTASKS_OUTPUT" as const;
}

/** This function gives the folder of a task name: the text up to the last `\`, or `\`. */
export function taskFolder(name: string): string {
  const end = name.lastIndexOf("\\");
  return end < 0 ? "\\" : name.slice(0, end + 1);
}

/** This function gives a result code: a decimal or a hexadecimal number. Other text gives undefined. */
function resultCode(text: string): number | undefined {
  if (/^-?\d+$/.test(text)) return Number(text);
  if (/^0x[0-9a-f]+$/i.test(text)) return Number.parseInt(text.slice(2), 16);
  return undefined;
}

/** This function gives a value, or undefined for an empty value and for N/A. */
function valueOf(text: string | undefined): string | undefined {
  return text === undefined || text === "" || text === NO_VALUE ? undefined : text;
}

/**
 * This function gives the fields of a row by the names of the columns. `fromEntries` makes own
 * data properties, so a column `__proto__` stays data.
 */
function fieldsBy(names: readonly string[], fields: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.map((name, index) => [name, fields[index] ?? ""]));
}

/** True when two rows have the same fields */
function sameRow(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((field, index) => field === b[index]);
}

/** A row while the parser fills it */
type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/**
 * This function parses the output of `schtasks /Query /FO CSV`, with or without `/V`. It gives one
 * row for each task. A text with no CSV row, for example the `INFO:` line of a folder with no
 * task, gives no rows. A header with a column count other than 3 or 28 throws `SchtasksOutputError`.
 * A field in quotes can have a line break, for example the comment of a task.
 */
export function parseQueryCsv(text: string): ScheduledTaskRow[] {
  // The CSV starts at the first line that starts with a quote: the lines before it are messages
  const start = text.search(/^"/m);
  if (start < 0) return [];
  const [header, ...rows] = parseCsv(text.slice(start));
  if (header === undefined) return [];
  const layout = header.length === QUERY_VERBOSE_COLUMNS.length ? QUERY_VERBOSE_COLUMNS : header.length === QUERY_COLUMNS.length ? QUERY_COLUMNS : undefined;
  if (layout === undefined) {
    throw new SchtasksOutputError(`schtasks /Query gave ${header.length} columns: the parser reads ${QUERY_COLUMNS.length} columns, or ${QUERY_VERBOSE_COLUMNS.length} columns with /V`);
  }
  const verbose = layout === QUERY_VERBOSE_COLUMNS;
  const tasks: ScheduledTaskRow[] = [];
  for (const fields of rows) {
    if (sameRow(fields, header)) continue;
    const row = fieldsBy(layout, fields);
    const name = row["name"] ?? "";
    const statusText = row["status"] ?? "";
    const task: Mutable<ScheduledTaskRow> = {
      name,
      folder: taskFolder(name),
      status: Object.hasOwn(STATUS_WORDS, statusText) ? STATUS_WORDS[statusText]! : "other",
      statusText,
      fields: fieldsBy(header, fields),
    };
    const nextRunTime = valueOf(row["nextRunTime"]);
    if (nextRunTime !== undefined) task.nextRunTime = nextRunTime;
    if (verbose) {
      const lastRunTime = valueOf(row["lastRunTime"]);
      if (lastRunTime !== undefined) task.lastRunTime = lastRunTime;
      const lastResult = resultCode(row["lastResult"] ?? "");
      if (lastResult !== undefined) task.lastResult = lastResult;
      const state = row["scheduledTaskState"];
      if (state === "Enabled" || state === "Disabled") task.enabled = state === "Enabled";
      const taskToRun = valueOf(row["taskToRun"]);
      if (taskToRun !== undefined) task.taskToRun = taskToRun;
      const runAsUser = valueOf(row["runAsUser"]);
      if (runAsUser !== undefined) task.runAsUser = runAsUser;
    }
    tasks.push(task);
  }
  return tasks;
}
