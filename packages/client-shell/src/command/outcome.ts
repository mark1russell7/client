/**
 * The end of a command, as each command form tells it.
 *
 * A program that a time limit, an abort or an output limit stopped can still exit with 0, for example a server that ends
 * cleanly after SIGTERM. A program that a signal ended has no exit code, and the forms then give 1. Thus an exit code alone
 * does not tell if the program gave an answer. These fields tell it.
 */

/** The end of a command. A program that ended by itself, with all its output, has none of these fields. */
export interface CommandOutcome {
  /**
   * The signal that ended the program. When the helper stopped a program that then exited by itself, it is the first signal
   * of the helper, for example `SIGTERM`. A program that ignored that signal has `SIGKILL`.
   */
  signal?: string | undefined;
  /** True when the time limit stopped the command. */
  timedOut?: boolean | undefined;
  /** The time limit that stopped the command, in milliseconds. */
  timeLimitMs?: number | undefined;
  /** True when an abort stopped the command, or when the abort came before its start. */
  aborted?: boolean | undefined;
  /** Present when an output stream was longer than its limit: which one lost bytes. */
  truncated?: { stdout: boolean; stderr: boolean } | undefined;
  /** True when an output stream passed its limit, and the helper stopped the command for it. */
  stoppedAtLimit?: boolean | undefined;
  /** The error of the stream of the standard input. At this error, the helper stopped the command. */
  inputError?: string | undefined;
  /** The error that kept the program from starting, for example `spawn x ENOENT`, or from ending after SIGKILL. */
  error?: string | undefined;
  /** The code of that error, for example `ENOENT`. */
  errorCode?: string | undefined;
}

/**
 * The result of one command: its output, and how it ended. The exit code is an answer of the program only when the program
 * ended by itself. `stopWords()` gives the reason when it did not.
 */
export interface ProgramResult extends CommandOutcome {
  /** The exit code of the program. It is 1 when a signal ended the program, or when the program did not start. */
  exitCode: number;
  /** The standard output. */
  stdout: string;
  /** The standard error, or the error message when the program did not start. */
  stderr: string;
  /** True when the program ended by itself with the exit code 0. It is false for a program that a stop ended, also with the exit code 0. */
  success: boolean;
  /** The time from the start to the end, in milliseconds. */
  duration: number;
}

/** The code of the error of a program that did not end after SIGKILL. */
export const NO_END_CODE = "ERR_NO_END";

/** The code of the error of a start in a working folder that does not exist. The operating system gives ENOENT, as for a missing program. */
export const NO_FOLDER_CODE = "ERR_NO_WORKING_FOLDER";

/**
 * This function tells if a command did not start, for example because its program is not on the host. `errorCode` has the
 * reason. A program that did not end after SIGKILL also has an error, but it started.
 */
export function didNotStart(end: CommandOutcome): boolean {
  return end.error !== undefined && end.errorCode !== NO_END_CODE;
}

/** This function gives the fields of a program that did not end after SIGKILL. */
export function noEnd(pid: number | undefined): { error: string; errorCode: string } {
  return { error: `the process ${pid} did not end after SIGKILL`, errorCode: NO_END_CODE };
}

/**
 * This function tells in words why a program did not end by itself, or `undefined` when it did. With words, the exit code
 * is no answer of the program, and the output is not whole.
 */
export function stopWords(end: CommandOutcome): string | undefined {
  const words: string[] = [];
  if (end.timedOut === true) words.push(`the time limit${end.timeLimitMs === undefined ? "" : ` of ${end.timeLimitMs} ms`} stopped it`);
  if (end.aborted === true) words.push("an abort stopped it");
  if (end.stoppedAtLimit === true) words.push("it passed its output limit");
  if (end.inputError !== undefined) words.push(`the stream of its input failed (${end.inputError})`);
  if (end.error !== undefined) words.push(end.error);
  if (words.length === 0 && end.signal !== undefined) words.push(`the signal ${end.signal} ended it`);
  return words.length === 0 ? undefined : words.join(", and ");
}

/** This function tells in words how a command ended: the words of `stopWords`, or its exit code, for example `exit 3`. */
export function endWords(end: CommandOutcome & { readonly exitCode: number }): string {
  return stopWords(end) ?? `exit ${end.exitCode}`;
}

/**
 * This function gives the exit code of a program that ended by itself, or `undefined`. Use it to read an exit code as an
 * answer, for example 1 of `grep`: a program that something stopped, or that did not start, has the exit code 1 too.
 */
export function answerCode(end: CommandOutcome & { readonly exitCode: number }): number | undefined {
  return stopWords(end) === undefined ? end.exitCode : undefined;
}

/** This function gives only the fields of the end of a command that have a value, for a result that copies them. */
export function outcomeOf(end: CommandOutcome): CommandOutcome {
  const { signal, timedOut, timeLimitMs, aborted, truncated, stoppedAtLimit, inputError, error, errorCode } = end;
  const fields = { signal, timedOut, timeLimitMs, aborted, truncated, stoppedAtLimit, inputError, error, errorCode };
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}
