/** The parts of a host of a log that do not depend on the place of the log: in the process or in a thread. */

import { defineModule, type AnyProcedure, type ProcedureModule } from "@procedures/client";
import { type EventBackend } from "./backend.js";
import { type EventTypeEntry } from "./catalog.js";
import { createDoorbell, type Doorbell } from "./doorbell.js";
import { type Log } from "./log.js";
import { eventOptionsProcedures, eventlogProcedures, type EventlogProceduresOptions } from "./procedures.js";
import { countRing, EVENTLOG_SCOPE } from "./telemetry.js";

/** The host of one log. */
export interface EventlogHost<L extends EventBackend = Log> {
  readonly log: L;
  readonly doorbell: Doorbell;
  readonly procedures: readonly AnyProcedure[];
  /** The module `@procedures/eventlog` with the procedures, for a registry. */
  readonly module: ProcedureModule;
}

/** This function gives a doorbell, and the function that the log starts after an append that added an event. */
export function ringOf(onAppend: (() => void) | undefined): { readonly doorbell: Doorbell; readonly ring: () => void } {
  const doorbell = createDoorbell();
  return {
    doorbell,
    ring: () => {
      countRing();
      doorbell.ring();
      onAppend?.();
    },
  };
}

/** This function gives the host of an open log. */
export function hostOf<L extends EventBackend>(log: L, doorbell: Doorbell, options: Pick<EventlogProceduresOptions, "callerOf" | "clock"> & { readonly catalog: readonly EventTypeEntry[] }): EventlogHost<L> {
  const { callerOf, clock, catalog } = options;
  const procedures = [...eventlogProcedures({ log, doorbell, callerOf, clock }), ...eventOptionsProcedures({ catalog })];
  return { log, doorbell, procedures, module: defineModule(EVENTLOG_SCOPE, procedures) };
}
