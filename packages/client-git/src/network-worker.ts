/**
 * The worker thread of `runNetworkGitSync` (`network.ts`). It starts one git command with `runCommand`, posts the result on
 * its port and then wakes the blocked thread. It always posts a result, also when the start throws. A message on the port stops
 * the whole tree of git.
 *
 * The file imports only a package and types, so Node can start its source and its build.
 */

import { workerData, type MessagePort } from "node:worker_threads";
import { runCommand, type CommandResult } from "@procedures/shell/command";
import type { NetworkGitWorkerData } from "./network.js";

const data = workerData as NetworkGitWorkerData & { readonly port: MessagePort };
const flag = new Int32Array(data.done);

const stop = new AbortController();
data.port.once("message", () => stop.abort());

function finish(result: CommandResult): void {
  data.port.postMessage(result);
  data.port.close();
  Atomics.store(flag, 0, 1);
  Atomics.notify(flag, 0);
}

runCommand("git", { ...data.command, signal: stop.signal }).then(finish, (error: unknown) =>
  finish({ exitCode: 1, stdout: "", stderr: "", success: false, duration: 0, error: error instanceof Error ? error.message : String(error) }),
);
