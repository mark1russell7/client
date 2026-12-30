/**
 * The end of the processes that a job left behind.
 *
 * A job starts other programs, for example the browser of a test. A test runner starts the browser in its own process group,
 * so a signal to the group of the job does not reach it. When the job stops with an error, the browser goes on with no
 * owner, and it holds its memory.
 *
 * - The host gives each job a mark: one environment variable with a value that no other job has. Each process of the job
 *   inherits it, also in a new group.
 * - At the end of the job, the sweep reads the variables of each process in `/proc`, and it ends the processes with the mark.
 * - Each process first gets SIGTERM. After the grace, the processes that are still alive get SIGKILL.
 * - A process with no mark, or with the mark of another job, gets no signal.
 *
 * Only Linux has `/proc`. On each other system the sweep finds no process.
 */
import { readdirSync, readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { SpanStatusCode, trace, type Tracer } from "@opentelemetry/api";
import { SHELL_TRACER_NAME } from "./command/trace.js";

/** The time from SIGTERM to SIGKILL, in milliseconds. */
export const SWEEP_GRACE_MS = 3000;
/** The longest time of a sweep, in milliseconds. */
export const SWEEP_LIMIT_MS = 10_000;
/** The time between two reads of the processes. */
const SWEEP_STEP_MS = 200;

/** The attributes of the span `processes sweep`. */
export const SWEEP_ATTRIBUTES = {
  /** The count of the processes that got a signal. */
  left: "shell.sweep.left",
  /** The count of the processes that got SIGKILL. */
  killed: "shell.sweep.killed",
  /** The count of the processes that did not end. */
  alive: "shell.sweep.alive",
} as const;

/** The mark of one job: an environment variable and its value. */
export interface RunMark {
  /** The name of the variable. */
  readonly variable: string;
  /** The value of the variable. No other job has it. */
  readonly value: string;
}

/**
 * This function gives the mark of one run of a job. A job with the same name that starts later is a new run, so the value
 * has the start time.
 */
export function runMark(variable: string, name: string, startedAt: number): RunMark {
  return { variable, value: `${name}:${startedAt}` };
}

/** The reads of the process table. */
export interface ProcessReads {
  /** This function gives the id of each process. */
  pids(): readonly number[];
  /** This function gives the text of a file of `/proc/<pid>`, or null when the process ended or belongs to another user. */
  read(pid: number, file: "environ" | "cgroup" | "stat"): string | null;
}

/** The reads of `/proc`. On a system with no `/proc`, they give no process. */
export const procReads: ProcessReads = {
  pids: () => {
    try {
      return readdirSync("/proc").map(Number).filter((pid) => Number.isInteger(pid) && pid > 0);
    } catch {
      return [];
    }
  },
  read: (pid, file) => {
    try {
      return readFileSync(`/proc/${pid}/${file}`, "utf8");
    } catch {
      return null;
    }
  },
};

/** The options that select the processes of a run. */
export interface ProcessesOfRunOptions {
  /** The reads of the process table. The default is `procReads`. */
  readonly reads?: ProcessReads;
  /** The process that does the sweep. It does not count. The default is this process. */
  readonly self?: number;
  /**
   * This function tells if a process has another owner that ends it, for example a job queue that is alive. Such a process
   * gets no signal. `cgroup` is the text of `/proc/<pid>/cgroup`, and `live` holds the id of each process. `own` is the
   * same text of the process that does the sweep. A job runner can itself work in a job of the queue. Its processes then have
   * the owner of the sweep, and only the sweep ends them. Thus an owner that `own` also names must give `false`.
   */
  readonly hasOwner?: (cgroup: string, live: ReadonlySet<number>, own: string) => boolean;
}

/** This function gives the id of the parent from the text of `/proc/<pid>/stat`. The name in parentheses can hold spaces. */
function parentOf(stat: string | null): number {
  return stat === null ? 0 : Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
}

/**
 * This function gives the processes of the run `mark`: each process with the mark, and each descendant of such a process.
 * A browser can write its title over its variables, so the descendants count too.
 *
 * @throws RangeError for a mark that is empty or not a variable. Such a mark could name the processes of others.
 */
export function processesOfRun(mark: RunMark, options: ProcessesOfRunOptions = {}): number[] {
  const { reads = procReads, self = process.pid, hasOwner } = options;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(mark.variable) || mark.value === "" || mark.value.includes("\0")) {
    throw new RangeError("a mark needs the name of a variable and a value that is not empty");
  }
  const pids = reads.pids();
  const line = `${mark.variable}=${mark.value}`;
  const found = new Set(pids.filter((pid) => pid !== self && (reads.read(pid, "environ") ?? "").split("\0").includes(line)));
  if (found.size === 0) return [];
  const parents = new Map(pids.map((pid) => [pid, parentOf(reads.read(pid, "stat"))]));
  for (let size = 0; size !== found.size; ) {
    size = found.size;
    for (const [pid, parent] of parents) if (pid !== self && found.has(parent)) found.add(pid);
  }
  if (hasOwner === undefined) return [...found];
  const live = new Set(pids);
  const own = reads.read(self, "cgroup") ?? "";
  return [...found].filter((pid) => !hasOwner(reads.read(pid, "cgroup") ?? "", live, own));
}

/** The result of a sweep. */
export interface SweepEnd {
  /** The count of the processes that got a signal. */
  readonly left: number;
  /** The count of those that also got SIGKILL. */
  readonly killed: number;
  /** The processes that are alive at the end of the sweep. */
  readonly alive: readonly number[];
}

