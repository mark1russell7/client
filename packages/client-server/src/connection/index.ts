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
  PROTOCOL_HEADER,
  defaultUrlPattern,
  postOnlyStrategy,
  type HttpTransportOptions,
} from "@procedures/client";
// The Node entry: its WebSocketTransport uses the ws class, so a drop ends the socket at once with
// terminate(). The peer package runs in Node only.
import { WebSocketTransport } from "@procedures/client/node";
import { errorMessage } from "@mark1russell7/text";
import { redactSecrets } from "@mark1russell7/text/redact";
import type {
  TransportType,
  PeerConnection,
  ProcedureInfo,
  ProcedureAnnounceMessage,
} from "../types.js";
import { ms, pathToMethod, seconds, toMs, type Duration, type ProcedureContext } from "@procedures/client";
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
 * code `UNAUTHORIZED`. An answer of a server that is no peer gives `INVALID_RESPONSE`, and an address that it cannot use gives
 * `BAD_REQUEST`. Then no connection stays open. A peer that answers and that has no discovery procedure gives a connection
 * with an empty list.
 */
export async function connect(options: ConnectOptions): Promise<Connection> {
  const { connection, isPeer } = open(options);
  try {
    const announced = await discoverProcedures(connection.client, options, isPeer);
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
 * connections. `server.call` uses it for one call to an address. It throws a `ClientError` with the code `BAD_REQUEST` for an
 * address that it cannot use.
 */
export function openConnection(options: ConnectOptions): Connection {
  return open(options).connection;
}

/** This function makes the connection of `openConnection`, and a function that tells if the last answer came from a peer. */
function open(options: ConnectOptions): { connection: Connection; isPeer: () => boolean } {
  const connectionId = `conn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Detect transport type from URL if not specified
  const transport = options.transport ?? detectTransport(options.address);
  let made: ReturnType<typeof createClient>;
  try {
    made = createClient(options, transport);
  } catch (error) {
    throw connectError({ code: "BAD_REQUEST", message: errorMessage(error), retryable: false }, options, error);
  }
  const { client, isPeer } = made;

  return {
    isPeer,
    connection: {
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
    },
  };
}

/** The longest time of a timer of Node: 2^31 - 1 ms. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** This function gives a signal that aborts after a time. A timer takes only whole milliseconds up to its longest time. */
function timeLimit(limitMs: number): AbortSignal {
  return AbortSignal.timeout(Math.min(Math.max(0, Math.ceil(limitMs)), LONGEST_TIMER_MS));
}

/**
 * This function gives one signal for the signal and the deadline of a call, or undefined when the call has none of them. At
 * the deadline, the signal aborts with a `TimeoutError`.
 */
export function stopOf(ctx: ProcedureContext | undefined): AbortSignal | undefined {
  const deadline = ctx?.capability?.deadline;
  const limit = deadline === undefined ? undefined : timeLimit(deadline - Date.now());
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

/** This function gives a text with no secret of the address or of the token: an error text can have the full URL of the call. */
function plainText(text: string, { address, token }: ConnectOptions): string {
  const query = /\?[^#]*/.exec(address)?.[0] ?? "";
  const shown = text.replaceAll(address, plainAddress(address));
  return redactSecrets(query.length > 1 ? shown.replaceAll(query, "") : shown, [token ?? "", ...passwordsOf(address)]);
}

/** This function gives the password of an address as it is in the address, and decoded. */
function passwordsOf(address: string): string[] {
  const password = /^[a-z][a-z0-9+.-]*:\/\/[^/?#:]*:([^/?#]*)@/i.exec(address)?.[1];
  if (password === undefined) return [];
  try {
    return [password, decodeURIComponent(password)];
  } catch {
    return [password];
  }
}

/** This function gives the address of a WebSocket with the token in its query, as the WebSocket face of a peer reads it. */
function withToken(address: string, token: string | undefined): string {
  if (token === undefined) return address;
  const url = new URL(address);
  url.searchParams.set("token", token);
  return url.href;
}

/** The time that the handshake of a WebSocket gets after the time limit. Thus the limit ends first, and the error is a `TIMEOUT`. */
const HANDSHAKE_MARGIN_MS = 1_000;

/**
 * This function makes the client for a transport. `isPeer` tells if the last answer came from a peer. Each answer of a peer over
 * HTTP has the protocol header, and a plain web server does not send it. A WebSocket gives only answers of the protocol.
 */
function createClient({ address, timeout, token }: ConnectOptions, transport: TransportType): { client: Client; isPeer: () => boolean } {
  switch (transport) {
    case "http": {
      let peer = false;
      const httpOptions: HttpTransportOptions = {
        fetch: async (url, init) => {
          const response = await fetch(url, init);
          peer = response.headers.has(PROTOCOL_HEADER);
          return response;
        },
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
      return { client: new Client({ transport: new HttpTransport(httpOptions) }), isPeer: () => peer };
    }

    case "websocket":
      return {
        client: new Client({
          transport: new WebSocketTransport({
            url: withToken(address, token),
            connectionTimeout: ms(toMs(timeout ?? CONNECT_TIMEOUT, "timeout") + HANDSHAKE_MARGIN_MS),
            reconnect: {
              enabled: true,
              maxAttempts: 3,
            },
          }),
        }),
        isPeer: () => true,
      };

    case "local":
      throw new Error("Local transport for outbound connections not yet implemented");

    default:
      throw new Error(`Unknown transport type: ${transport}`);
  }
}

/**
 * This function reads the procedures of a peer from its discovery procedure. A peer with no such procedure gives an empty
 * list. Each other failure throws: with no answer, with a refusal, or with an answer of a server that is no peer, there is no
 * connection.
 */
async function discoverProcedures(client: Client, options: ConnectOptions, isPeer: () => boolean): Promise<{ peerId: string; procedures: ProcedureInfo[] }> {
  const limitMs = toMs(options.timeout ?? CONNECT_TIMEOUT, "timeout");
  const limit = Number.isFinite(limitMs) ? timeLimit(limitMs) : undefined;
  const signals = [options.signal, limit].filter((signal) => signal !== undefined);
  // Only include peerId if defined
  const payload = options.localPeerId === undefined ? {} : { peerId: options.localPeerId };
  let announced: Partial<ProcedureAnnounceMessage> | undefined | null;
  try {
    announced = await client.call<{ peerId?: string }, Partial<ProcedureAnnounceMessage> | undefined | null>(pathToMethod(["_discovery", "announce"]), payload, {
      signal: AbortSignal.any(signals),
    });
  } catch (error) {
    if (options.signal?.aborted !== true && limit?.aborted === true) {
      throw connectError({ code: "TIMEOUT", message: `no answer in ${limitMs} ms`, retryable: true }, options, error);
    }
    if (!(error instanceof ClientError)) throw connectError({ code: "NETWORK_ERROR", message: errorMessage(error), retryable: true }, options, error);
    if (error.code !== "NOT_FOUND") throw connectError(error, options, error);
    // A plain web server gives 404 for each path that it does not have: that is no peer
    if (!isPeer()) throw noPeer(options, error);
    // The peer answers, and it has no discovery procedure or does not serve it: the connection is good, with no list
    log.warn("The peer has no discovery of its procedures, so the connection has no list of them", {
      "exception.message": plainText(error.message, options),
    });
    return { peerId: UNKNOWN_PEER, procedures: [] };
  }
  const { peerId, procedures } = announced ?? {};
  if (typeof peerId !== "string" || !Array.isArray(procedures)) throw noPeer(options);
  return { peerId, procedures };
}

/** This function gives the error for an answer that does not come from a peer. */
function noPeer(options: ConnectOptions, cause?: unknown): ClientError {
  return connectError({ code: "INVALID_RESPONSE", message: "a server answers there, and it is no peer", retryable: false }, options, cause);
}

/**
 * This function gives the error of a connection that failed: the code of the cause, and the address with no secret. The error
 * has its cause only when the address and the options have no secret, because the cause can show the full URL.
 */
function connectError(failure: ClientError | { code: string; message: string; retryable: boolean }, options: ConnectOptions, cause?: unknown): ClientError {
  const address = plainAddress(options.address);
  const { code, message, retryable } = failure;
  const status = { type: "error" as const, code, message: `No connection to the peer ${address}: ${plainText(message, options)}`, retryable };
  const made = failure instanceof ClientError ? new ClientError(status, failure.responseId, failure.metadata) : new ClientError(status, "connect");
  if (cause !== undefined && options.token === undefined && address === options.address) made.cause = cause;
  return made;
}
