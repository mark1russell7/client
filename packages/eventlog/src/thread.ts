/**
 * The log in a thread of its own, for a process that must stay quick, for example a server.
 *
 * - `node:sqlite` waits for the disk in the thread of its caller. An append has one sync at its commit, and a commit with a
 *   checkpoint has three. Thus `openLog` holds the event loop of a server for the full time of a slow disk. A smaller group
 *   of events does not make that time shorter, because one sync has no parts.
 * - `openLogThread` keeps the connection in a worker thread. The event loop only sends a call and gets its answer.
 * - The answer of an append still comes after the sync of the disk. Each promise of the log on one file stays.
 * - The thread does the calls in order, so a read after an append sees the events of that append.
 * - The spans, the points and the log records of an operation are in the thread of the caller, in the active trace. The
 *   statements of SQLite have no span, because the thread has no SDK.
 * - The clock, the budgets and the access rule are functions of the caller. The log reads them before it sends a call.
 *
 * This module is for Node.js only.
 */

import { Worker } from "node:worker_threads";
import { hostOf, ringOf, type EventlogHost } from "./host-parts.js";
import { type EventlogProceduresOptions } from "./procedures.js";
import { connectLog, type ThreadCallerOptions, type ThreadedLog } from "./thread-client.js";
import { type ThreadSetup } from "./thread-server.js";

export type { ThreadCallerOptions, ThreadedLog } from "./thread-client.js";
export type { ThreadSetup } from "./thread-server.js";

/** The options of `openLogThread`. Refer to `LogOptions` for the shared ones. */
export interface LogThreadOptions extends ThreadSetup, ThreadCallerOptions {
  /** The file of the thread. A host that a bundler put into one file gives the place of its copy of `dist/log-worker.js`. */
  readonly worker?: URL | undefined;
}

/** This function opens the log of a file in a new thread. It fails when the file does not open. Close the log at the end. */
export function openLogThread({ path, catalog, table, worker = new URL("./log-worker.js", import.meta.url), ...caller }: LogThreadOptions): Promise<ThreadedLog> {
  const setup: ThreadSetup = { path, catalog, table };
  return connectLog(new Worker(worker, { name: "eventlog", workerData: setup }), caller);
}

/** The options of `openEventlogThreadHost`: the ones of `openEventlogHost`, with a path in place of a connection. */
export interface EventlogThreadHostOptions extends LogThreadOptions, Pick<EventlogProceduresOptions, "callerOf" | "clock"> {}

/** This function is `openEventlogHost` with the log in a thread. Close `log` at the end. */
export async function openEventlogThreadHost(options: EventlogThreadHostOptions): Promise<EventlogHost<ThreadedLog>> {
  const { callerOf, clock, onAppend, ...logOptions } = options;
  const { doorbell, ring } = ringOf(onAppend);
  return hostOf(await openLogThread({ ...logOptions, onAppend: ring }), doorbell, { callerOf, clock, catalog: options.catalog });
}
