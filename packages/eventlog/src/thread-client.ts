/**
 * The side of the caller of a log in a thread: each function sends one call and gives the promise of its answer.
 */

import { type Worker } from "node:worker_threads";
import { isRecord } from "@mark1russell7/optional/read";
import { type EventBackend } from "./backend.js";
import { type ArchiveBatch, type Log, type LogOptions } from "./log.js";
import { observeAsync } from "./telemetry.js";
import { type AppendRules, type ThreadAnswer, type ThreadFunctions } from "./thread-server.js";

/** The part of a `Worker` that the caller of the log uses. */
export type LogThreadHandle = Pick<Worker, "postMessage" | "on" | "ref" | "unref" | "terminate">;

/** A log in a thread. It is a backend, thus the follow, the subscription and the procedures use it as it is. */
export interface ThreadedLog extends EventBackend {
  /** This function is `archivable` of `Log`. */
  archivable(options?: { readonly limit?: number | undefined }): Promise<readonly ArchiveBatch[]>;
  /** This function is `dropArchived` of `Log`. */
  dropArchived(batch: ArchiveBatch): Promise<ReturnType<Log["dropArchived"]>>;
  /** This function is `prunes` of `Log`. */
  prunes(): Promise<ReturnType<Log["prunes"]>>;
  /** This function waits for each call before it, closes the file and ends the thread. Each later call fails, and a second close does nothing. */
  close(): Promise<void>;
}

/** The functions of the caller of a log in a thread. They stay in the thread of the caller. */
export type ThreadCallerOptions = Pick<LogOptions, "now" | "dailyBytes" | "onAppend">;

/** This function connects a started thread. It fails when the thread cannot open the file. */
export async function connectLog(thread: LogThreadHandle, options: ThreadCallerOptions): Promise<ThreadedLog> {
  const waiting = new Map<number, { readonly resolve: (value: never) => void; readonly reject: (error: unknown) => void }>();
  let calls = 0;
  let ended: { readonly error: unknown } | undefined;

  const end = (error: unknown): void => {
    ended ??= { error };
    for (const { reject } of waiting.values()) reject(ended.error);
    waiting.clear();
  };
  thread.on("message", (answer: ThreadAnswer) => {
    const call = waiting.get(answer.n);
    waiting.delete(answer.n);
    // An idle log does not keep the process alive, as an open connection does not.
    if (waiting.size === 0) thread.unref();
    if ("error" in answer) call?.reject(Object.assign(answer.error, answer.fields));
    else call?.resolve(answer.value as never);
  });
  thread.on("error", end);
  thread.on("exit", () => end(new Error("The thread of the log ended. Open the log again.")));

  const call = <N extends keyof ThreadFunctions>(name: N, ...args: Parameters<ThreadFunctions[N]>): Promise<ReturnType<ThreadFunctions[N]>> =>
    new Promise((resolve, reject) => {
      if (ended !== undefined) throw ended.error;
      calls += 1;
      // A value that a message cannot hold throws here, before the call waits.
      thread.postMessage({ n: calls, time: options.now(), name, args });
      waiting.set(calls, { resolve, reject });
      thread.ref();
    });

  const id = await call("id");
  return {
    id,
    append: (events, { producer, authtype, authid, canWrite }) =>
      observeAsync("append", async () => {
        const workspaces = new Set(events.map((event) => (isRecord(event) ? event["workspace"] : undefined)).filter((one) => typeof one === "string"));
        const rules: AppendRules = { budget: options.dailyBytes?.(producer), writable: [...workspaces].filter((one) => canWrite?.(one) ?? true) };
        const results = await call("append", events, { producer, authtype, authid }, rules);
        if (results.some((result) => result.kind === "added")) options.onAppend?.();
        return results;
      }),
    read: (request) => call("read", request),
    head: () => call("head"),
    ack: (consumer, cursor) => call("ack", consumer, cursor),
    positions: () => call("positions"),
    position: (consumer) => call("position", consumer),
    get: (eventId) => call("get", eventId),
    deadLetters: {
      add: (kind, actor, letter) => call("addLetter", kind, actor, letter),
      list: (filter) => call("listLetters", filter),
      remove: (kind, actor, eventId) => call("removeLetter", kind, actor, eventId),
      requestRetry: (consumer, eventId) => call("retryLetter", consumer, eventId),
    },
    sweep: (request) => observeAsync("sweep", () => call("sweep", request)),
    archivable: (request) => call("archivable", request),
    dropArchived: (batch) => observeAsync("dropArchived", () => call("dropArchived", batch)),
    prunes: () => call("prunes"),
    redact: (eventId, reason) => observeAsync("redact", () => call("redact", eventId, reason)),
    async close() {
      if (ended !== undefined) return;
      const closed = call("close");
      ended = { error: new Error("The log is closed.") };
      await closed;
      await thread.terminate();
    },
  };
}
