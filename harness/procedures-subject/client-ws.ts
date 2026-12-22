// client-ws HOST PORT --mode idle|inflight --websocket global|ws
//           --heartbeat on|off [--heartbeat-interval-ms N --heartbeat-timeout-ms N --heartbeat-misses N]
//           --reconnect on|off [--reconnect-initial-ms N --reconnect-multiplier X --reconnect-max-ms N
//                               --reconnect-attempts N --reconnect-jitter X]
//           --request-timeout-ms N --connection-timeout-ms N [--hold-ms N] [--go PATH] [--max-s N]
//
// The `client` program of the procedures subject (CLI-33): the WebSocket client of the
// @procedures/client of this checkout (WebSocketTransport). It is the program of the subject that
// the harness of systems shipped (harness/image/procedures/client-ws.mjs), on the release of this
// checkout in place of a release from npm. --websocket gives the class of its sockets:
//   global  the WebSocketTransport of the root entry, whose default class is the global WebSocket
//           of Node (undici).
//   ws      the WebSocketTransport of the Node entry @procedures/client/node, whose default class
//           is the WebSocket of the ws package. The client gives the transport a subclass of that
//           class, from the one copy of ws in the image: it stops when the Node entry resolves
//           another copy.
// Each setting of the transport is a flag, and the client has no default: a missing flag is a
// failure. Each time is a duration. Both modes call `harness.echo` first, and its reply is
// `ready`. idle: then hold the connection. inflight: then wait for the file --go, and call
// `harness.echo` (or `harness.hold` for --hold-ms) into the fault.
//
// The lines are those of the TCP client of the harness, on CLOCK_MONOTONIC, and the acts of the program:
//   dial {conn}            before each new socket of the transport (conn counts from 1)
//   connected {conn, local} the socket opened: its local address
//   ping {conn, local}     before each ping of the heartbeat
//   write {conn, type}     before each other frame: a hello, a request, a cancel or a credit
//   drop {conn, local}     before the transport ends a socket by itself: close() or terminate()
//   reconnecting {attempt} the transport starts its reconnect timer (onReconnecting)
//   status {status}        connected, disconnected (with the reason) or error, from the callbacks
//   conn-end {conn, code}  the close event of each socket, with the errno of its socket error
//   error {errno} / eof    the end of socket 1, the socket of the run, when the transport did not drop it
//   sent / ready / data / call-error   each call, its reply, or its failure
//
// The client gives the transport a subclass of the class of its sockets. The subclass writes a
// line, then calls its class: the transport, undici and ws do what they do without it. Its
// listeners of `open` and `close` are its own, thus the transport cannot remove them. A drop line
// with no local address is a socket that never opened: a try that failed. A WebSocket of ws emits
// no `error` for an error of its socket, thus the subclass reads that error on the socket itself.

import { subscribe } from "node:diagnostics_channel";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { WebSocket as WsWebSocket } from "ws";
import { bootId, commandLine, emit, now, subjectPackage, waitFor } from "./lines.ts";

const USAGE =
  "client-ws HOST PORT --mode idle|inflight --websocket global|ws --heartbeat on|off --reconnect on|off --request-timeout-ms N --connection-timeout-ms N " +
  "[--heartbeat-interval-ms N --heartbeat-timeout-ms N --heartbeat-misses N] " +
  "[--reconnect-initial-ms N --reconnect-multiplier N --reconnect-max-ms N --reconnect-attempts N --reconnect-jitter N] [--hold-ms N] [--go FILE] [--max-s N]";
const line = commandLine(USAGE, 2);
const [host, port] = line.args;
const mode = line.required("--mode");
if (mode !== "idle" && mode !== "inflight") line.fail("--mode is idle or inflight");
const socketClass = line.required("--websocket");
if (socketClass !== "global" && socketClass !== "ws") line.fail("--websocket is global or ws");
/** This function gives a duration of milliseconds, as the transport takes each time. */
const ms = (value: number): { value: number; unit: string } => ({ value, unit: "ms" });
const heartbeat = line.toggle("--heartbeat")
  ? {
      enabled: true as const,
      interval: line.number("--heartbeat-interval-ms"),
      timeout: line.number("--heartbeat-timeout-ms"),
      misses: line.number("--heartbeat-misses"),
    }
  : { enabled: false as const };
