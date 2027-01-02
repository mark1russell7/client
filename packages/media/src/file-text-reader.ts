/**
 * The reader of the texts of files: it gives each file to the worker of `file-text-worker.ts`, one at a time.
 *
 * - A file that takes more than `limitMs` stops the worker, and its text has the state `failed`. The next file gets a new worker.
 * - The worker has a limit of memory (`memoryMb`). A file that needs more stops only the worker.
 * - The worker ends after `idleMs` with no file, so a host with no work has no worker.
 */

import { Worker } from "node:worker_threads";
import { errorMessage } from "@mark1russell7/text";
import type { FileTextOptions } from "./file-text.js";
import type { FileText, FileTextRead } from "./media-text.js";

/** The options of `fileTextReader()`. */
export interface FileTextReaderOptions extends FileTextOptions {
  /** The most time of the read of one file, in milliseconds. The default is 60 seconds. */
  readonly limitMs?: number | undefined;
  /** The time with no file, in milliseconds, before the worker ends. The default is 15 seconds. */
  readonly idleMs?: number | undefined;
  /** The largest heap of the worker, in MiB. The default is 768. */
  readonly memoryMb?: number | undefined;
}

/** One file for the worker. */
export interface FileTextJob {
  readonly id: number;
  readonly name: string;
  readonly bytes: Uint8Array;
}

/** The answer of the worker for one file. */
export interface FileTextAnswer {
  readonly id: number;
  readonly result: FileText;
}

/** The source file has the end `.ts` in a test, and the build has the end `.js`. */
const WORKER_FILE = import.meta.url.endsWith(".ts") ? "./file-text-worker.ts" : "./file-text-worker.js";

/** The longest time of a timer of Node.js, in milliseconds: 24.8 days. A longer one ends after 1 ms. */
const MAX_TIMER_MS = 2_147_483_647;

function requireNumber(label: string, value: number, low: number, high: number): void {
  if (!Number.isFinite(value) || value < low || value > high) throw new RangeError(`fileTextReader: ${label} is a number from ${low} to ${high}, not ${String(value)}`);
}

/**
 * This function makes a reader with its own worker thread. The reader does not throw: a file that it cannot read gives `failed`.
 * An option that is not in its range throws a `RangeError` at once.
 */
export function fileTextReader(options: FileTextReaderOptions = {}): FileTextRead {
  const { limitMs = 60_000, idleMs = 15_000, memoryMb = 768, maxChars } = options;
  requireNumber("limitMs", limitMs, 0, MAX_TIMER_MS);
  requireNumber("idleMs", idleMs, 0, MAX_TIMER_MS);
  requireNumber("memoryMb", memoryMb, 1, Number.MAX_SAFE_INTEGER);
  let worker: Worker | undefined;
  let idle: NodeJS.Timeout | undefined;
  let last: Promise<unknown> = Promise.resolve();
  let id = 0;

  const start = (): Worker => {
    const made = new Worker(new URL(WORKER_FILE, import.meta.url), { workerData: { maxChars } satisfies FileTextOptions, resourceLimits: { maxOldGenerationSizeMb: memoryMb } });
    // An error between two files ends only this worker, not the host.
    made.on("error", () => {
      if (worker === made) worker = undefined;
    });
    return made;
  };

  const end = (): void => {
    const old = worker;
    worker = undefined;
    void old?.terminate();
  };

  const read = (name: string, bytes: Uint8Array): Promise<FileText> =>
    new Promise((resolve) => {
      clearTimeout(idle);
      const current = (worker ??= start());
      const job: FileTextJob = { id: ++id, name, bytes };
      const done = (result: FileText, stop: boolean): void => {
        clearTimeout(limit);
        current.off("message", message);
        current.off("error", failed);
        current.off("exit", exited);
        if (stop) end();
        else {
          idle = setTimeout(end, idleMs);
          idle.unref();
        }
        resolve(result);
      };
      const message = (answer: FileTextAnswer): void => {
        if (answer.id === job.id) done(answer.result, false);
      };
      const failed = (error: unknown): void => done({ state: "failed", why: `the reader stopped: ${errorMessage(error)}`.slice(0, 300) }, true);
      const exited = (): void => failed(new Error("the worker ended"));
      const limit = setTimeout(() => done({ state: "failed", why: `the read of the text took more than ${limitMs / 1000} seconds` }, true), limitMs);
      current.on("message", message);
      current.on("error", failed);
      current.on("exit", exited);
      // With no file, the worker does not keep the process alive.
      current.unref();
      current.postMessage(job);
    });

  return (name, bytes) => {
    const next = last.then(() => read(name, bytes));
    last = next;
    return next;
  };
}
