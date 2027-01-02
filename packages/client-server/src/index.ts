/**
 * Client Server
 *
 * Transport-agnostic peer for bidirectional RPC.
 * Exposes procedures and generates manifests.
 */

// Types
export type {
  TransportType,
  TransportConfig,
  HttpTransportConfig,
  WebSocketTransportConfig,
  LocalTransportConfig,
  ServerCreateInput,
  ServerCreateOutput,
  ServerCloseInput,
  ServerCloseOutput,
  ServerConnectInput,
  ServerConnectOutput,
  ServerDisconnectInput,
  ServerDisconnectOutput,
  ManifestFormat,
  ManifestGenerateInput,
  ManifestGenerateOutput,
  ProcedureInfo,
  PeerConnection,
  ProcedureAnnounceMessage,
  ProcedureUpdateMessage,
} from "./types.js";

// The procedures host (CLI-7): the parts of a service, and its faces
export {
  createProcedureHost,
  httpFace,
  wsFace,
  localFace,
  staticFace,
  DEFAULT_STATIC_HEADERS,
  contentTypeOf,
  LOCAL_LISTENER_KNOBS,
  HOST_PROBE_PREFIX,
  callOperations,
  faceHandler,
  httpTracker,
  operationOfCall,
} from "./host/index.js";
export type {
  ProcedureHost,
  ProcedureHostOptions,
  ProcedureHostFaces,
  HostListener,
  HostProbes,
  HostCollection,
  HostServerOptions,
  HostPart,
  HostDependency,
  HostCheck,
  HostPattern,
  HostController,
  HostControllerOptions,
  HostEndpoint,
  HostInfo,
  HostKnobs,
  FaceCallRules,
  HttpFaceOptions,
  WsFaceOptions,
  HostFace,
  HostFaceContext,
  HostFaceEndpoint,
  HostFaceFactory,
  HostFaceUpgrade,
  LocalFace,
  StaticFaceOptions,
  CallDetail,
  CallOperation,
  FaceHandler,
  FaceHandlerOptions,
  HttpTracker,
  HttpTrackerOptions,
} from "./host/index.js";

// Peer: a procedures host with a service of its own, for a process that has no service
// The log records of a host, through the log bridge of otel-ts
export { HOST_LOG_PREFIX, HOST_LOG_SCOPE, recordLogger } from "./host/log-records.js";
export { createPeer, peerHostOptions, PEER_PROFILE, type Peer, type PeerOptions, type PeerEndpoint } from "./peer/index.js";
export { exposeRule } from "./expose.js";

// Procedures
export {
  serverCreateProcedure,
  getPeer,
  getActivePeerIds,
  serverCloseProcedure,
  serverConnectProcedure,
  serverDisconnectProcedure,
  manifestGenerateProcedure,
} from "./procedures/index.js";

// Manifest generation
export {
  generateTypeScript,
  generateJson,
  generateJsonString,
  type ManifestOptions,
  type ProcedureManifest,
} from "./manifest/index.js";

// Connection
export {
  connect,
  disconnect,
  getConnection,
  getConnectionIds,
  type Connection,
  type ConnectOptions,
} from "./connection/index.js";

// Discovery
export {
  discoveryAnnounceProcedure,
  getProcedureInfos,
  watchProcedures,
  type DiscoveryAnnounceInput,
  type ProcedureInfosOptions,
} from "./discovery/index.js";

// Registration
export { procedures, registerServerProcedures } from "./module.js";
