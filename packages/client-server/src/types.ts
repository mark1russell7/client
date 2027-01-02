/**
 * Type definitions for client-server procedures
 */

// =============================================================================
// Transport Configuration
// =============================================================================

export type TransportType = "http" | "websocket" | "local";

export interface HttpTransportConfig {
  type: "http";
  port?: number | undefined;
  host?: string | undefined;
  basePath?: string | undefined;
  /** Send CORS headers. The default is false: only `corsOrigins` (or loopback pages) are served to browsers. */
  cors?: boolean | undefined;
  /** Browser origins that may call the peer, besides loopback origins */
  corsOrigins?: string[] | undefined;
  /** URL strategy: "rest" (default) or "rpc" for /rpc/service/operation format */
  urlStrategy?: "rest" | "rpc" | undefined;
  /** A secret that every request must send as `Authorization: Bearer <token>` */
  token?: string | undefined;
  /** The largest request body in bytes. The default is 1 MiB. */
  bodyLimit?: number | undefined;
}

export interface WebSocketTransportConfig {
  type: "websocket";
  port?: number | undefined;
  host?: string | undefined;
  path?: string | undefined;
  /** Browser origins that may connect, besides loopback origins */
  origins?: string[] | undefined;
  /** A secret that every connection must send as `?token=<token>` (or a bearer header) */
  token?: string | undefined;
}

export interface LocalTransportConfig {
  type: "local";
}

export type TransportConfig = HttpTransportConfig | WebSocketTransportConfig | LocalTransportConfig;

// =============================================================================
// server.create Types
// =============================================================================

export interface ServerCreateInput {
  /** Transports to enable */
  transports?: TransportConfig[] | undefined;
  /** Auto-register all procedures from registry */
  autoRegister?: boolean | undefined;
  /** A secret that every request must carry (each transport that has no token of its own gets this one) */
  token?: string | undefined;
  /** The procedures to serve: exact keys (`git.status`) or prefixes (`git.*`). Default: every procedure */
  expose?: string[] | undefined;
}

export interface ServerCreateOutput {
  /** Server ID for reference */
  serverId: string;
  /** Active transport endpoints */
  endpoints: Array<{
    type: TransportType;
    address: string;
  }>;
  /** Number of registered procedures */
  procedureCount: number;
}

// =============================================================================
// server.connect Types
// =============================================================================

export interface ServerConnectInput {
  /** Remote server address */
  address: string;
  /** Transport type to use */
  transport?: TransportType | undefined;
  /** Connection timeout in ms */
  timeout?: number | undefined;
}

export interface ProcedureInfo {
  /** Procedure path */
  path: string[];
  /** Description from metadata */
  description?: string | undefined;
  /** Input schema as JSON schema */
  inputSchema?: Record<string, unknown> | undefined;
  /** Output schema as JSON schema */
  outputSchema?: Record<string, unknown> | undefined;
}

export interface ServerConnectOutput {
  /** Connection ID */
  connectionId: string;
  /** Remote peer ID */
  remotePeerId: string;
  /** Procedures available on remote */
  remoteProcedures: ProcedureInfo[];
}

// =============================================================================
// server.disconnect Types
// =============================================================================

export interface ServerDisconnectInput {
  /** Connection ID to disconnect */
  connectionId: string;
}

export interface ServerDisconnectOutput {
  /** Whether disconnect succeeded */
  success: boolean;
}

// =============================================================================
// server.close Types
// =============================================================================

export interface ServerCloseInput {
  /** The id of the server, from `server.create` */
  serverId: string;
}

export interface ServerCloseOutput {
  /** True when this call stopped the server. False when no server with this id runs. */
  success: boolean;
}

// =============================================================================
// manifest.generate Types
// =============================================================================

export type ManifestFormat = "json" | "typescript";

export interface ManifestGenerateInput {
  /** Output formats to generate */
  formats?: ManifestFormat[] | undefined;
  /** Namespace filter (only include procedures under this path) */
  namespace?: string[] | undefined;
  /** Output directory for files */
  outputDir?: string | undefined;
  /** The time that the files show (ISO 8601). The default is the time of the call. With a fixed time, equal registries give equal files. */
  generatedAt?: string | undefined;
}

export interface ManifestGenerateOutput {
  /** Generated JSON manifest */
  json?:
    | {
        procedures: ProcedureInfo[];
        generatedAt: string;
        version: string;
      }
    | undefined;
  /** Generated TypeScript declaration */
  typescript?: string | undefined;
  /** Files written if outputDir provided */
  filesWritten?: string[] | undefined;
}

// =============================================================================
// Peer Connection Types
// =============================================================================

export interface PeerConnection {
  /** Unique connection ID */
  id: string;
  /** Remote peer ID */
  remotePeerId: string;
  /** Transport type used */
  transport: TransportType;
  /** The present state. An HTTP connection has no open socket between two calls: it is `connected` until its `disconnect()`. */
  readonly state: "connecting" | "connected" | "disconnected" | "error";
  /** Remote procedures */
  remoteProcedures: ProcedureInfo[];
  /** When connection was established */
  connectedAt?: Date;
}

// =============================================================================
// Procedure Discovery Protocol Messages
// =============================================================================

export interface ProcedureAnnounceMessage {
  type: "procedure-announce";
  peerId: string;
  procedures: ProcedureInfo[];
}

/** @deprecated No peer sends this message. Call `_discovery.announce` again for the present list. The type goes away in 0.79.0. */
export interface ProcedureUpdateMessage {
  type: "procedure-update";
  peerId: string;
  added?: ProcedureInfo[];
  removed?: string[]; // Procedure paths as strings
}
