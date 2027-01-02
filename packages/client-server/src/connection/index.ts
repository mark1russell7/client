/**
 * Connection Module
 *
 * Manages outbound connections to remote peers.
 * Uses Client + Transport for bidirectional RPC.
 */

import {
  Client,
  HttpTransport,
  WebSocketState,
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
import { ms, pathToMethod, type Duration } from "@procedures/client";
import { diagnostics } from "@mark1russell7/otel-ts/log";

const log = diagnostics("@procedures/peer");

// =============================================================================
// Types
// =============================================================================

export interface ConnectOptions {
  /** Remote address (URL) */
  address: string;
  /** The transport: `http` or `websocket`. The default comes from the URL. `local` is an error: use `localFace()` for calls in this process. */
  transport?: TransportType;
  /** The time limit of the connection, for example `seconds(10)` */
  timeout?: Duration;
  /** Local peer ID to identify ourselves */
  localPeerId?: string;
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

/** The WebSocket transport of a client, which knows the state of its socket. */
const sockets = new WeakMap<Client, WebSocketTransport>();

/**
 * This function gives the state of a connection. An HTTP connection keeps no socket between two calls, so it is
 * `connected` until its `disconnect()`.
 */
function stateNow(client: Client, closed: boolean): PeerConnection["state"] {
  if (closed) return "disconnected";
  switch (sockets.get(client)?.getState()) {
    case WebSocketState.CONNECTING:
    case WebSocketState.RECONNECTING:
      return "connecting";
    case WebSocketState.DISCONNECTING:
    case WebSocketState.DISCONNECTED:
      return "disconnected";
    default:
      return "connected";
  }
}

/**
 * Connect to a remote peer
 */
export async function connect(options: ConnectOptions): Promise<Connection> {
  const connectionId = `conn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Detect transport type from URL if not specified
  const transport = options.transport ?? detectTransport(options.address);

  // Create appropriate client transport
  const client = createClient(options.address, transport, options.timeout);

  // Discover remote procedures
  const remoteProcedures = await discoverProcedures(client, options.localPeerId);

  // Create connection object
  let closed = false;
  const connection: Connection = {
    id: connectionId,
    remote: {
      id: connectionId,
      remotePeerId: remoteProcedures.peerId,
      transport,
      get state() {
        return stateNow(client, closed);
      },
      remoteProcedures: remoteProcedures.procedures,
      connectedAt: new Date(),
    },
    client,
    async disconnect() {
      closed = true;
      await client.close();
      connections.delete(connectionId);
    },
  };

  connections.set(connectionId, connection);
  return connection;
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

/**
 * Create client with appropriate transport
 */
function createClient(
  address: string,
  transport: TransportType,
  timeout?: Duration
): Client {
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
      return new Client({
        transport: new HttpTransport(httpOptions),
      });
    }

    case "websocket": {
      const socket = new WebSocketTransport({
        url: address,
        connectionTimeout: timeout ?? ms(10000),
        reconnect: {
          enabled: true,
          maxAttempts: 3,
        },
      });
      const client = new Client({ transport: socket });
      sockets.set(client, socket);
      return client;
    }

    case "local":
      throw new Error("connect() has no local transport. For calls in this process, give the transport of localFace() to a Client");

    default:
      throw new Error(`Unknown transport type: ${transport}`);
  }
}

/**
 * Discover procedures on remote peer
 */
async function discoverProcedures(
  client: Client,
  localPeerId?: string
): Promise<{ peerId: string; procedures: ProcedureInfo[] }> {
  try {
    // Build payload - only include peerId if defined
    const payload: { peerId?: string } = {};
    if (localPeerId !== undefined) {
      payload.peerId = localPeerId;
    }

    // Call the discovery endpoint
    const response = await client.call<
      { peerId?: string },
      ProcedureAnnounceMessage
    >(
      pathToMethod(["_discovery", "announce"]),
      payload
    );

    return {
      peerId: response.peerId,
      procedures: response.procedures,
    };
  } catch (error) {
    // If discovery fails, return empty procedures
    // The connection is still valid, just no auto-discovery
    log.warn("The discovery of the procedures of a peer failed, so the connection has no list of them", {
      "exception.message": errorMessage(error),
    });
    return {
      peerId: "unknown",
      procedures: [],
    };
  }
}
