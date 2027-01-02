/**
 * Procedure: server.status
 * Gets the current CLI server status
 *
 * The procedure came from `@procedures/peer`: it belongs to the host.
 */

import { createProcedure, type Effects, type FsRootRules, type Procedure } from "@procedures/client";
import { checkServer, readAllLockfiles, readLockfileForPort, removeStaleLockfile, type LockfileData, type ServerState } from "@procedures/peer/lockfile";
import { ServerStatusOutputSchema, serverStatusInputSchema } from "../schemas.js";
import type { ServerStatusInput, ServerStatusOutput } from "../types.js";
import { SERVER_LOG_PATH as LOG_PATH } from "./server.start.js";






/**
 * Format uptime as human-readable string
 */
function formatUptime(startedAt: string): string {
  const start = new Date(startedAt).getTime();
  const now = Date.now();
  const diff = Math.floor((now - start) / 1000);

  if (diff < 60) {
    return `${diff}s`;
  }
  if (diff < 3600) {
    const mins = Math.floor(diff / 60);
    const secs = diff % 60;
    return `${mins}m ${secs}s`;
  }
  if (diff < 86400) {
    const hours = Math.floor(diff / 3600);
    const mins = Math.floor((diff % 3600) / 60);
    return `${hours}h ${mins}m`;
  }
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  return `${days}d ${hours}h`;
}

/**
 * The rule under a root of the files (roadmap R33, tracker item O36): a root refuses it. It reads
 * the lock files in `~/.mark`, which hold the tokens of the servers, and it deletes the old ones.
 */
const STATUS_UNDER_A_ROOT: FsRootRules = {
  refuse: "it reads the lock files in the home folder (~/.mark), which hold the tokens of the servers, and it deletes the old ones",
};

/** This function gives the lockfile of a server that starts at this moment: its port is closed, and its lockfile stays. */
function startingServer(state: ServerState, port: number): LockfileData | null {
  return state === "dead" ? readLockfileForPort(port) : null;
}

export const serverStatusProcedure: Procedure<
  ServerStatusInput,
  ServerStatusOutput,
  { description: string; effects: Effects; output: string; fsRoot: FsRootRules }
> = createProcedure()
  .path(["server", "status"])
  .input(serverStatusInputSchema)
  .output(ServerStatusOutputSchema)
  .meta({
    description: "Get CLI server status",
    // It deletes the lockfile of a server that is gone
    effects: { reads: ["fs", "server"], writes: ["fs"], idempotent: true },
    fsRoot: STATUS_UNDER_A_ROOT,
    args: [],
    shorts: { port: "p" },
    output: "text",
  })
  .handler(async (input: ServerStatusInput): Promise<ServerStatusOutput> => {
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
        running: false,
        message: input.port
          ? `No server found on port ${input.port}`
          : "No servers running",
      };
    }

    // For single server, return detailed info
    if (targets.length === 1) {
      const lockfile = targets[0]!;
      const { pid, port, endpoint, startedAt, transport } = lockfile;

      const uptime = formatUptime(startedAt);
      const state = await checkServer(lockfile);
      if (state === "silent") {
        // The process lives, and it can be busy: its lockfile holds the only copy of its token, so it stays
        return {
          running: true,
          pid,
          port,
          endpoint,
          transport,
          startedAt,
          uptime,
          logFile: LOG_PATH,
          message: `Server does not answer now, it can be busy (PID ${pid}, port ${port}, uptime ${uptime})`,
        };
      }
      if (state !== "alive") {
        if (removeStaleLockfile(lockfile)) return { running: false, message: "Server is not running (cleaned up stale lockfile)" };
        const starting = startingServer(state, port);
        return { running: false, message: starting ? `Server starts now (PID ${starting.pid}, port ${port}). It does not answer yet` : "Server is not running" };
      }

      return {
        running: true,
        pid,
        port,
        endpoint,
        transport,
        startedAt,
        uptime,
        logFile: LOG_PATH,
        message: `Server running (PID ${pid}, port ${port}, uptime ${uptime})`,
      };
    }

    // Multiple servers - summarize
    const lines: string[] = [];
    let anyRunning = false;
    let cleaned = false;
    const starting: number[] = [];

    for (const lockfile of targets) {
      const { pid, port, endpoint, startedAt } = lockfile;
      const state = await checkServer(lockfile);
      if (state !== "alive" && state !== "silent") {
        if (removeStaleLockfile(lockfile)) cleaned = true;
        else if (startingServer(state, port)) starting.push(port);
        continue;
      }
      anyRunning = true;
      const uptime = formatUptime(startedAt);
      lines.push(`  Port ${port}: PID ${pid}, uptime ${uptime}, ${endpoint}${state === "silent" ? " (does not answer now, it can be busy)" : ""}`);
    }

    const startingText = starting.length > 0 ? `\nStarting now on port ${starting.join(", ")}` : "";
    if (!anyRunning) {
      return {
        running: false,
        message: `${cleaned ? "No servers running (cleaned up stale lockfiles)" : "No servers running"}${startingText}`,
      };
    }

    return {
      running: true,
      message: `${lines.length} server(s) running:\n${lines.join("\n")}${startingText}`,
    };
  })
  .build();

export type { ServerStatusInput, ServerStatusOutput };
