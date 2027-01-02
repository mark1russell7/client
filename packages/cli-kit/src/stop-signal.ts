/**
 * The signal of the operating system that stops a run, as the reason of an abort.
 */

import { constants } from "node:os";

/** The signals that stop a run: Ctrl+C, and the stop of a service manager. */
export type StopSignal = "SIGINT" | "SIGTERM";

/** The reason of the abort of a run that a signal stopped. */
export class StopSignalError extends Error {
  override readonly name = "StopSignalError";
  /** The signal that the process got. */
  readonly signal: StopSignal;
  /** The exit code of a program that this signal stops: 130 for `SIGINT` and 143 for `SIGTERM`. */
  readonly exitCode: number;

  constructor(signal: StopSignal) {
    super(`The program got ${signal}`);
    this.signal = signal;
    this.exitCode = 128 + constants.signals[signal];
  }
}
