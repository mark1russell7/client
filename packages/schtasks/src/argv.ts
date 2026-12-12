/**
 * The argument lists of the schtasks commands, as pure functions with no process.
 *
 * Each list starts with the switch of a schtasks command, for example `/Create`. The procedures
 * give each list to `shell.run` as argv, with no shell. A task name or a file path is one item of
 * the list, so a space in it cannot add a switch. The name rules refuse each value that schtasks
 * can read as a switch: a value that starts with `/` or `-`.
 */

/** The schtasks commands of this package. Each one is the operation of the span and the metric of its command. */
export const SCHTASKS_OPERATIONS = ["create", "run", "end", "delete", "change", "query"] as const;

/** A schtasks command of this package */
export type SchtasksOperation = (typeof SCHTASKS_OPERATIONS)[number];

/** The switch of each command */
const SWITCHES: Readonly<Record<SchtasksOperation, string>> = {
  create: "/Create",
  run: "/Run",
  end: "/End",
  delete: "/Delete",
  change: "/Change",
  query: "/Query",
};

/**
 * One part of a task name: one or more characters, with no character that Task Scheduler refuses
 * in a name (`\ / : * ? " < > |` and the control characters).
 */
const PART = String.raw`[^\\/:*?"<>|\u0000-\u001f]+`;

/**
 * The rule of a task name: the name, with its folders before it, for example `Backup` or
 * `\Tools\Backup`. A name cannot start with `-`, and the character rule refuses `/`.
 */
export const TASK_NAME: RegExp = new RegExp(String.raw`^(?!-)\\?(?:${PART}\\)*${PART}$`);

/** The rule of a task folder for a query: the folders between two `\`, for example `\` or `\Tools\`. */
export const TASK_FOLDER: RegExp = new RegExp(String.raw`^\\(?:${PART}\\)*$`);

/**
 * The rule of the path of a task file: an absolute Windows path on a drive or on a share. Examples
 * are `C:\tasks\backup.xml` and `\\server\tasks\backup.xml`. schtasks reads a relative path from
 * its working folder. It reads a path that starts with `/` as a switch.
 */
export const TASK_FILE: RegExp = /^(?:[A-Za-z]:[\\/]|\\\\)[^\u0000-\u001f"<>|*?]+$/;

/** This function gives the operation of a schtasks argument list, or undefined for a list that this package does not make. */
export function schtasksOperation(args: readonly string[]): SchtasksOperation | undefined {
  const first = args[0]?.toLowerCase();
  return SCHTASKS_OPERATIONS.find((operation) => SWITCHES[operation].toLowerCase() === first);
}

/** The arguments of `schtasks /Create` from a task file */
export interface CreateTaskArgs {
  /** The task name, with its folders */
  readonly name: string;
  /** The absolute path of the task file (XML) */
  readonly xmlFile: string;
  /** True: replace a task of the same name (`/F`). False: fail when the task exists. */
  readonly replace: boolean;
}

/** This function gives the argv of `schtasks /Create /TN <name> /XML <file> [/F]`. */
export function createArgs(task: CreateTaskArgs): string[] {
  return ["/Create", "/TN", task.name, "/XML", task.xmlFile, ...(task.replace ? ["/F"] : [])];
}

/** This function gives the argv of `schtasks /Run /TN <name>`: it starts the task immediately. */
export function runArgs(name: string): string[] {
  return ["/Run", "/TN", name];
}

/** This function gives the argv of `schtasks /End /TN <name>`: it stops the program of a task that runs. */
export function endArgs(name: string): string[] {
  return ["/End", "/TN", name];
}

/**
 * This function gives the argv of `schtasks /Delete /TN <name> /F`. The list always has `/F`:
 * without it, schtasks asks for a confirmation on the console, and a process with no console
 * cannot give one.
 */
export function deleteArgs(name: string): string[] {
  return ["/Delete", "/TN", name, "/F"];
}

/** This function gives the argv of `schtasks /Change /TN <name> /ENABLE` or `/DISABLE`. */
export function changeArgs(name: string, enabled: boolean): string[] {
  return ["/Change", "/TN", name, enabled ? "/ENABLE" : "/DISABLE"];
}

/** The arguments of `schtasks /Query` */
export interface QueryTasksArgs {
  /** A task name, or a folder that ends with `\`. Without it, the query gives all the tasks. */
  readonly name?: string | undefined;
  /** True: the verbose columns (`/V`), for example the last result and the program of the task. */
  readonly verbose: boolean;
}

/** This function gives the argv of `schtasks /Query [/TN <name>] /FO CSV [/V]`. The output is CSV with a header row. */
export function queryArgs(query: QueryTasksArgs): string[] {
  return ["/Query", ...(query.name !== undefined ? ["/TN", query.name] : []), "/FO", "CSV", ...(query.verbose ? ["/V"] : [])];
}

/** The byte order mark of UTF-16 */
const BOM = "\uFEFF";

/**
 * This function gives the bytes of a task file: the XML text in UTF-16 LE with a byte order mark.
 * Task Scheduler exports a task in this form, and `schtasks /Create /XML` reads it. A text that
 * starts with a byte order mark keeps one mark.
 */
export function encodeTaskXml(xml: string): Uint8Array {
  const text = xml.startsWith(BOM) ? xml : `${BOM}${xml}`;
  const bytes = new Uint8Array(text.length * 2);
  for (let index = 0; index < text.length; index++) {
    const unit = text.charCodeAt(index);
    bytes[index * 2] = unit & 0xff;
    bytes[index * 2 + 1] = unit >> 8;
  }
  return bytes;
}
