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
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";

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

/** This function writes a lockfile that only its user can read (it holds the token). */
export function writeLockfile(data: LockfileData): void {
  fs.mkdirSync(SERVERS_DIR, { recursive: true });
  fs.writeFileSync(lockfilePath(data.port), JSON.stringify(data, null, 2), { mode: 0o600 });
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
  try {
    return JSON.parse(fs.readFileSync(lockfilePath(port), "utf-8")) as LockfileData;
  } catch {
    return null;
  }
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
    try {
      results.push(JSON.parse(fs.readFileSync(path.join(SERVERS_DIR, file), "utf-8")) as LockfileData);
    } catch {
      // Skip a corrupt lockfile
    }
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

/** The states of the server of a lockfile, as `checkServer` gives them. */
export type ServerState = "alive" | "dead" | "silent" | "other";

/** This function tells if nothing listens on the port: the computer refused the connection on each address. */
function isRefused(error: unknown): boolean {
  const cause = (error as { cause?: unknown } | undefined)?.cause as { code?: unknown; errors?: readonly { code?: unknown }[] } | undefined;
  // `localhost` has two addresses, and then each one has its own error
  if (cause?.errors !== undefined && cause.errors.length > 0) return cause.errors.every((one) => one.code === "ECONNREFUSED");
  return cause?.code === "ECONNREFUSED";
}

/** This function tells if no process has this id. An id that the system gave to another process counts as present. */
function processIsGone(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH";
  }
}

/**
 * The time in which a server opens its port, in milliseconds. A host writes its lockfile before its port opens, so in this
 * time a refused connection is no sign of a dead server while its process lives.
 */
const STARTUP_LIMIT_MS = 30_000;

/**
 * This function removes the lockfile of a server that is gone, and tells if it did. It reads the file again first. It keeps
 * the file of another server on the same port, for example a successor. It also keeps the file of a server that starts now.
 * `started: true` removes that one too: the caller knows that the server ran, for example because it stopped the server.
 */
export function removeStaleLockfile(lockfile: LockfileData, options: { readonly started?: boolean } = {}): boolean {
  const current = readLockfileForPort(lockfile.port);
  if (current === null) return false;
  if (current.peerId !== lockfile.peerId || current.startedAt !== lockfile.startedAt || current.pid !== lockfile.pid) return false;
  const age = Date.now() - Date.parse(current.startedAt);
  if (options.started !== true && age >= 0 && age < STARTUP_LIMIT_MS && !processIsGone(current.pid)) return false;
  removeLockfileForPort(lockfile.port);
  return true;
}

/** This function tells if the server of a lockfile has only a WebSocket face, so it answers no `fetch`. */
function speaksWebSocket(lockfile: LockfileData): boolean {
  return lockfile.endpoint.startsWith("ws://");
}

/** This function asks for a WebSocket: `true` when the server accepts it, and `false` when the server answers with a refusal. */
function acceptsWebSocket(url: string, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const headers = { connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": Buffer.alloc(16).toString("base64") };
    const request = http.get(url.replace(/^ws:/, "http:"), { headers, signal });
    request.on("upgrade", (_response, socket) => {
      // A reset after the answer changes nothing
      socket.on("error", () => undefined);
      socket.destroy();
      resolve(true);
    });
    request.on("response", (response) => {
      response.on("error", () => undefined);
      response.destroy();
      resolve(false);
    });
    request.on("error", reject);
  });
}

/**
 * This function gives the state of a server with only a WebSocket face, with the rules of `checkServer`. Before, `fetch` refused
 * the scheme `ws://`, so each such server was "dead", also a good one.
 */
async function checkWebSocketServer(lockfile: LockfileData, timeoutMs: number): Promise<ServerState> {
  const signal = AbortSignal.timeout(timeoutMs);
  const url = new URL(lockfile.endpoint);
  if (lockfile.token !== undefined) url.searchParams.set("token", lockfile.token);
  try {
    if (!(await acceptsWebSocket(url.href, signal))) return "other";
  } catch (error) {
    return isRefused({ cause: error }) || processIsGone(lockfile.pid) ? "dead" : "silent";
  }
  // The client of a WebSocket loads only for such a server: `mark` reads this module at each start
  const { openConnection } = await import("./connection/index.js");
  const { client, disconnect } = openConnection({ address: lockfile.endpoint, ...(lockfile.token !== undefined ? { token: lockfile.token } : {}) });
  try {
    const info = await client.call<object, { peerId?: unknown } | undefined>({ service: "host", operation: "info" }, {}, { signal });
    return lockfile.peerId !== undefined && info?.peerId === lockfile.peerId ? "alive" : "other";
  } catch {
    return processIsGone(lockfile.pid) ? "dead" : "silent";
  } finally {
    await disconnect().catch(() => undefined);
  }
}

/**
 * The state of a lockfile's server, from the procedure `host.info` with the token of the lockfile
 * (CLI-7, CLI-9). Before, the server answered a `/health` route without the token, and that route said
 * "ok" also while the server stopped.
 * - "alive": `host.info` answers with the lockfile's peer id;
 * - "dead": the port refuses the connection, or the process of a server with no answer is gone (the lockfile is stale);
 * - "silent": no answer in `timeoutMs`, or the connection broke. The server can be alive and busy, so nothing is known, and
 *   no caller deletes its lockfile. Before, this was "dead", and a busy server lost its lockfile with its token;
 * - "other": something else answers on the port (another server, a refused token, or a lockfile without a peer id).
 */
export async function checkServer(lockfile: LockfileData, timeoutMs = 1000): Promise<ServerState> {
  if (speaksWebSocket(lockfile)) return checkWebSocketServer(lockfile, timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${lockfile.endpoint}/host/info`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(lockfile.token !== undefined ? { authorization: `Bearer ${lockfile.token}` } : {}) },
      body: "{}",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    return isRefused(error) || processIsGone(lockfile.pid) ? "dead" : "silent";
  }
  try {
    const info = (await response.json()) as { peerId?: unknown };
    return response.ok && lockfile.peerId !== undefined && info.peerId === lockfile.peerId ? "alive" : "other";
  } catch (error) {
    // An answer that is no JSON comes from another server. An answer that broke, or that is too slow, tells nothing
    return error instanceof SyntaxError ? "other" : "silent";
  }
}

/**
 * The lockfile of a running server that this caller can use: it has a token, it runs in `cwd`
 * with the build `build` and the fs root `fsRoot`, and it answers as the peer of its lockfile. A
 * caller without `fsRoot` uses only a server without a root. A dead server's lockfile is removed
 * (`removeStaleLockfile`). The lockfile of a server with no answer stays. A caller speaks HTTP, so a server with only a WebSocket
 * face is no match.
 */
export async function findServer(match: { cwd: string; build: string; fsRoot?: string | undefined }): Promise<LockfileData | null> {
  for (const lockfile of readAllLockfiles()) {
    if (!lockfile.token || lockfile.cwd !== match.cwd || lockfile.build !== match.build) continue;
    // The root confines the fs.* procedures: a command never runs with another root, or with none
    if ((lockfile.fsRoot ?? undefined) !== (match.fsRoot ?? undefined)) continue;
    const state = await checkServer(lockfile);
    if (state === "alive" && !speaksWebSocket(lockfile)) return lockfile;
    if (state === "dead") removeStaleLockfile(lockfile);
  }
  return null;
}
