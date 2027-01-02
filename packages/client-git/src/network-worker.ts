/**
 * The worker thread of `runNetworkGitSync` (`network.ts`). It tells its own start, starts one git command with `runCommand`, posts the result on
 * its port and then wakes the blocked thread. It always posts a result, also when the start throws.
 *
 * The file imports only a package and types, so Node can start its source and its build.
 */

import { workerData, type MessagePort } from "node:worker_threads";
import { runCommand, type CommandResult } from "@procedures/shell/command";
import type { NetworkGitWorkerData } from "./network.js";

const data = workerData as NetworkGitWorkerData & { readonly port: MessagePort };
const flag = new Int32Array(data.done);

// The blocked thread waits a short time for this value, so a worker that does not load is no fault of the network. After that time
// the thread sets its own value. Then its caller has the answer "not started", and a late worker must not start git
const wanted = Atomics.compareExchange(flag, 0, 0, 2) === 0;
Atomics.notify(flag, 0);

function finish(result: CommandResult): void {
  data.port.postMessage(result);
  data.port.close();
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
}

if (wanted) runCommand("git", data.command).then(finish, (error: unknown) =>
  finish({ exitCode: 1, stdout: "", stderr: "", success: false, duration: 0, error: error instanceof Error ? error.message : String(error) }),
);
