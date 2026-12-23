/**
 * `@procedures/gh/read-fault`: the kind of the fault of a read of GitHub. A read through `gh` can pass its time limit, end with a
 * 5xx status or a rate limit, or give a cut answer. A program that knows the kind can wait, read again or stop.
 *
 * - `commandFault` reads the result of a command, and it gives null for a pass.
 * - `answerFault` reads the error of a parse of an answer that ended cut or has the wrong shape.
 *
 * The functions are pure: they start no process and write no record. This entry point registers no procedures.
 */

/** The kinds of a read fault, in the order that the classifier tests them. */
export const READ_FAULT_KINDS = ["timeout", "rate-limit", "server-error", "client-error", "cut-answer", "failed"] as const;

/** The kind of a read fault. */
export type ReadFaultKind = (typeof READ_FAULT_KINDS)[number];

/** One fault of a read: its kind and its cause as text. */
export interface ReadFault {
  readonly kind: ReadFaultKind;
  readonly text: string;
}

/** The result of a command. The code is null when the command did not start or passed its time limit. */
export interface ReadResult {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

const TEXT_LIMIT = 200;
const RATE_LIMIT = /rate limit|abuse detection|secondary rate|HTTP 429|too many requests/i;
const SERVER_ERROR = /HTTP 5\d\d|\b50[0-4] (?:bad gateway|service unavailable|gateway time-?out|internal server error)/i;
const CLIENT_ERROR = /HTTP 4\d\d/i;

/** This function gives the last line of the output of a failed command, cut to a short text. */
function lastLine(r: ReadResult): string {
  const line = `${r.stderr}\n${r.stdout}`.trim().split("\n").at(-1) ?? "";
  return line.length > TEXT_LIMIT ? `${line.slice(0, TEXT_LIMIT - 3)}...` : line;
}

/**
 * This function tells the fault of a command that read from GitHub, or null when the command passed (exit 0).
 * An exit code of null is a time-out or a start failure of the command. A rate limit comes before a 5xx or a 4xx,
 * because GitHub answers a rate limit with the status 403 or 429.
 */
export function commandFault(r: ReadResult): ReadFault | null {
  if (r.code === 0) return null;
  const said = lastLine(r);
  if (r.code === null) return { kind: "timeout", text: said || "the command ended with no exit code" };
  const all = `${r.stderr}\n${r.stdout}`;
  const text = said || `exit ${r.code}`;
  if (RATE_LIMIT.test(all)) return { kind: "rate-limit", text };
  if (SERVER_ERROR.test(all)) return { kind: "server-error", text };
  if (CLIENT_ERROR.test(all)) return { kind: "client-error", text };
  return { kind: "failed", text };
}

/** This function tells the fault of an answer that does not parse or has the wrong shape. A cut answer ends in the middle of its JSON. */
export function answerFault(error: unknown): ReadFault {
  const message = error instanceof Error ? error.message : String(error);
  return { kind: "cut-answer", text: message.length > TEXT_LIMIT ? `${message.slice(0, TEXT_LIMIT - 3)}...` : message };
}

/** This error carries the fault of a read through a throw. Its message is the text of the cause. */
export class ReadFaultError extends Error {
  readonly fault: ReadFault;

  override readonly name = "ReadFaultError";
  constructor(fault: ReadFault, message: string = fault.text) {
    super(message);
    this.fault = fault;
  }
}
