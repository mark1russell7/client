/**
 * The lockfiles of the CLI servers: one module for `mark` and the `server.*` procedures.
 *
 * `mark --server` writes `~/.mark/servers/<port>.lock` with its token, the folder it runs in,
 * the build of `mark` and its peer id. Before, five copies of this logic had drifted, and a
 * server counted as alive when its PID existed: Windows reuses PIDs, so a stale lockfile broke
 * every `mark` command and `server stop` killed an unrelated process (deep dive CLI-4). Now a
 * server is alive only when its procedure `host.info` answers the token of its lockfile with the
 * peer id of its lockfile.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { writeWholeFile } from "./whole-file.js";

export interface LockfileData {
  pid: number;
  port: number;
  transport: string;
  endpoint: string;
  startedAt: string;
  /** The secret that every request must send (`Authorization: Bearer <token>`). An older lockfile has none. */
  token?: string;
  /** The folder the server runs in: relative paths and default `cwd` values resolve there */
  cwd?: string;
  /** The build of `mark` that runs the server */
  build?: string;
  /** The peer id that the server's health endpoint answers */
  peerId?: string;
  /** The absolute path of the root of the `fs.*` procedures of the server (`--fs-root`). No value: no root. */
  fsRoot?: string;
}

const MARK_DIR = path.join(os.homedir(), ".mark");
const SERVERS_DIR = path.join(MARK_DIR, "servers");
// The single lockfile of older versions: it is read only to remove it
const LEGACY_LOCKFILE_PATH = path.join(MARK_DIR, "server.lock");

export function getMarkDir(): string {
  return MARK_DIR;
}

export function getServersDir(): string {
  return SERVERS_DIR;
}

function lockfilePath(port: number): string {
  return path.join(SERVERS_DIR, `${port}.lock`);
}

/**
 * This function writes a lockfile that only its user can read, in a folder that only its user can open. The file holds the token.
 * The write goes to a new file that then gets the name of the lockfile. Thus a reader gets no part of a file, and the rights of an
 * older lockfile do not stay.
 */
export function writeLockfile(data: LockfileData): void {
  fs.mkdirSync(SERVERS_DIR, { recursive: true, mode: 0o700 });
  // The folder of an older version can have more rights
  fs.chmodSync(SERVERS_DIR, 0o700);
  writeWholeFile(lockfilePath(data.port), JSON.stringify(data, null, 2), 0o600);
}

/** This function reads one lockfile. It gives `null` for no file, and for a file whose text is not a lockfile. */
function readLockfile(file: string): LockfileData | null {
  try {
    const value = JSON.parse(fs.readFileSync(file, "utf-8")) as Partial<LockfileData> | null;
    return typeof value?.port === "number" && typeof value.endpoint === "string" ? (value as LockfileData) : null;
  } catch {
    return null;
  }
}

/** A lockfile as a dependency of a service: the shape of `DependencyHandle` of `@mark1russell7/service`. */
export interface LockfileHandle {
  /** This method writes the lockfile. */
  connect(): void;
  /** This method removes the lockfile, when it is still the lockfile of this host. */
  close(): void;
}

/**
 * This function gives the lockfile of a host as a dependency of its service (CLI-8). The lifecycle
 * connects the dependencies before the listeners start, and it closes them after the listeners
 * close. Thus the stages of `run()` own the lockfile, and the entry has no signal handler for it.
 * The close leaves a lockfile of another peer on the same port.
 */
export function lockfileHandle(data: LockfileData): LockfileHandle {
  return {
    connect: () => writeLockfile(data),
    close: () => {
      const current = readLockfileForPort(data.port);
      if (current === null || current.peerId === data.peerId) removeLockfileForPort(data.port);
    },
  };
}

export function readLockfileForPort(port: number): LockfileData | null {
  return readLockfile(lockfilePath(port));
}

export function readAllLockfiles(): LockfileData[] {
  const results: LockfileData[] = [];
  let files: string[] = [];
  try {
    files = fs.readdirSync(SERVERS_DIR);
  } catch {
    return results; // The folder does not exist yet
  }
  for (const file of files) {
    if (!file.endsWith(".lock")) continue;
    // A file that is not a lockfile stops no command
    const data = readLockfile(path.join(SERVERS_DIR, file));
    if (data !== null) results.push(data);
  }
  return results;
}

export function removeLockfileForPort(port: number): void {
  try {
    fs.unlinkSync(lockfilePath(port));
  } catch {
    // Already gone
  }
  try {
    const legacy = JSON.parse(fs.readFileSync(LEGACY_LOCKFILE_PATH, "utf-8")) as LockfileData;
    if (legacy.port === port) fs.unlinkSync(LEGACY_LOCKFILE_PATH);
  } catch {
    // No legacy lockfile
  }
}

/**
 * The state of a lockfile's server, from the procedure `host.info` with the token of the lockfile
 * (CLI-7, CLI-9). Before, the server answered a `/health` route without the token, and that route said
 * "ok" also while the server stopped.
 * - "alive": `host.info` answers with the lockfile's peer id;
 * - "dead": nothing answers (the lockfile is stale);
 * - "other": something else answers on the port (another server, a refused token, or a lockfile without a peer id).
 */
export async function checkServer(lockfile: LockfileData, timeoutMs = 1000): Promise<"alive" | "dead" | "other"> {
  let response: Response;
  try {
    response = await fetch(`${lockfile.endpoint}/host/info`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(lockfile.token !== undefined ? { authorization: `Bearer ${lockfile.token}` } : {}) },
      body: "{}",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return "dead";
  }
  try {
    const info = (await response.json()) as { peerId?: unknown };
    return response.ok && lockfile.peerId !== undefined && info.peerId === lockfile.peerId ? "alive" : "other";
  } catch {
    return "other";
  }
}

/**
 * The lockfile of a running server that this caller can use: it has a token, it runs in `cwd`
 * with the build `build` and the fs root `fsRoot`, and it answers as the peer of its lockfile. A
 * caller without `fsRoot` uses only a server without a root. A dead server's lockfile is removed.
 */
export async function findServer(match: { cwd: string; build: string; fsRoot?: string | undefined }): Promise<LockfileData | null> {
  for (const lockfile of readAllLockfiles()) {
    if (!lockfile.token || lockfile.cwd !== match.cwd || lockfile.build !== match.build) continue;
    // The root confines the fs.* procedures: a command never runs with another root, or with none
    if ((lockfile.fsRoot ?? undefined) !== (match.fsRoot ?? undefined)) continue;
    const state = await checkServer(lockfile);
    if (state === "alive") return lockfile;
    if (state === "dead") removeLockfileForPort(lockfile.port);
  }
  return null;
}