/** The acts of a sweep. A test gives its own acts. */
export interface SweepIo {
  /** This function gives the time, in milliseconds. */
  now(): number;
  /** This function waits. */
  pause(ms: number): Promise<unknown>;
  /** This function sends a signal to a process. It does not throw for a process that ended. */
  signal(pid: number, signal: "SIGTERM" | "SIGKILL"): void;
  /**
   * This function gives the start time of a process that is alive, or null for a process that ended. With it, the sweep keeps
   * each process that got a signal until that process ends. A process that lost its marked parent is not in the list any more.
   */
  startTime?(pid: number): number | null;
}

/** The options of a sweep. */
export interface SweepOptions {
  /** The time from SIGTERM to SIGKILL, in milliseconds. The default is `SWEEP_GRACE_MS`. */
  readonly graceMs?: number;
  /** The longest time of the sweep, in milliseconds. The default is `SWEEP_LIMIT_MS`. */
  readonly limitMs?: number;
  /** The acts of the sweep. The default sends true signals. */
  readonly io?: SweepIo;
  /** The tracer of the span. The default is the tracer of this package. */
  readonly tracer?: Tracer;
}

/**
 * This function gives the start time from the text of `/proc/<pid>/stat`, in clock ticks after the boot. It gives null for a
 * process that ended, also for one that its parent did not read yet (a zombie). The id and the start time name one process.
 */
function startTimeOf(stat: string | null): number | null {
  if (stat === null) return null;
  const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  const time = Number(fields[19]);
  return fields[0] === "Z" || fields[0] === "X" || !Number.isFinite(time) ? null : time;
}

const realSweep: SweepIo = {
  now: () => performance.now(),
  pause: (ms) => sleep(ms),
  signal: (pid, signal) => {
    try {
      process.kill(pid, signal);
    } catch {
      // The process ended before the signal.
    }
  },
  startTime: (pid) => startTimeOf(procReads.read(pid, "stat")),
};

/**
 * This function ends each process of `list`, and it waits for their ends. It reads the list again at each step, because a
 * process can start another one while it ends. A process that got a signal counts until it ends, also when the list does not
 * have it any more. It gives its result after `limitMs` at the latest.
 *
 * The span `processes sweep` has the counts. Its status is an error when a process did not end.
 */
export async function sweepProcesses(list: () => readonly number[], options: SweepOptions = {}): Promise<SweepEnd> {
  const { graceMs = SWEEP_GRACE_MS, limitMs = SWEEP_LIMIT_MS, io = realSweep, tracer = trace.getTracer(SHELL_TRACER_NAME) } = options;
  const span = tracer.startSpan("processes sweep");
  // The processes that got SIGTERM, with their start times
  const asked = new Map<number, number | null>();
  const killed = new Set<number>();
  try {
    const started = io.now();
    for (;;) {
      const listed = list();
      const lost = [...asked].filter(([pid, time]) => time !== null && !listed.includes(pid) && io.startTime?.(pid) === time);
      const alive = [...listed, ...lost.map(([pid]) => pid)];
      const ms = io.now() - started;
      if (alive.length === 0 || ms >= limitMs) {
        const end: SweepEnd = { left: new Set([...asked.keys(), ...killed]).size, killed: killed.size, alive };
        span.setAttributes({ [SWEEP_ATTRIBUTES.left]: end.left, [SWEEP_ATTRIBUTES.killed]: end.killed, [SWEEP_ATTRIBUTES.alive]: alive.length });
        if (alive.length > 0) {
          span.setAttribute("error.type", "timeout");
          span.setStatus({ code: SpanStatusCode.ERROR, message: `${alive.length} did not end` });
        }
        return end;
      }
      for (const pid of alive) {
        if (ms >= graceMs) {
          killed.add(pid);
          io.signal(pid, "SIGKILL");
        } else if (!asked.has(pid)) {
          asked.set(pid, io.startTime?.(pid) ?? null);
          io.signal(pid, "SIGTERM");
        }
      }
      await io.pause(SWEEP_STEP_MS);
    }
  } catch (error) {
    span.setAttribute("error.type", error instanceof Error ? error.name : "_OTHER");
    span.setStatus({ code: SpanStatusCode.ERROR });
    throw error;
  } finally {
    span.end();
  }
}

/** This function ends each process that the run `mark` left. */
export function sweepRun(mark: RunMark, options: ProcessesOfRunOptions & SweepOptions = {}): Promise<SweepEnd> {
  const { reads = procReads, io = realSweep } = options;
  const startTime = (pid: number): number | null => (options.io?.startTime === undefined ? startTimeOf(reads.read(pid, "stat")) : options.io.startTime(pid));
  const acts: SweepIo = { now: () => io.now(), pause: (ms) => io.pause(ms), signal: (pid, signal) => io.signal(pid, signal), startTime };
  return sweepProcesses(() => processesOfRun(mark, options), { ...options, io: acts });
}

/** This function gives the text of a sweep for a person, or null for a run that left no process. */
export function sweepText(end: SweepEnd): string | null {
  if (end.left === 0 && end.alive.length === 0) return null;
  const count = `${end.left} ${end.left === 1 ? "process" : "processes"}`;
  if (end.alive.length > 0) return `the run left ${count}, and ${end.alive.length} did not end: pid ${end.alive.join(", ")}`;
  return `the run left ${count}, and the sweep ended ${end.left === 1 ? "it" : "them"}${end.killed === 0 ? "" : `, ${end.killed} with SIGKILL`}`;
}
