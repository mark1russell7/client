/**
 * The host of one log: the log with its doorbell, and the procedures `eventlog.*` and `eventlog.options.*` as one module.
 *
 * - `openEventlogHost` opens the log with the ring of the doorbell as its `onAppend`.
 * - Thus each append that adds an event wakes each follow of the process. This is true for `eventlog.append` and for a
 *   producer in the process.
 * - Without the ring, a follow sees a new event only at its backstop read, 5 seconds later.
 * - The module goes into the registry of a host of `@procedures/peer`.
 * - The host serves the follow as a stream on each face: HTTP with NDJSON and WebSocket.
 * - Each ring is one point of the counter `procedures.eventlog.doorbell.rings`.
 *
 * An import of this file registers nothing.
 */

import { defineModule, type AnyProcedure, type ProcedureModule } from "@procedures/client";
import { createDoorbell, type Doorbell } from "./doorbell.js";
import { openLog, type Log, type LogOptions } from "./log.js";
import { eventOptionsProcedures, eventlogProcedures, type EventlogProceduresOptions } from "./procedures.js";
import { countRing, EVENTLOG_SCOPE } from "./telemetry.js";

/** The options of the host of one log. */
export interface EventlogHostOptions extends Omit<LogOptions, "onAppend"> {
  /** This function gives the rights of the caller of a context. The host proves the caller. */
  readonly callerOf: EventlogProceduresOptions["callerOf"];
  /** The clock of the follows. The default does not keep the process alive. */
  readonly clock?: EventlogProceduresOptions["clock"];
  /** This function starts after each ring, for example to tell another process. */
  readonly onAppend?: (() => void) | undefined;
}

/** The host of one log. */
export interface EventlogHost {
  readonly log: Log;
  readonly doorbell: Doorbell;
  readonly procedures: readonly AnyProcedure[];
  /** The module `@procedures/eventlog` with the procedures, for a registry. */
  readonly module: ProcedureModule;
}

/** This function opens the log of a host, with the doorbell on each append. */
export function openEventlogHost(options: EventlogHostOptions): EventlogHost {
  const { callerOf, clock, onAppend, ...logOptions } = options;
  const doorbell = createDoorbell();
  const log = openLog({
    ...logOptions,
    onAppend: () => {
      countRing();
      doorbell.ring();
      onAppend?.();
    },
  });
  const procedures = [...eventlogProcedures({ log, doorbell, callerOf, clock }), ...eventOptionsProcedures({ catalog: options.catalog })];
  return { log, doorbell, procedures, module: defineModule(EVENTLOG_SCOPE, procedures) };
}
