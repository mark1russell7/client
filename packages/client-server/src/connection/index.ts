/**
 * Connection Module
 *
 * Manages outbound connections to remote peers.
 * Uses Client + Transport for bidirectional RPC.
 */

import {
  Client,
  ClientError,
  HttpTransport,
  defaultUrlPattern,
  postOnlyStrategy,
  type HttpTransportOptions,
} from "@procedures/client";
// The Node entry: its WebSocketTransport uses the ws class, so a drop ends the socket at once with
// terminate(). The peer package runs in Node only.
import { WebSocketTransport } from "@procedures/client/node";
import { errorMessage } from "@mark1russell7/text";
import type {
  TransportType,
  PeerConnection,
  ProcedureInfo,
  ProcedureAnnounceMessage,
} from "../types.js";
import { pathToMethod, seconds, toMs, type Duration, type ProcedureContext } from "@procedures/client";
import { diagnostics } from "@mark1russell7/otel-ts/log";

const log = diagnostics("@procedures/peer");

// =============================================================================
// Types
// =============================================================================

export interface ConnectOptions {
  /** Remote address (URL) */
  address: string;
  /** Transport type (auto-detected from URL if not specified) */
  transport?: TransportType;
  /** The time limit of the connection, for example `seconds(5)`. With no value, it is `CONNECT_TIMEOUT` (10 seconds) */
  timeout?: Duration;
  /** Local peer ID to identify ourselves */
  localPeerId?: string;
  /** The secret of a peer with a token. HTTP sends it as `Authorization: Bearer <token>`, and WebSocket as `?token=<token>` */
  token?: string;
  /** This signal stops the connection while it waits for the peer. It has no effect on a connection that is open */
  signal?: AbortSignal;
}

export interface Connection {
  /** Connection ID */
  id: string;
  /** Remote peer info */
  remote: PeerConnection;
  /** Client for calling remote procedures */
  client: Client;
  /** Disconnect */
  disconnect(): Promise<void>;
}

// =============================================================================
// Connection Manager
// =============================================================================

/** Active connections */
const connections = new Map<string, Connection>();

/** The time limit of `connect()` with no `timeout`. */
export const CONNECT_TIMEOUT: Duration = seconds(10);

/**
 * This function connects to a remote peer, and reads the list of its procedures.
 *
 * It throws a `ClientError` when no peer answers in the time limit, or when the peer refuses the call, for example with the
 * code `UNAUTHORIZED`. Then no connection stays open. A peer that answers and that has no discovery procedure gives a
 * connection with an empty list.
 */
export async function connect(options: ConnectOptions): Promise<Connection> {
  const connection = openConnection(options);
  try {
    const announced = await discoverProcedures(connection.client, options);
    connection.remote.remotePeerId = announced.peerId;
    connection.remote.remoteProcedures = announced.procedures;
  } catch (error) {
    // No connection: the client and its socket do not stay open. An error of the close does not hide the cause
    await connection.disconnect().catch(() => undefined);
    throw error;
  }
  connections.set(connection.id, connection);
  return connection;
}

/**
 * This function makes the client of a peer, with no call to the peer. The connection is not in the list of the active
 * connections. `server.call` uses it for one call to an address.
 */
