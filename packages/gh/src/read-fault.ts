/**
 * `@procedures/gh/read-fault`: the kind of the fault of a read of GitHub. A read through `gh` or `git` can pass its time limit,
 * find no link, end with a 5xx status or a rate limit, or give a cut answer. A program that knows the kind can wait, read again or stop.
 *
 * - `commandFault` reads the result of a command, and it gives null for a pass.
 * - The field `away` of a fault tells that GitHub or the link to it is away. Such a fault is not a fault of the program that reads.
 * - `answerFault` reads the error of a parse of an answer that ended cut or has the wrong shape.
 *
 * The functions are pure: they start no process and write no record. This entry point registers no procedures.
 */

/** The kinds of a read fault, in the order that the classifier tests them. */
export const READ_FAULT_KINDS = ["timeout", "rate-limit", "server-error", "client-error", "no-link", "cut-answer", "failed"] as const;

/** The kind of a read fault. */
export type ReadFaultKind = (typeof READ_FAULT_KINDS)[number];

/** One fault of a read: its kind and its cause as text. */
export interface ReadFault {
  readonly kind: ReadFaultKind;
  readonly text: string;
  /**
   * It is true for a state of GitHub or of the link to it: a time limit, a rate limit, a 5xx status, no link or a cut answer.
   * It is false for a refused request (4xx), for unknown words and for a program that did not start.
   * `answerFault` gives no field, because an answer with the wrong shape can be a fault of the reader.
   */
  readonly away?: boolean;
}

/** The result of a command. The code is null when the command did not start or passed its time limit. */
export interface ReadResult {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

const TEXT_LIMIT = 200;
const RATE_LIMIT = /rate limit|abuse detection|secondary rate|HTTP 429|returned error: 429|too many requests/i;
/** The words of `gh` (`HTTP 502`) and of `git` (`The requested URL returned error: 502`) for a 5xx status. */
const SERVER_ERROR = /HTTP 5\d\d|returned error: 5\d\d|\b50[0-4] (?:bad gateway|service unavailable|gateway time-?out|internal server error)/i;
const CLIENT_ERROR = /HTTP 4\d\d|returned error: 4\d\d/i;
/** The words of `gh`, `git` and `fetch` for a host that they do not reach. */
const NO_LINK = /error connecting to|fetch failed|could not resolve (?:host|proxy)|no such host|network is unreachable|failed to connect to|dial tcp/i;
/** The words of `gh` for a body that ends in the middle of its JSON. */
const CUT_ANSWER = /unexpected end of JSON input|unexpected EOF/i;
/** The kinds of a command with an exit code, by their words. The first match gives the kind. */
const KIND_WORDS: readonly (readonly [ReadFaultKind, RegExp])[] = [
  ["rate-limit", RATE_LIMIT],
  ["server-error", SERVER_ERROR],
  ["client-error", CLIENT_ERROR],
  ["no-link", NO_LINK],
  ["cut-answer", CUT_ANSWER],
];
/** The kinds of a fault that is a state of GitHub or of the link to it. */
const AWAY_KINDS: ReadonlySet<ReadFaultKind> = new Set<ReadFaultKind>(["timeout", "rate-limit", "server-error", "no-link", "cut-answer"]);
/** The words of a program that did not start, also for a missing working folder. Such a fault is on this computer. */
const NO_START = /\bE(?:NOENT|ACCES|PERM|AGAIN|MFILE)\b|spawn|^The working folder does not exist/;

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
  if (r.code === null) return { kind: "timeout", text: said || "the command ended with no exit code", away: !NO_START.test(said) };
  const kind = KIND_WORDS.find(([, words]) => words.test(`${r.stderr}\n${r.stdout}`))?.[0] ?? "failed";
  return { kind, text: said || `exit ${r.code}`, away: AWAY_KINDS.has(kind) };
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

  /**
   * This method gives the error of a failed command with the text `message`. The output of a command can hold titles of pull requests.
   * Thus only `stderr` tells the kind.
   */
  static of(message: string, result: Pick<ReadResult, "code" | "stderr">): ReadFaultError {
    return new ReadFaultError(commandFault({ code: result.code, stdout: "", stderr: result.stderr }) ?? { kind: "failed", text: message, away: false }, message);
  }
}