const reconnect = line.toggle("--reconnect")
  ? {
      enabled: true as const,
      initialDelay: line.number("--reconnect-initial-ms"),
      backoffMultiplier: line.number("--reconnect-multiplier"),
      maxDelay: line.number("--reconnect-max-ms"),
      maxAttempts: line.number("--reconnect-attempts"),
      jitter: line.number("--reconnect-jitter"),
    }
  : { enabled: false as const };
const requestTimeout = line.number("--request-timeout-ms");
const connectionTimeout = line.number("--connection-timeout-ms");
const hold = line.flag("--hold-ms") === undefined ? undefined : line.number("--hold-ms");
const go = line.flag("--go") ?? "/tmp/go";
const max = Number(line.flag("--max-s") ?? 60) * 1000;

/** The entry of the transport for each class: the root for the global WebSocket, the Node entry for ws. */
const ENTRY = socketClass === "ws" ? "@procedures/client/node" : "@procedures/client";
// the class of the Node entry is the class of the ws that it resolves: it must be the ws of this client
if (socketClass === "ws") {
  const nodeEntry = fileURLToPath(import.meta.resolve(ENTRY));
  const theirs = createRequire(nodeEntry).resolve("ws");
  const ours = createRequire(import.meta.url).resolve("ws");
  if (theirs !== ours) line.fail(`${ENTRY} resolves ws at ${theirs}, and this client at ${ours}`);
}

emit("start", {
  boot_id: bootId(),
  mode,
  client: "procedures-ws",
  package: subjectPackage(),
  entry: ENTRY,
  websocket: socketClass,
  node: process.version,
  undici: process.versions.undici ?? null,
  settings: { heartbeat, reconnect, requestTimeout, connectionTimeout, hold: hold ?? null },
});

/** One socket of the transport: its number, its local address, and whether the transport dropped it. */
interface SocketRecord {
  conn: number;
  local: string | undefined;
  dropped: boolean;
}

/** An error of a socket: a Node error, or an event or a value with the same fields. */
type SocketError = { code?: unknown; name?: unknown; message?: string } | null | undefined;

/** The acts of a WebSocket that the subclass uses: undici and ws share them. */
interface SocketBase {
  _socket?: { localAddress?: string; localPort?: number; on?: (event: string, listener: (error: SocketError) => void) => void };
  addEventListener(type: string, listener: (event: never) => void): void;
  send(...args: unknown[]): unknown;
  close(...args: unknown[]): unknown;
  terminate?(...args: unknown[]): unknown;
}

// A mixin class needs this form of constructor
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SocketClass = new (...args: any[]) => SocketBase;

/** These are the sockets of the transport, by their WebSocket: the number of each, its local address, and whether the transport dropped it. */
const sockets = new WeakMap<object, SocketRecord>();
let tries = 0;
/** This is the last socket error that undici published. The close event of its socket follows it. */
let pending: { errno: unknown; at: bigint } | undefined;

/** This function gives the type of a frame of the transport: its JSON `type`. */
const typeOf = (data: unknown): string => {
  if (typeof data !== "string") return "binary";
  try {
    return (JSON.parse(data) as { type?: string }).type ?? "unknown";
  } catch {
    return "text";
  }
};

/** This function writes the local address of a socket that opened, once. */
const opened = (socket: SocketRecord | undefined, local: string | null): void => {
  if (socket === undefined || socket.local !== undefined || local === null) return;
  socket.local = local;
  emit("connected", { conn: socket.conn, local });
};

/** This function writes the drop of a socket by the transport, before its close() or its terminate(). */
const dropped = (websocket: object, how: string): void => {
  const socket = sockets.get(websocket);
  if (socket !== undefined) socket.dropped = true;
  emit("drop", { conn: socket?.conn ?? null, local: socket?.local ?? null, how });
};

/**
 * This function gives a subclass of a class of WebSockets that writes the acts of the transport.
 * It has terminate() only when its class has it: the transport calls terminate() when it exists.
 */
