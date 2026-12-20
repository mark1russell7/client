/**
 * The pure parsers of the output of `ps`, with no process. Both formats have no header line. Each
 * of them reads procps (Linux) and BSD ps (macOS).
 */

/** A row of the column run: one process without its command line */
export interface PsColumns {
  /** The process id */
  pid: number;
  /** The id of the parent process */
  ppid: number;
  /** The id of the process group */
  pgid: number;
  /** The id of the effective user */
  uid: number;
  /** The state codes of `ps`, for example `Ss` or `Z`. The first letter is the state. */
  state: string;
  /** The resident set size, in bytes */
  rssBytes: number;
  /** The time since the start of the process, in whole seconds */
  elapsedSeconds: number;
  /** The command name. macOS gives the path of the program. The name can have spaces. */
  name: string;
}

/** The output of `ps` does not have the format of the run. */
export class PsOutputError extends Error {
  /** The code of the error, for a check without `instanceof` */
  readonly code = "PS_OUTPUT" as const;
  override readonly name: string = "PsOutputError";
}

/** The columns in the order of the column run. `comm` is last, because it can have spaces. */
export const PS_COLUMNS: readonly string[] = ["pid", "ppid", "pgid", "uid", "stat", "rss", "etime", "comm"];

/** The form of the elapsed time: `[[days-]hours:]minutes:seconds` */
const ELAPSED = /^(?:(?:(\d+)-)?(\d+):)?(\d+):(\d+)$/;

/** This function gives the seconds of an elapsed time of `ps`, or `undefined` for another text. */
export function elapsedSeconds(text: string): number | undefined {
  const parts = ELAPSED.exec(text);
  if (parts === null) return undefined;
  const [, days, hours, minutes, seconds] = parts;
  return Number(days ?? 0) * 86_400 + Number(hours ?? 0) * 3_600 + Number(minutes) * 60 + Number(seconds);
}

/** One row of the column run */
const COLUMNS_ROW = /^\s*(\d+)\s+(\d+)\s+(-?\d+)\s+(-?\d+)\s+(\S+)\s+(\d+)\s+(\S+)\s(.*)$/;

/** This function gives the lines of an output that have text. */
function linesOf(stdout: string): string[] {
  return stdout.split("\n").filter((line) => line.trim() !== "");
}

/**
 * This function reads the output of the column run. It throws a `PsOutputError` for a line of
 * another format. The error has the number of the line and no text of it.
 */
export function parsePsColumns(stdout: string): PsColumns[] {
  return linesOf(stdout).map((line, index): PsColumns => {
    const [, pid, ppid, pgid, uid, state, rss, etime, name] = COLUMNS_ROW.exec(line) ?? [];
    const elapsed = etime === undefined ? undefined : elapsedSeconds(etime);
    if (pid === undefined || state === undefined || name === undefined || elapsed === undefined) throw new PsOutputError(`Line ${index + 1} of ps is not a process row`);
    return {
      pid: Number(pid),
      ppid: Number(ppid),
      pgid: Number(pgid),
      uid: Number(uid),
      state,
      rssBytes: Number(rss) * 1024,
      elapsedSeconds: elapsed,
      name: name.trim(),
    };
  });
}

/** One row of the command run: the id, one space or more, then the command line */
const COMMAND_ROW = /^\s*(\d+)(?:\s(.*))?$/;

/**
 * This function reads the output of the command run: the command line of each process id. A line
 * that does not start with an id continues nothing: it comes from a command line with a line
 * break, and the function skips it.
 */
export function parsePsCommands(stdout: string): Map<number, string> {
  const commands = new Map<number, string>();
  for (const line of linesOf(stdout)) {
    const [, pid, command] = COMMAND_ROW.exec(line) ?? [];
    if (pid !== undefined && command !== undefined) commands.set(Number(pid), command.trimStart());
  }
  return commands;
}
