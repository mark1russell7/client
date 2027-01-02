/**
 * Procedure: server.stop
 * Stops the running CLI server daemon
 *
 * The procedure came from `@procedures/peer`: it belongs to the host.
 */

import { createProcedure, type Effects, type FsRootRules, type Procedure } from "@procedures/client";
import { checkServer, readAllLockfiles, readLockfileForPort, removeStaleLockfile, type LockfileData } from "@procedures/peer/lockfile";
import { ServerStopOutputSchema, serverStopInputSchema } from "../schemas.js";
import type { ServerStopInput, ServerStopOutput } from "../types.js";







/**
 * Kill process by PID
 */
function killProcess(pid: number, signal: NodeJS.Signals = "SIGTERM"): boolean {
  try {
    process.kill(pid, signal);
    return true;
  } catch {
    return false;
  }
}

/**
 * The rule under a root of the files (roadmap R33, tracker item O36): a root refuses it. It reads
 * and deletes the lock files in `~/.mark`, and it stops the server processes of the host.
 */
const STOP_UNDER_A_ROOT: FsRootRules = {
  refuse: "it reads and deletes the lock files in the home folder (~/.mark), and it stops the server processes of the host",
};

export const serverStopProcedure: Procedure<
  ServerStopInput,
  ServerStopOutput,
  { description: string; effects: Effects; fsRoot: FsRootRules }
> = createProcedure()
  .path(["server", "stop"])
  .input(serverStopInputSchema)
  .output(ServerStopOutputSchema)
  .meta({
    description: "Stop running CLI server",
    // It stops the servers of the lockfiles and deletes their lockfiles
    effects: { reads: ["fs", "server"], writes: ["fs", "server"], idempotent: true },
    fsRoot: STOP_UNDER_A_ROOT,
    args: [],
    shorts: { port: "p" },
  })
  .handler(async (input: ServerStopInput): Promise<ServerStopOutput> => {
    const force = input.force ?? false;
    const signal: NodeJS.Signals = force ? "SIGKILL" : "SIGTERM";

    // Get target servers
    let targets: LockfileData[];
    if (input.port !== undefined) {
      const lockfile = readLockfileForPort(input.port);
      targets = lockfile ? [lockfile] : [];
    } else {
      targets = readAllLockfiles();
    }

    if (targets.length === 0) {
      return {
        success: false,
        message: input.port
          ? `No server found on port ${input.port}`
          : "No servers running",
      };
    }

    const results: string[] = [];
    let allSuccess = true;

    for (const lockfile of targets) {
      const { pid, port } = lockfile;

      // Signal the PID only when the server answers as the peer of this lockfile: Windows reuses
      // PIDs, and before, a stale lockfile made this kill an unrelated process (deep dive CLI-4)
      const state = await checkServer(lockfile);
      if (state === "silent") {
        // The server can be busy, or another process can have the PID: so no signal, and the lockfile with the token stays
        allSuccess = false;
        results.push(`Port ${port}: the server does not answer now, it can be busy (PID ${pid}); nothing stopped`);
        continue;
      }
      if (state !== "alive") {
        const removed = removeStaleLockfile(lockfile);
        // A lockfile that stays is the one of a server that starts at this moment: it is not stopped
        if (state === "dead" && !removed && readLockfileForPort(port) !== null) allSuccess = false;
        results.push(
          state === "dead"
            ? `Port ${port}: ${removed ? "cleaned up stale lockfile" : "no server answers yet; nothing stopped"}`
            : `Port ${port}: another process answers on this port; nothing stopped${removed ? " (stale lockfile removed)" : ""}`
        );
        continue;
      }

      const sent = killProcess(pid, signal);
      if (!sent) {
        allSuccess = false;
        results.push(`Port ${port}: failed to send ${signal} to PID ${pid}`);
        continue;
      }

      // Wait for process to die
      const maxWait = force ? 500 : 5000;
      const startTime = Date.now();
      let stopped = false;

      while (Date.now() - startTime < maxWait) {
        if ((await checkServer(lockfile, 300)) === "dead") {
          removeStaleLockfile(lockfile, { started: true });
          results.push(`Port ${port}: stopped (PID ${pid})`);
          stopped = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      if (!stopped) {
        allSuccess = false;
        results.push(`Port ${port}: PID ${pid} did not stop${force ? "" : " (try --force)"}`);
      }
    }

    return {
      success: allSuccess,
      message: results.join("\n"),
    };
  })
  .build();

export type { ServerStopInput, ServerStopOutput };
