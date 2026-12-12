/**
 * The pure parsers of the output of PowerShell, with no process. They read the result document of
 * the wrapper (`script.ts`) and the CLIXML text of the standard error. They also read the process
 * rows of `powershell.processes` and the fields of `powershell.version`.
 */

import { fieldOf, isRecord, numberOf, textOf } from "@mark1russell7/optional/read";

/** The stream of a message of a run */
export type PowershellStream = "warning" | "verbose" | "debug" | "information" | "error" | "console" | "stderr";

/** The streams of the result document, in the order of `script.ts` */
const DOCUMENT_STREAMS: ReadonlySet<string> = new Set(["warning", "verbose", "debug", "information", "error"]);

/**
 * A message of a run. The wrapper gives the warning, verbose, debug, information and error streams.
 * The parser adds the text that the script wrote to the console (`console`) and the standard error (`stderr`).
 */
export interface PowershellMessage {
  stream: PowershellStream;
  text: string;
}

/** The result of a run that did not fail */
export interface PowershellResult {
  /** The objects of the pipeline of the script, as JSON values */
  values: unknown[];
  /** The messages of the run, in the order of the streams */
  messages: PowershellMessage[];
}

/**
 * The phase of a script error:
 * - `parse`: the script has a syntax error.
 * - `run`: the script threw an error.
 * - `exit`: PowerShell ended before the result document, for example after `exit` in the script.
 */
export type ScriptErrorPhase = "parse" | "run" | "exit";

/** The error record of a failed script */
export interface ScriptErrorRecord {
  phase: ScriptErrorPhase;
  /** The message of the exception */
  message: string;
  /** The .NET class of the exception, for example `System.Management.Automation.RuntimeException` */
  type?: string | undefined;
  /** The fully qualified error id, for example `PathNotFound,Microsoft.PowerShell.Commands.GetItemCommand` */
  errorId?: string | undefined;
  /** The error category, for example `ObjectNotFound` */
  category?: string | undefined;
  /** The line of the error in the script, from 1 */
  line?: number | undefined;
  /** The column of the error in the line, from 1 */
  column?: number | undefined;
}

/** The output of PowerShell is not the result document of the wrapper. */
export class PowershellOutputError extends Error {
  /** The code of the error, for a check without `instanceof` */
  readonly code = "POWERSHELL_OUTPUT" as const;
  override readonly name: string = "PowershellOutputError";
}

/** A script failed: it has a syntax error, it threw an error, or it ended PowerShell before the result. */
export class PowershellScriptError extends Error {
  /** The code of the error, for a check without `instanceof` */
  readonly code = "POWERSHELL_SCRIPT" as const;
  override readonly name: string = "PowershellScriptError";
  /** The error record of the script */
  readonly record: ScriptErrorRecord;
  /** The messages of the run before the error */
  readonly messages: readonly PowershellMessage[];
  /** The exit code of PowerShell */
  readonly exitCode: number;

  constructor(record: ScriptErrorRecord, messages: readonly PowershellMessage[], exitCode: number) {
    const place = record.line !== undefined ? `, line ${record.line}, column ${record.column ?? 0}` : "";
    super(`The PowerShell script failed (${record.phase}${place}): ${record.message}`);
    this.record = record;
    this.messages = messages;
    this.exitCode = exitCode;
  }
}

/** The XML entities of CLIXML text */
const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** This function gives the character of an XML character reference, or the reference when it is not a valid code point. */
function codePoint(reference: string, value: number): string {
  return Number.isInteger(value) && value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : reference;
}

/**
 * This function decodes the text of one CLIXML string. The XML layer is the outer layer, so the
 * function decodes the XML entities first, then the `_xHHHH_` escapes of PowerShell. Each step is
 * one pass, so a decoded `&` or `_` does not start a second decode.
 */