const stamped = (Base: SocketClass): SocketClass => {
  class Stamped extends Base {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(...args: any[]) {
      const conn = ++tries;
      emit("dial", { conn });
      super(...args);
      const socket: SocketRecord = { conn, local: undefined, dropped: false };
      sockets.set(this, socket);
      // a socket of ws gives its local address at its open, and undici gives it in a diagnostics
      // channel. ws keeps the error of its socket to itself, thus the client reads it there
      this.addEventListener("open", () => {
        const raw = this._socket;
        if (raw?.localAddress !== undefined) opened(socket, `${raw.localAddress}:${raw.localPort}`);
        raw?.on?.("error", (error) => {
          pending = { errno: error?.code ?? error?.name ?? "unknown", at: now() };
        });
      });
      this.addEventListener("error", (event: { error?: SocketError } | undefined) => {
        const code = event?.error?.code;
        if (typeof code === "string") pending = { errno: code, at: now() };
      });
      this.addEventListener("close", (event: { code: number; wasClean: boolean }) => {
        const error = pending;
        pending = undefined;
        emit("conn-end", { conn, local: socket.local ?? null, code: event.code, clean: event.wasClean, errno: error?.errno ?? null });
        // the end of the socket of the run, as the client saw it: an error, or the end of the file
        if (conn !== 1 || socket.dropped) return;
        if (error !== undefined) emit("error", { errno: error.errno, local: socket.local ?? null }, error.at);
        else emit("eof", { local: socket.local ?? null });
      });
    }

    override send(...args: unknown[]): unknown {
      const socket = sockets.get(this);
      const type = typeOf(args[0]);
      emit(type === "ping" ? "ping" : "write", { conn: socket?.conn ?? null, local: socket?.local ?? null, ...(type === "ping" ? {} : { type }) });
      return super.send(...args);
    }

    override close(...args: unknown[]): unknown {
      dropped(this, "close");
      return super.close(...args);
    }
  }
  const terminate = Base.prototype.terminate;
  if (typeof terminate === "function")
    Stamped.prototype.terminate = function (this: SocketBase, ...args: unknown[]) {
      dropped(this, "terminate");
      return terminate.apply(this, args);
    };
  return Stamped;
};

subscribe("undici:websocket:open", (message) => {
  const { address, websocket } = message as { address?: { address: string; port: number } | null; websocket: object };
  opened(sockets.get(websocket), address === null || address === undefined ? null : `${address.address}:${address.port}`);
});
subscribe("undici:websocket:socket_error", (message) => {
  const error = message as SocketError;
  pending = { errno: error?.code ?? error?.name ?? "unknown", at: now() };
});

setTimeout(() => {
  emit("deadline");
  process.exit(0);
}, max);

const { Client } = await import("@procedures/client");
const { WebSocketTransport } = await import(ENTRY);

let first: (() => void) | undefined;
const firstOpen = new Promise<void>((resolve) => {
  first = resolve;
});
const transport = new WebSocketTransport({
  url: `ws://${host}:${port}/ws`,
  // the global class has no terminate(): the subclass of it has none either
  webSocket: stamped((socketClass === "ws" ? WsWebSocket : globalThis.WebSocket) as unknown as SocketClass),
  heartbeat: heartbeat.enabled
    ? { enabled: true, interval: ms(heartbeat.interval), timeout: ms(heartbeat.timeout), misses: heartbeat.misses }
    : { enabled: false },
  reconnect: reconnect.enabled
    ? {
        enabled: true,
        initialDelay: ms(reconnect.initialDelay),
        backoffMultiplier: reconnect.backoffMultiplier,
        maxDelay: ms(reconnect.maxDelay),
        maxAttempts: reconnect.maxAttempts,
        jitter: reconnect.jitter,
      }
    : { enabled: false },
  requestTimeout: ms(requestTimeout),
  connectionTimeout: ms(connectionTimeout),
  onConnect: () => {
    emit("status", { status: "connected" });
    first?.();
    first = undefined;
  },
  onDisconnect: (reason?: string) => emit("status", { status: "disconnected", reason: reason ?? null }),
  onReconnecting: (attempt: number) => emit("reconnecting", { attempt }),
  onError: (error?: Error) => emit("status", { status: "error", message: error?.message ?? null }),
});
const client = new Client({ transport });

const ECHO = { service: "harness", operation: "echo" };
const HOLD = { service: "harness", operation: "hold" };

await firstOpen;
try {
  emit("sent");
  const reply = await client.call(ECHO, {});
  emit("ready", { reply: JSON.stringify(reply ?? null) });
} catch (error) {
  emit("fail", { why: (error as SocketError)?.message ?? String(error) });
  process.exit(1);
}

if (mode === "inflight") {
  await waitFor(go);
  // into the fault: its reply never comes, or comes after the fault
  emit("sent");
  client.call(hold === undefined ? ECHO : HOLD, hold === undefined ? {} : { ms: hold }).then(
    (reply) => emit("data", { n: JSON.stringify(reply ?? null).length }),
    (error: SocketError) => emit("call-error", { code: error?.code ?? error?.name ?? null, message: error?.message ?? String(error) }),
  );
}
