/**
 * The start and the stop of a program of `createProcedureCli()` in its own process.
 */

import { withinBudget, type BudgetClock } from "@procedures/client/observed";
import type { ProcedureCli } from "./cli.js";
import { errorText } from "./error-text.js";
import { plainPrint, type Print } from "./format.js";
import { StopSignalError, type StopSignal } from "./stop-signal.js";

const STOP_SIGNALS: readonly StopSignal[] = ["SIGINT", "SIGTERM"];

/** The time from the first signal until the process gets the signal again with no handler, in milliseconds. */
export const DEFAULT_STOP_MS = 10_000;

/** The time limit of `close`, in milliseconds. */
export const DEFAULT_CLOSE_MS = 5_000;

/** The parts of `process` that `runMain()` uses. A test gives a fake. */
export interface MainProcess {
  readonly argv: readonly string[];
  readonly pid: number;
  exitCode?: number | string | null | undefined;
  on(signal: StopSignal, listener: () => void): unknown;
  off(signal: StopSignal, listener: () => void): unknown;
  kill(pid: number, signal: StopSignal): unknown;
}

/** The options of `runMain()`. */
export interface RunMainOptions {
  /** The command line without the program name. The default is `process.argv.slice(2)`. */
  argv?: readonly string[] | undefined;
  /** One more signal that aborts the run. */
  signal?: AbortSignal | undefined;
  /** When false, the run has no root span, no duration point and no log record. The default is true. */
  telemetry?: boolean | undefined;
  /** This function starts after the run, also after an error and a stop. Use it to flush the telemetry and to close a client. */
  close?: (() => void | Promise<void>) | undefined;
  /** The time limit of `close`, in milliseconds. The default is 5000. */
  closeMs?: number | undefined;
  /** The time from the first signal until the signal ends the process, in milliseconds. The default is 10000. */
  stopMs?: number | undefined;
  /** The print functions for an error of `close`. The default writes plain text to the console. */
  print?: Print | undefined;
  /** The process. Tests give a fake. */
  process?: MainProcess | undefined;
  /** The timers of `closeMs` and `stopMs`. Tests give a fake. The default timer of `stopMs` does not keep the process alive. */
  clock?: BudgetClock | undefined;
}

/** A timer that does not keep the process alive: a program with no more work ends before it. */
const IDLE_TIMER: BudgetClock = {
  after: (ms, run) => {
    const timer = setTimeout(run, ms);
    timer.unref();
    return () => clearTimeout(timer);
  },
};

/**
 * This function starts a program in its own process, and sets the exit code of the process.
 *
 * - The first `SIGINT` or `SIGTERM` aborts the signal of the run, so the command can clean up. The exit code is then 130 or
 *   143. A command that ends well after the signal keeps the exit code 0.
 * - A second signal ends the process at once. A process that is alive `stopMs` after the first signal also ends.
 * - The run has one root span, one duration point, and one log record when it fails.
 * - After the run, `close` can flush the telemetry. An error of `close` prints, and does not change the exit code.
 *
 * @example
 * ```ts
 * const cli = createProcedureCli({ name: "tool", version: "1.0.0", procedures: registry });
 * await runMain(cli, { close: () => telemetry.shutdown() });
 * ```
 *
 * @returns The exit code of the run. The process gets it in `process.exitCode`.
 */
export async function runMain(cli: Pick<ProcedureCli, "run">, options: RunMainOptions = {}): Promise<number> {
  const host: MainProcess = options.process ?? process;
  const stop = new AbortController();
  const signal = options.signal === undefined ? stop.signal : AbortSignal.any([options.signal, stop.signal]);
  const listeners = STOP_SIGNALS.map((name) => ({ name, listener: () => onSignal(name) }));
  const release = (): void => {
    for (const { name, listener } of listeners) host.off(name, listener);
  };
  /** With no handler of this function, the signal ends the process as it does for each program. */
  const end = (name: StopSignal): void => {
    release();
    host.kill(host.pid, name);
  };
  function onSignal(name: StopSignal): void {
    // The handler stays until the run ends, because another package can read from it that the stop has an owner
    if (stop.signal.aborted) return end(name);
    (options.clock ?? IDLE_TIMER).after(options.stopMs ?? DEFAULT_STOP_MS, () => end(name));
    stop.abort(new StopSignalError(name));
  }

  for (const { name, listener } of listeners) host.on(name, listener);
  let code = 1;
  try {
    code = await cli.run(options.argv ?? host.argv.slice(2), { signal, telemetry: options.telemetry ?? true });
  } finally {
    release();
    host.exitCode = code;
    const { close } = options;
    if (close !== undefined) {
      const closeMs = options.closeMs ?? DEFAULT_CLOSE_MS;
      try {
        await withinBudget(() => close(), closeMs, () => new Error(`The close of the program took more than ${String(closeMs)} ms`), options.clock);
      } catch (error) {
        (options.print ?? plainPrint()).error(errorText(error));
      }
    }
  }
  return code;
}