function clixmlString(text: string): string {
  return text
    .replace(/&(?:(amp|lt|gt|quot|apos)|#x([0-9A-Fa-f]{1,6})|#([0-9]{1,7}));/g, (reference: string, name?: string, hex?: string, decimal?: string) => {
      if (name !== undefined) return ENTITIES[name] ?? reference;
      return codePoint(reference, hex !== undefined ? Number.parseInt(hex, 16) : Number.parseInt(decimal ?? "", 10));
    })
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

const ERROR_OPEN = '<S S="Error">';
const ERROR_CLOSE = "</S>";

/**
 * This function gives the text of a standard error. Windows PowerShell writes an error outside the
 * wrapper as CLIXML: a line `#< CLIXML`, then XML with one `<S S="Error">` element for each part
 * of the text. The function gives the text of those elements. Other text does not change.
 *
 * The scan uses `indexOf`, not a regular expression. Each search starts after the last one, so the
 * time is linear in the length of the text. An element with no end tag stops the scan.
 */
export function clixmlText(stderr: string): string {
  const start = stderr.indexOf("#< CLIXML");
  if (start < 0) return stderr;
  const parts: string[] = [];
  for (let open = stderr.indexOf(ERROR_OPEN, start); open >= 0; ) {
    const from = open + ERROR_OPEN.length;
    const close = stderr.indexOf(ERROR_CLOSE, from);
    if (close < 0) break;
    parts.push(clixmlString(stderr.slice(from, close)));
    open = stderr.indexOf(ERROR_OPEN, close + ERROR_CLOSE.length);
  }
  return stderr.slice(0, start) + parts.join("");
}

/** This function reads the messages of a result document. It gives `undefined` for a list of a wrong shape. */
function documentMessages(value: unknown): PowershellMessage[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const messages: PowershellMessage[] = [];
  for (const item of value) {
    const stream = fieldOf(item, "stream");
    if (typeof stream !== "string" || !DOCUMENT_STREAMS.has(stream)) return undefined;
    const text = fieldOf(item, "text");
    messages.push({ stream: stream as PowershellStream, text: typeof text === "string" ? text : "" });
  }
  return messages;
}

/** An optional position of the error record: an integer above 0, else `undefined` */
function positionOf(value: unknown, key: string): number | undefined {
  const position = numberOf(value, key);
  return position !== undefined && Number.isInteger(position) && position > 0 ? position : undefined;
}

/** A result document of the wrapper */
type ResultDocument = { ok: true; values: unknown[]; messages: PowershellMessage[] } | { ok: false; error: ScriptErrorRecord; messages: PowershellMessage[] };

/** This function reads a result document from a JSON value. It gives `undefined` for a value of a wrong shape. */
function resultDocument(value: unknown): ResultDocument | undefined {
  const ok = fieldOf(value, "ok");
  if (typeof ok !== "boolean") return undefined;
  const messages = documentMessages(fieldOf(value, "messages"));
  if (messages === undefined) return undefined;
  if (ok) {
    const values = fieldOf(value, "values");
    return Array.isArray(values) ? { ok: true, values, messages } : undefined;
  }
  const error = fieldOf(value, "error");
  const message = fieldOf(error, "message");
  if (!isRecord(error) || typeof message !== "string") return undefined;
  const phase: ScriptErrorPhase = fieldOf(error, "phase") === "parse" ? "parse" : "run";
  return {
    ok: false,
    error: {
      phase,
      message,
      type: textOf(error, "type"),
      errorId: textOf(error, "errorId"),
      category: textOf(error, "category"),
      line: positionOf(error, "line"),
      column: positionOf(error, "column"),
    },
    messages,
  };
}

/** The start of each result document. A string value cannot hold it, because JSON escapes each quote of a string. */
const DOCUMENT_START = '{"ok":';

/** The result document in the last line of the output */
interface FoundDocument {
  document: ResultDocument;
  /** The text of the line before the document */
  before: string;
}

/**
 * This function finds the result document in a line. The script can write text to the console
 * before the document on the same line. Thus the function tries each start of a document from the left.
 */
function findDocument(line: string): FoundDocument | undefined {
  for (let at = line.indexOf(DOCUMENT_START); at >= 0; at = line.indexOf(DOCUMENT_START, at + 1)) {
    let value: unknown;
    try {
      value = JSON.parse(line.slice(at));
    } catch {
      continue;
    }
    const document = resultDocument(value);
    if (document !== undefined) return { document, before: line.slice(0, at) };
  }
  return undefined;
}

/** The output of one run of PowerShell */
export interface PowershellRunOutput {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * This function reads the output of one run of the wrapper. It gives the values and the messages
 * of the script. It throws a `PowershellScriptError` for a failed script, and a
 * `PowershellOutputError` for output with a broken result document.
 *
 * The text that the script wrote to the console before the document becomes `console` messages.
 * The standard error becomes one `stderr` message, with the CLIXML decoded.
 */
export function readRun(output: PowershellRunOutput): PowershellResult {
  const lines = output.stdout.replace(/^\uFEFF/, "").split(/\r?\n/);
  while (lines.length > 0 && lines.at(-1)?.trim() === "") lines.pop();
  const last = lines.pop() ?? "";
  const found = findDocument(last);
  const consoleLines = [...lines, found === undefined ? last : found.before].filter((line) => line.trim() !== "");
  const extra: PowershellMessage[] = consoleLines.map((line) => ({ stream: "console", text: line }));
  const stderr = clixmlText(output.stderr).trim();
  if (stderr !== "") extra.push({ stream: "stderr", text: stderr });

  if (found === undefined) {
    if (last.includes(DOCUMENT_START)) throw new PowershellOutputError(`The result document of PowerShell is not valid (exit ${output.exitCode}): ${last.slice(0, 200)}`);
    const reason = stderr === "" ? "" : `: ${stderr.split(/\r?\n/)[0] ?? ""}`;
    const record: ScriptErrorRecord = {
      phase: "exit",
      message: `PowerShell ended with exit code ${output.exitCode} before the result. A script that ends with exit gives no result: use return${reason}`,
    };
    throw new PowershellScriptError(record, extra, output.exitCode);
  }
  const { document } = found;
  if (!document.ok) throw new PowershellScriptError(document.error, [...document.messages, ...extra], output.exitCode);
  return { values: document.values, messages: [...document.messages, ...extra] };
}

/** A row of `powershell.processes`: one process of the CIM class `Win32_Process` */
export interface ProcessRow {
  /** The process id */
  pid: number;
  /** The id of the parent process. The parent can be gone, and Windows can give its id to a new process. */
  ppid: number;
  /** The name of the program file, for example `node.exe` */
  name: string;
  /** The full path of the program file. Windows hides it for a process of another user or of the system. */
  path?: string;
  /** The command line. Windows hides it for a process of another user or of the system. */
  commandLine?: string;
  /** The start time, in milliseconds since 1970-01-01 UTC */
  startTime?: number;
  /** The working set, in bytes */
  workingSet: number;
}

/** A text field of a row, as it is: a command line can end with a space. An empty text or another value gives `undefined`. */
function exactText(row: unknown, field: string): string | undefined {
  const value = fieldOf(row, field);
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** A field of a row that must be a number */
function numberField(row: unknown, field: string, index: number): number {
  const value = numberOf(row, field);
  if (value === undefined) throw new PowershellOutputError(`Process row ${index} has no number ${field}`);
  return value;
}

/** This function reads the process rows of the script of `powershell.processes`. It throws a `PowershellOutputError` for a row of a wrong shape. */
export function parseProcessRows(values: readonly unknown[]): ProcessRow[] {
  return values.map((value, index): ProcessRow => {
    const name = fieldOf(value, "name");
    if (typeof name !== "string") throw new PowershellOutputError(`Process row ${index} is not a process`);
    const row: ProcessRow = { pid: numberField(value, "pid", index), ppid: numberField(value, "ppid", index), name, workingSet: numberField(value, "workingSet", index) };
    const path = exactText(value, "path");
    if (path !== undefined) row.path = path;
    const commandLine = exactText(value, "commandLine");
    if (commandLine !== undefined) row.commandLine = commandLine;
    const startTime = numberOf(value, "startTime");
    if (startTime !== undefined) row.startTime = startTime;
    return row;
  });
}

/** The fields of `$PSVersionTable` that `powershell.version` gives */
export interface PowershellVersion {
  /** The version, for example `5.1.26100.1` or `7.5.4` */
  version: string;
  /** The edition in lower case: `desktop` or `core` */
  edition?: string;
  /** The operating system. Only PowerShell 6 and later give it. */
  os?: string;
  /** The platform, for example `Win32NT` or `Unix`. Only PowerShell 6 and later give it. */
  platform?: string;
}

/** The form of a version of PowerShell: two or more numbers with dots, and an optional label */
const VERSION_FORM = /^\d+\.\d+/;

/** This function reads the fields of the script of `powershell.version`. It throws a `PowershellOutputError` for a value of a wrong shape. */
export function parseVersion(values: readonly unknown[]): PowershellVersion {
  const [value] = values;
  const text = textOf(value, "version");
  if (values.length !== 1 || text === undefined || !VERSION_FORM.test(text)) throw new PowershellOutputError("The version script of PowerShell gave no version");
  const version: PowershellVersion = { version: text };
  const edition = textOf(value, "edition");
  if (edition !== undefined) version.edition = edition.toLowerCase();
  const os = textOf(value, "os");
  if (os !== undefined) version.os = os;
  const platform = textOf(value, "platform");
  if (platform !== undefined) version.platform = platform;
  return version;
}
