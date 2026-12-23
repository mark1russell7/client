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
 * - The log is on the connection of the caller, so an append holds the event loop until the disk has it. For a server,
 *   use `openEventlogThreadHost` of the entry `@procedures/eventlog/thread`.
 *
 * An import of this file registers nothing.
 */

import { hostOf, ringOf, type EventlogHost } from "./host-parts.js";
import { openLog, type LogOptions } from "./log.js";
import { type EventlogProceduresOptions } from "./procedures.js";

export type { EventlogHost } from "./host-parts.js";

/** The options of the host of one log. */
export interface EventlogHostOptions extends Omit<LogOptions, "onAppend"> {
  /** This function gives the rights of the caller of a context. The host proves the caller. */
  readonly callerOf: EventlogProceduresOptions["callerOf"];
  /** The clock of the follows. The default does not keep the process alive. */
  readonly clock?: EventlogProceduresOptions["clock"];
  /** This function starts after each ring, for example to tell another process. */
  readonly onAppend?: (() => void) | undefined;
}

/** This function opens the log of a host, with the doorbell on each append. */
export function openEventlogHost(options: EventlogHostOptions): EventlogHost {
  const { callerOf, clock, onAppend, ...logOptions } = options;
  const { doorbell, ring } = ringOf(onAppend);
  return hostOf(openLog({ ...logOptions, onAppend: ring }), doorbell, { callerOf, clock, catalog: options.catalog });
}
