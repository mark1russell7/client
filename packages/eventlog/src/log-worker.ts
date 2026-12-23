/** The file that the thread of a log starts. Refer to `thread.ts`. */

import { parentPort, workerData } from "node:worker_threads";
import { serveLog, type ThreadSetup } from "./thread-server.js";

serveLog(parentPort!, workerData as ThreadSetup);