export function openConnection(options: ConnectOptions): Connection {
  const connectionId = `conn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Detect transport type from URL if not specified
  const transport = options.transport ?? detectTransport(options.address);
  const client = createClient(options, transport);

  return {
    id: connectionId,
    remote: {
      id: connectionId,
      remotePeerId: UNKNOWN_PEER,
      transport,
      state: "connected",
      remoteProcedures: [],
      connectedAt: new Date(),
    },
    client,
    async disconnect() {
      await client.close();
      connections.delete(connectionId);
    },
  };
}

/**
 * This function gives one signal for the signal and the deadline of a call, or undefined when the call has none of them. At
 * the deadline, the signal aborts with a `TimeoutError`.
 */
export function stopOf(ctx: ProcedureContext | undefined): AbortSignal | undefined {
  const deadline = ctx?.capability?.deadline;
  // A timer of Node holds at most 2^31 - 1 ms
  const limit = deadline === undefined ? undefined : AbortSignal.timeout(Math.min(Math.max(0, Math.ceil(deadline - Date.now())), 2 ** 31 - 1));
  const signals = [ctx?.signal, limit].filter((signal) => signal !== undefined);
  return signals.length > 1 ? AbortSignal.any(signals) : signals[0];
}

/**
 * Get connection by ID
 */
export function getConnection(connectionId: string): Connection | undefined {
  return connections.get(connectionId);
}

/**
 * Disconnect a connection
 */
export async function disconnect(connectionId: string): Promise<boolean> {
  const connection = connections.get(connectionId);
  if (!connection) {
    return false;
  }
  await connection.disconnect();
  return true;
}

/**
 * Get all active connection IDs
 */
export function getConnectionIds(): string[] {
  return Array.from(connections.keys());
}

// =============================================================================
// Helpers
// =============================================================================

/**
 * Detect transport type from URL
 */
function detectTransport(address: string): TransportType {
  if (address.startsWith("ws://") || address.startsWith("wss://")) {
    return "websocket";
  }
  if (address.startsWith("http://") || address.startsWith("https://")) {
    return "http";
  }
  if (address.startsWith("local://")) {
    return "local";
  }
  // Default to HTTP
  return "http";
}

/** The peer id of a peer that does not tell it. */
const UNKNOWN_PEER = "unknown";

/** This function gives an address with no secret: no user name, no password and no query, for example with a token. */
function plainAddress(address: string): string {
  return address.replace(/[?#].*$/s, "").replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/]*@/i, "$1");
}

/** This function gives the address of a WebSocket with the token in its query, as the WebSocket face of a peer reads it. */
function withToken(address: string, token: string | undefined): string {
  if (token === undefined) return address;
  const url = new URL(address);
  url.searchParams.set("token", token);
  return url.href;
}

/**
 * Create client with appropriate transport
 */
function createClient({ address, timeout, token }: ConnectOptions, transport: TransportType): Client {
  switch (transport) {
    case "http": {
      const httpOptions: HttpTransportOptions = {
        baseUrl: address,
        urlStrategy: defaultUrlPattern.format,
        httpMethodStrategy: postOnlyStrategy,
      };
      if (timeout !== undefined) {
        httpOptions.timeout = timeout;
      }
      if (token !== undefined) {
        httpOptions.defaultHeaders = { authorization: `Bearer ${token}` };
      }
      return new Client({
        transport: new HttpTransport(httpOptions),
      });
    }

    case "websocket":
      return new Client({
        transport: new WebSocketTransport({
          url: withToken(address, token),
          connectionTimeout: timeout ?? CONNECT_TIMEOUT,
          reconnect: {
            enabled: true,
            maxAttempts: 3,
          },
        }),
      });

    case "local":
      throw new Error("Local transport for outbound connections not yet implemented");

    default:
      throw new Error(`Unknown transport type: ${transport}`);
  }
}

/**
 * This function reads the procedures of a peer from its discovery procedure. A peer with no such procedure gives an empty
 * list. Each other failure throws: with no answer, or with a refusal, there is no connection.
 */
async function discoverProcedures(client: Client, options: ConnectOptions): Promise<{ peerId: string; procedures: ProcedureInfo[] }> {
  const limitMs = toMs(options.timeout ?? CONNECT_TIMEOUT, "timeout");
  const limit = Number.isFinite(limitMs) ? AbortSignal.timeout(limitMs) : undefined;
  const signals = [options.signal, limit].filter((signal) => signal !== undefined);
  // Only include peerId if defined
  const payload = options.localPeerId === undefined ? {} : { peerId: options.localPeerId };
  try {
    const { peerId, procedures } = await client.call<{ peerId?: string }, ProcedureAnnounceMessage>(
      pathToMethod(["_discovery", "announce"]),
      payload,
      { signal: AbortSignal.any(signals) },
    );
    return { peerId, procedures };
  } catch (error) {
    if (error instanceof ClientError && error.code === "NOT_FOUND") {
      // The peer answers, and it has no discovery procedure or does not serve it: the connection is good, with no list
      log.warn("The peer has no discovery of its procedures, so the connection has no list of them", {
        "exception.message": errorMessage(error),
      });
      return { peerId: UNKNOWN_PEER, procedures: [] };
    }
    throw connectError(error, plainAddress(options.address), options.signal?.aborted !== true && limit?.aborted === true ? limitMs : undefined);
  }
}

/** This function gives the error of a connection that failed: the code of the cause, and the address with no secret. */
function connectError(error: unknown, address: string, timeoutMs: number | undefined): ClientError {
  const failed = `No connection to the peer ${address}`;
  const made =
    timeoutMs !== undefined
      ? new ClientError({ type: "error", code: "TIMEOUT", message: `${failed}: no answer in ${timeoutMs} ms`, retryable: true }, "connect")
      : error instanceof ClientError
        ? new ClientError({ ...error.status, message: `${failed}: ${error.message}` }, error.responseId, error.metadata)
        : new ClientError({ type: "error", code: "NETWORK_ERROR", message: `${failed}: ${errorMessage(error)}`, retryable: true }, "connect");
  made.cause = error;
  return made;
}
