/**
 * The worker thread of `fileTextReader()` (`file-text-reader.ts`). A file from outside can stop or fill its reader. In a
 * worker, such a file stops only the worker, and the host goes on.
 *
 * The worker reads one file for each message, and gives its text with the id of the message. The import of the reader has
 * the extension of this file, so Node can start the source and the build.
 */

import { parentPort, workerData } from "node:worker_threads";
import type { FileTextAnswer, FileTextJob } from "./file-text-reader.js";
import type { FileTextOptions } from "./file-text.js";

const reader = (await import(import.meta.url.endsWith(".ts") ? "./file-text.ts" : "./file-text.js")) as typeof import("./file-text.js");
const options = workerData as FileTextOptions;

parentPort?.on("message", (job: FileTextJob) => {
  void reader.fileText(job.name, job.bytes, options).then((result) => parentPort?.postMessage({ id: job.id, result } satisfies FileTextAnswer));
});
