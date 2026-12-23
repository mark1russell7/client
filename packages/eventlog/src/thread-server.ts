/**
 * The side of the thread. It owns the connection of the file, and it does one call at a time.
 *
 * The log is the log of `openLog`, so each check, each transaction and each sync of the disk is the same. The functions of
 * the caller do not go to a thread. Thus a call brings their values: the time, the budget of the producer and the
 * workspaces that the access rule accepts.
 */

import { type MessagePort } from "node:worker_threads";
import { openDatabase } from "@mark1russell7/sqlite";
import { type Appender } from "./admission.js";
import { type DeadLetters } from "./dead-letters.js";
import { type EventTypeEntry } from "./catalog.js";
import { DEFAULT_DAILY_BYTES, openLog, type Log } from "./log.js";

/** The data that starts the thread. */
export interface ThreadSetup {
  /** The path of the SQLite file. */
  readonly path: string;
  readonly catalog: readonly EventTypeEntry[];
  readonly table?: string | undefined;
}

/** The values of the functions of the caller for one append. */
export interface AppendRules {
  readonly budget: number | undefined;
  /** The workspaces of the events that the access rule accepts. */
  readonly writable: readonly string[];
}

/** The functions of the thread by name. */
export interface ThreadFunctions extends Pick<Log, "read" | "head" | "ack" | "positions" | "position" | "get" | "sweep" | "archivable" | "dropArchived" | "prunes" | "redact"> {
  id(): string;
  append(events: readonly unknown[], appender: Omit<Appender, "canWrite">, given: AppendRules): ReturnType<Log["append"]>;
  readonly addLetter: DeadLetters["add"];
  readonly listLetters: DeadLetters["list"];
  readonly removeLetter: DeadLetters["remove"];
  readonly retryLetter: DeadLetters["requestRetry"];
  close(): void;
}

/**
 * The time in milliseconds that a call waits for the lock of a different connection. Only this thread waits, so the event
 * loop of the caller stays free. With no wait, an append fails at once while a different process writes.
 */
const LOCK_WAIT_MS = 5000;

/** This function opens the log, and gives its functions by name. */
function functionsOf(setup: ThreadSetup, now: () => number): ThreadFunctions {
  let rules: AppendRules;
  const db = openDatabase(setup.path, { busyTimeoutMs: LOCK_WAIT_MS });
  const log = openLog({ db, catalog: setup.catalog, table: setup.table, now, dailyBytes: () => rules.budget ?? DEFAULT_DAILY_BYTES });
  return {
    append(events: readonly unknown[], appender: Omit<Appender, "canWrite">, given: AppendRules) {
      rules = given;
      return log.append(events, { ...appender, canWrite: (workspace) => given.writable.includes(workspace) });
    },
    id: () => log.id,
    read: log.read,
    head: log.head,
    ack: log.ack,
    positions: log.positions,
    position: log.position,
    get: log.get,
    sweep: log.sweep,
    archivable: log.archivable,
    dropArchived: log.dropArchived,
    prunes: log.prunes,
    redact: log.redact,
    addLetter: log.deadLetters.add,
    listLetters: log.deadLetters.list,
    removeLetter: log.deadLetters.remove,
    retryLetter: log.deadLetters.requestRetry,
    close: () => db.close(),
  };
}

/** One call: its number, the time of the caller, the name of the function and its arguments. */
export interface ThreadCall {
  readonly n: number;
  readonly time: number;
  readonly name: keyof ThreadFunctions;
  readonly args: readonly unknown[];
}

/** The answer of one call. The copy of an error in a message loses its class name and its fields, so the answer has them too. */
export type ThreadAnswer = { readonly n: number; readonly value: unknown } | { readonly n: number; readonly error: Error; readonly fields: object };

/** This function opens the log of a thread and serves the calls of a port, in order. It throws when the file does not open. */
export function serveLog(port: Pick<MessagePort, "postMessage" | "on">, setup: ThreadSetup): void {
  let time = 0;
  const functions = functionsOf(setup, () => time);
  port.on("message", (call: ThreadCall) => {
    time = call.time;
    let answer: ThreadAnswer;
    try {
      answer = { n: call.n, value: (functions[call.name] as (...args: readonly unknown[]) => unknown)(...call.args) };
    } catch (caught) {
      const error = caught as Error;
      // The fields of an error of SQLite are its codes. The fault kinds of `@mark1russell7/sqlite` read them
      answer = { n: call.n, error, fields: { ...error, name: error.name } };
    }
    port.postMessage(answer);
  });
}
