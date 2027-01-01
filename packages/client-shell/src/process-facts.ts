/** The facts that the system gives about one process: the line of `/proc` on Linux, and the start time of `ps` on another POSIX system. */

import { readFileSync } from "node:fs";

/** The fields of `/proc/<pid>/stat` that this package uses. */
export interface ProcStat {
  /** The state: `R` runs, `S` sleeps, `Z` ended and waits for the read of its parent, `X` is dead. */
  readonly state: string;
  /** The id of the parent */
  readonly parent: number;
  /** The start time, in clock ticks after the boot */
  readonly startTicks: number;
}

/** This function reads the text of `/proc/<pid>/stat`. It gives null for no text. */
export function parseProcStat(text: string | null): ProcStat | null {
  if (text === null) return null;
  // The name of the program is in parentheses and can hold spaces. Field 3, the state, is the first one after the name.
  const fields = text.slice(text.lastIndexOf(")") + 2).split(" ");
  return { state: fields[0] ?? "", parent: Number(fields[1]), startTicks: Number(fields[19]) };
}

/** True for a process that ended and that only its parent keeps in the process table (a zombie). */
export const procEnded = (stat: ProcStat): boolean => stat.state === "Z" || stat.state === "X";

/** This function reads `/proc/<pid>/stat`. It gives null when the process ended, and on a system with no `/proc`. */
export function readProcStat(pid: number): ProcStat | null {
  try {
    return parseProcStat(readFileSync(`/proc/${pid}/stat`, "utf8"));
  } catch {
    return null;
  }
}

/** The arguments of `ps` that print the start time of a process. */
export const lstartArgs = (pid: number): string[] => ["-o", "lstart=", "-p", String(pid)];

/** This function gives the variables of `ps` for a time in English and in UTC. */
export const lstartEnv = (): NodeJS.ProcessEnv => ({ ...process.env, LC_ALL: "C", TZ: "UTC" });

/** This function reads the output of `ps -o lstart=`, for example `Fri Jan  1 07:24:24 2027`. It gives ms after the epoch, or null. */
export function parseLstart(text: string | undefined): number | null {
  const words = (text ?? "").trim();
  if (words === "") return null;
  const at = Date.parse(`${words.replace(/\s+/g, " ")} UTC`);
  return Number.isNaN(at) ? null : at;
}
