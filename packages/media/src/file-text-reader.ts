/**
 * The reader of the texts of files. It gives each file to the worker of `file-text-worker.ts`, one at a time.
 *
 * - A file that takes more than `limitMs` stops the worker, and its text has the state `failed`. The next file gets a new worker.
 * - The heap of the worker has a limit (`memoryMb`). A file that needs more stops only the worker. The limit does not hold for
 *   the bytes outside the heap. For them, `file-text.ts` limits each part of an office document and the sum of the parts.
 * - A worker that does not start, and bytes that do not go to it, give `failed`. The next file gets a new worker.
 * - The queue has limits (`maxWaiting` and `maxWaitingBytes`). A file over a limit gives `failed` at once.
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
  /** The largest JavaScript heap of the worker, in MiB. The default is 768. Buffers and large texts of a PDF file are outside it. */
  readonly memoryMb?: number | undefined;
  /** The most files that wait behind the file of the worker. The default is 100. */
  readonly maxWaiting?: number | undefined;
  /** The most bytes of all the files that wait. The default is 256 MiB. */
  readonly maxWaitingBytes?: number | undefined;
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

/** This function gives the text of a file whose worker stopped, did not start, or did not get the file. */
const stopped = (error: unknown): FileText => ({ state: "failed", why: `the reader stopped: ${errorMessage(error)}`.slice(0, 300) });

/** This function makes a reader with its own worker thread. The reader does not throw: a file that it cannot read gives `failed`. */
export function fileTextReader(options: FileTextReaderOptions = {}): FileTextRead {
  const { limitMs = 60_000, idleMs = 15_000, memoryMb = 768, maxWaiting = 100, maxWaitingBytes = 256 * 1024 * 1024, maxChars } = options;
  let worker: Worker | undefined;
  let idle: NodeJS.Timeout | undefined;
  let last: Promise<unknown> = Promise.resolve();
  let id = 0;
  let running = false;
  let waiting = 0;
  let waitingBytes = 0;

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
      let current: Worker;
      try {
        current = worker ??= start();
      } catch (error) {
        resolve(stopped(error));
        return;
      }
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
      const failed = (error: unknown): void => done(stopped(error), true);
      const exited = (): void => failed(new Error("the worker ended"));
      const limit = setTimeout(() => done({ state: "failed", why: `the read of the text took more than ${limitMs / 1000} seconds` }, true), limitMs);
      current.on("message", message);
      current.on("error", failed);
      current.on("exit", exited);
      // With no file, the worker does not keep the process alive.
      current.unref();
      try {
        current.postMessage(job);
      } catch (error) {
        failed(error);
      }
    });

  return (name, bytes) => {
    const size = bytes.byteLength;
    if (running && (waiting >= maxWaiting || waitingBytes + size > maxWaitingBytes)) return Promise.resolve({ state: "failed", why: "the reader has too many files: try again later" });
    const first = !running;
    running = true;
    if (!first) {
      waiting += 1;
      waitingBytes += size;
    }
    const next = last.then(() => {
      if (!first) {
        waiting -= 1;
        waitingBytes -= size;
      }
      return read(name, bytes);
    });
    const ended = next
      .catch(() => undefined)
      .then(() => {
        if (last === ended) running = false;
      });
    last = ended;
    return next;
  };
}
