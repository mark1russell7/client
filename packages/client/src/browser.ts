/**
 * Universal Client Library: the browser-safe entry point.
 *
 * This module exports the client, the procedures, the events and the server engine. The Node
 * server transports (`HttpServerTransport` and `WebSocketServerTransport`, which use `http` and `ws`)
 * have the entry "@procedures/client/node" (CLI-6). A browser bundle imports
 * "@procedures/client/browser". The root entry point re-exports this module. It also adds the URL
 * strategies and the browser checks of the server, which are browser-safe too.
 *
 * Collections (maps, caches, collection storage) are in @procedures/collections.
 * The program store, the storage backends that need a Client (ApiStorage, HybridStorage) and the
 * synced registry are in @procedures/store (roadmap 3.2).
 */

// ============================================================================
// Universal Client (protocol-agnostic RPC)
// Core client and transports
// Import client middleware explicitly: import { createRetryMiddleware } from "@procedures/client/client"
// ============================================================================
export { Client, ClientError } from "./client/index.js";
// The module of a running peer over HTTP, and the stubs of a manifest
export { peerModule } from "./client/index.js";
export type { PeerAddress, PeerModuleOptions } from "./client/index.js";
export { HOST_NAMESPACES, forwardedModule } from "./procedures/index.js";
export type { ForwardCall, ForwardOptions } from "./procedures/index.js";
export {
  HttpTransport,
  LocalTransport,
  WebSocketTransport,
  MockTransport,
  mockBuilder,
} from "./client/index.js";
export {
  defaultUrlPattern,
  restfulHttpMethodStrategy,
  postOnlyStrategy,
} from "./client/index.js";
export type {
  Transport,
  ServerAddress,
  Method,
  Metadata,
  Message,
  ResponseItem,
  Status,
  ClientContext,
  ClientRunner,
  ClientMiddleware,
  ClientOptions,
  HttpTransportOptions,
  HttpBatchOptions,
  UrlStrategy,
  HttpMethodStrategy,
  LocalTransportOptions,
  Handler,
  WebSocketTransportOptions,
  MockTransportOptions,
  MockResponse,
  ResponseMatcher,
  CallHistoryEntry,
} from "./client/index.js";

// WebSocketState is a runtime enum, not just a type — export as a value so consumers can compare
// against WebSocketState.CONNECTED etc. See documentation/BUGS-2026-07.md (L1).
export { WebSocketState } from "./client/index.js";

// Error system
export type { ErrorMetadata, ErrorRegistry, ErrorContext, RichError } from "./client/index.js";
export { ErrorSeverity, ErrorCategory } from "./client/index.js";
export {
  ERROR_REGISTRY,
  getErrorMetadata,
  isKnownError,
  isKnownErrorCode,
  createError,
  createErrorFromHTTPStatus,
  createErrorFromException,
  formatError,
} from "./client/index.js";

// ============================================================================
// Universal Server (protocol-agnostic RPC)
// The server transports are Node only: the root entry point exports them.
// ============================================================================
export { Server } from "./server/server.js";
export type { ServerOptions, ServerErrorContext } from "./server/server.js";
// The error policy of a server: what an error tells the caller (roadmap CLI-80)
export type { ServerErrorPolicy, ExposedError, ErrorCall } from "./server/error-policy.js";
export { exposeError, lastResortError, HIDDEN_ERROR_MESSAGE, DEFAULT_KEPT_METADATA } from "./server/error-policy.js";
export { ProcedureServer, createProcedureServer } from "./server/procedure-server.js";
// The engine of the server, for a bundle with no remote events and no collection procedures
export { ServerEngine, tokenMatches } from "./server/server-engine.js";
export type { ServerEngineOptions, ServerEvents } from "./server/server-engine.js";
// The logger port of the server side, in the shape of the Logger of the runner (CLI-87)
export { CONSOLE_LOGGER, writeLog } from "./logger.js";
export { DIAGNOSTIC_SCOPE, LOG_ATTRIBUTE_PREFIX, logAttributes } from "./diagnostics.js";
export type { Logger, LogLevel, LogFields } from "./logger.js";
// An error whose message holds data of the caller: the telemetry gets its code only
export { PRIVATE_MESSAGE_METADATA_KEY, hasPrivateMessage, privateMessageMetadata, telemetryErrorOf, withPrivateMessage } from "./private-message.js";
export { STREAM_METADATA_KEY, isUnboundedStream } from "./server/stream-metadata.js";
// The key of the principal in the scope of a call: `ctx.scope.get(PRINCIPAL)`
export { PRINCIPAL } from "./call-scope.js";
// The handle scope of one call, for a face without a session
export { handleInCallScope } from "./server/call-handles.js";
export type { CallScopeOptions } from "./server/call-handles.js";
// The credentials of a network request (roadmap R18), and the parts that a request hook reads (CLI-2a)
export { credentialsOf, bearerOf, withoutSecretHeaders, cookiesOf, requestCredentials, LOCAL_CREDENTIALS, isLocalCredentials } from "./server/request-auth.js";
export type { RequestCredentialsOptions } from "./server/request-auth.js";
// The procedures of a host: host.health, host.info, host.metrics (roadmap R19)
export { hostProcedures } from "./server/host-procedures.js";
export type { HostSource } from "./server/host-procedures.js";
export type { ProcedureServerOptions } from "./server/procedure-server.js";
export type { RegisterProcedureOptions, StorageConfig, StopOptions, UseStorageOptions } from "./server/server-engine.js";
// The stop parts of the server and its storages as dependencies, in the shape of the runner (CLI-5)
export type { PartitionsHandle, StopParts, StorageHandle } from "./server/server-engine.js";
// The limits of the calls: keyed limiters of @mark1russell7/service/limiter in the admission path (CLI-40)
// The limits of a server without their declarations in its options: a host of ServerEngine makes them
export { serverLimits } from "./server/limits.js";
export type { CallLimit, CallLimitCovers, CallLimitKey, CallLimitKeyPart, CallLimiterOptions, CallLimitRelease, LimitAdmission, LimitedCall, LimitTarget, NestedLimitTarget, ServerLimits } from "./server/limits.js";
export {
  HandlerNotFoundError,
  ServerError,
  LOCAL_MARKER,
} from "./server/types.js";
export { pathToMethod, methodToPath, methodName } from "./server/method.js";
// The escape of a segment with a dot, for a method name, a key and a topic (roadmap CLI-75)
export { encodeSegment, decodeSegment, segmentsToTopic, topicToSegments } from "./procedures/segments.js";
export type {
  ServerRequest,
  ServerResponse,
  RequestHandler,
  Credentials,
  RequestConnection,
  Principal,
  PrincipalOf,
  RequestIdentity,
  Admission,
  AmbientCredentials,
  ServerHandler,
  ServerMiddleware,
  ServerContext,
  ServerRunner,
  ServerTransport,
} from "./server/types.js";

// ============================================================================
// Procedure System - Type-safe RPC with auto-discovery
// ============================================================================
export {
  defineProcedure,
  defineStub,
  createProcedure,
  ProcedureBuilder,
  namespace,
  validateProcedure,
  ProcedureRegistry,
  RegistryError,
  PROCEDURE_REGISTRY,
  assertValidPath,
  pathToKey,
  keyToPath,
  createCollectionProcedures,
  // The change events of the collection writes (roadmap CLI-15)
  collectionChangeTopic,
  collectionTopicReads,
  // The partitions of a collection (roadmap CLI-17)
  PARTITION_PATTERN,
  collectionTopicPartition,
  collectionTopicTarget,
  collectionTopicRule,
  // The refusal of a storage whose topic is the topic of a partition (roadmap CLI-57). Deprecated since CLI-75
  CollectionTopicCollisionError,
  // The rules of the rows of a collection (roadmap CLI-41)
  admittedStorage,
  admitsRow,
  // The images of the rows of a change event, for the row filter of each subscriber (roadmap CLI-78)
  withHintImages,
  hintImagesOf,
  // The query language of the collection storages (roadmap CLI-14, CLI-34)
  DEFAULT_FIND_LIMIT,
  DEFAULT_QUERY_OPERATORS,
  DEFAULT_QUERY_POLICY,
  QUERY_OPERATORS,
  applyPatch,
  compareStorageValues,
  compileSelector,
  isPatchOperations,
  matchesSelector,
  mergePatch,
  patchProblems,
  queryEntries,
  queryOptionsProblems,
  selectorProblems,
  // The precondition of the collection writes (roadmap CLI-16)
  MAX_EXPECTED_VERSION_LENGTH,
  PRECONDITION_NOT_SUPPORTED,
  VERSION_CONFLICTS_METADATA_KEY,
  VersionConflictError,
  asVersionConflictError,
  isExpectedVersion,
  preconditionNotSupported,
  versionConflict,
  versionConflicts,
  versionConflictsOf,
  // Manual registration helpers
  registerModule,
  registerProcedures,
  createAndRegister,
  // Modules and explicit registries (roadmap 3.1)
  clientModule,
  defineModule,
  definePackage,
  moduleClosure,
  registerModules,
  createRegistry,
  registerClientProcedures,
  // The lazy registry (roadmap O93)
  createLazyRegistry,
  resolveIn,
  loadAllIn,
  callerOf,
  // Procedure reference system (procedure-as-data)
  PROCEDURE_SYMBOL,
  PROCEDURE_JSON_KEY,
  PROCEDURE_WHEN_KEY,
  PROCEDURE_NAME_KEY,
  WHEN_IMMEDIATE,
  WHEN_NEVER,
  WHEN_PARENT,
  isProcedureRef,
  isProcedureRefJson,
  isAnyProcedureRef,
  getRefWhen,
  getRefName,
  shouldExecuteRef,
  proc,
  ProcedureRefBuilder,
  fromJson,
  toJson,
  normalizeRef,
  hydrateInput,
  prepareRootCall,
  observeHydration,
  isControlFlowPath,
  isDataDriven,
  markDataDriven,
  RUNS_REFS_TAG,
  RAW_INPUT_TAG,
  takesRawInput,
  rawInputRule,
  preloadRefPaths,
  MAX_DATA_DEPTH,
  LITERAL_KEY,
  isLiteral,
  isPlainObject,
  createRefScope,
  lookupOutputRef,
  resolveOutputRef,
  withScope,
  scopeOf,
  getPath,
  isOutputRef,
  executeRef,
  extractTemplate,
  parseProcedureJson,
  stringifyProcedureJson,
  // Programs on the coeval kernel (coeval D13, roadmap item M14)
  runProgram,
  runDocument,
  programMachine,
  PROGRAM_WORLD,
  desugarProgram,
  desugarInput,
  desugarControlValue,
  originOf,
  namesOfScope,
  scopeOfNames,
  nameKey,
  nameOfKey,
  documentAt,
  conditionTruth,
  listItems,
  unknownNameError,
  // The envelope form of a program (coeval M7)
  isEnvelopeProgram,
  fromEnvelopeProgram,
  toEnvelopeProgram,
  // Core language procedures
  coreProcedures,
  coreModule,
  // Every core procedure (math, comparison, string, type, object, array, meta too). Not registered by default.
  allCoreProcedures,
  allCoreModules,
  // Only the math procedures: a bundle that imports only these gets no other core procedure (roadmap O95)
  mathProcedures,
  // One math procedure, with no namespace: a bundle that imports it gets no other math procedure
  multiplyProcedure,
  sumProcedure,
  chainProcedure,
  traceProcedure,
  parallelProcedure,
  conditionalProcedure,
  andProcedure,
  orProcedure,
  notProcedure,
  allProcedure,
  anyProcedure,
  noneProcedure,
  mapProcedure,
  reduceProcedure,
  identityProcedure,
  constantProcedure,
  throwProcedure,
  tryCatchProcedure,
  // Common schemas
  anySchema,
  typed,
  typedAnySchema,
  zodAdapter,
  outputSchema,
  // Meta-procedures for runtime definition
  defineProcedureProcedure,
  getProcedureProcedure,
  manifestProcedure,
  listProceduresProcedure,
  searchProceduresProcedure,
  deleteProcedureProcedure,
  metaProcedures,
  getRuntimeProcedure,
  hasRuntimeProcedure,
  getAllRuntimeProcedures,
  clearRuntimeProcedures,
  isRuntimeDefined,
  runtimeProgramOf,
} from "./procedures/index.js";

export type {
  Effects,
  FsRootRules,
  PermittedEffects,
  Register,
  ClearanceOf,
  ResourcesOf,
  Capability,
  CapabilityRequest,
  ClearanceOrder,
  NestedCallOptions,
  Procedure,
  AnyProcedure,
  ProcedurePath,
  ProcedureMetadata,
  ProcedureHandler,
  ProcedureContext,
  ProcedureResult,
  ProcedureError,
  RepositoryProvider,
  CollectionStorage,
  StorageChanges,
  StorageMetadata,
  StorageWriteOptions,
  StorageItemWriteOptions,
  StorageBatchWriteOptions,
  CurrentItem,
  VersionConflict,
  VersionOf,
  StorageSetChange,
  StorageDeleteChange,
  StorageClearChange,
  StorageChangeEvent,
  StorageChangeBatch,
  StorageObserver,
  StorageFieldOperators,
  StoragePatch,
  StorageQueryOptions,
  StorageSelector,
  StorageSort,
  StorageSortDirection,
  StoragePatchOperations,
  StorageQueryOperator,
  StorageQueryPolicy,
  CollectionProceduresOptions,
  CollectionChangeEventsOptions,
  CollectionAdmission,
  CollectionRow,
  HintImages,
  HintRowState,
  CollectionWrite,
  CollectionWriteGuard,
  CollectionPartitions,
  PartitionInput,
  PartitionResolver,
  CollectionChangeEvent,
  ProcedureModule,
  ModuleInput,
  PackageDefinition,
  Caller,
  CallerOptions,
  RegistrationOptions,
  ProcedureRegistryLike,
  LazyRegistryOptions,
  RegistryResolver,
  ProcedureRegistryOptions,
  ResolvingRegistry,
  ProcedureDefinition,
  ProcedureStub,
  InferProcedureInput,
  InferProcedureOutput,
  InferProcedureMetadata,
  RegistryEventType,
  RegistryListener,
  // Procedure reference types (procedure-as-data)
  ProcedureWhen,
  ProcedureRef,
  ProcedureRefJson,
  AnyProcedureRef,
  RefExecutor,
  HydrateOptions,
  HydrationEvent,
  StepResultInfo,
  ContinueDecision,
  OutputRef,
  RefScope,
  // Programs on the coeval kernel (coeval D13, roadmap item M14)
  ProgramDocument,
  DocumentOrigin,
  DesugarOptions,
  ProgramHost,
  CallEffect,
  CallPosition,
  RunDocumentOptions,
  RunProgramOptions,
  RunControlOptions,
  StepObserver,
  // The steps of client.trace
  TraceRow,
  TraceReason,
  // The envelope form of a program (coeval M7)
  EnvelopeProgram,
  EnvelopeRef,
  EnvelopeLiteral,
  EnvelopePath,
  // Schema types
  ZodLikeSchema,
  // Meta-procedure types
  AggregationDefinition,
  DefineProcedureInput,
  DefineProcedureOutput,
  ProcedureSearchHit,
  ProcedureSearchInput,
  ProcedureSearchOutput,
} from "./procedures/index.js";

// The search of a catalog of procedures or tools (the tool surface)
export { SEARCH_LIMIT, SEARCH_MAX_LIMIT, searchDocuments, searchWords } from "./procedures/index.js";
export type { SearchDocument, SearchHit, SearchOptions, SearchResult } from "./procedures/index.js";

// ============================================================================
// Invocation: the one path, the call policy and the interceptors
// (ARCHITECTURE-PROPOSALS P1, deep dive MCP-3, roadmap 1.2)
// ============================================================================
export {
  invokeProcedure,
  invokePath,
  outputValue,
  outputItems,
  streamOutput,
  InvocationError,
  isAsyncIterable,
} from "./procedures/invoke.js";
export type {
  InvokeOptions,
  ProcedureOutput,
  InvocationErrorCode,
  ForbiddenReason,
  Invocation,
  InvocationChanges,
  InvocationNext,
  Interceptor,
  AdmitItem,
} from "./procedures/invoke.js";
export { callMatches, validateCalls, declaredCalls, nestedCallRefusal, hasCallPolicy, hiddenReach } from "./procedures/policy.js";
// Capabilities (CAPABILITIES-2026-10)
export {
  STANDARD_RESOURCES,
  UNLIMITED_CAPABILITY,
  ladder,
  effectsOf,
  isReadOnly,
  isDestructive,
  isOpenWorld,
  toolHints,
  narrowCapability,
  capabilityRefusal,
  permitsEffects,
  examinesNestedCall,
  explainInvocation,
  checkEffects,
} from "./procedures/capability.js";
// The names of the resources and their order: `network` covers `network:<origin>`
export { coversResource, permitsResource, meetResource, joinResource, overlapsResource, networkResource } from "./procedures/resources.js";
export { PURE_EFFECTS, REGISTRY_READ_EFFECTS, withEffects, INFERRED_EFFECTS_METADATA_KEY, inferredEffectsOf, effectsValue } from "./procedures/effects.js";
// The resource model of a procedure and the leases of its commands
export { JOB_ATTRIBUTES, JOB_KINDS, JOB_LEASE_METADATA_KEY, checkJobLease, headroomLease, jobCallOf, jobLeaseInterceptor, jobLeaseOf, jobModelOf, leasedCommand } from "./procedures/job.js";
export type { HeadroomLeaseOptions, JobCall, JobCallValue, JobCommand, JobLeaseOptions } from "./procedures/job.js";
export type { JobKind, JobModel } from "./procedures/types.js";
// The clock of the timers, and the state machines as data (roadmap R35)
export { realClock } from "./clock.js";
export type { Cancel, Clock } from "./clock.js";
export { WEBSOCKET_CONNECTION_MACHINE, CIRCUIT_BREAKER_MACHINE, replayTransitions } from "./machines.js";
export type { MachineDocument, MachineTransition, MachineTransitionDef, MachineTimer, MachineDuration } from "./machines.js";
// The default times of the core, as data (roadmap R34)
export { TIMER_DEFAULTS } from "./timers.js";
export type { TimerDefaults } from "./timers.js";
// The transport over a message port: a Web Worker, a MessageChannel (roadmap R27)
export { PortTransport, electronPortOf } from "./adapters/port/transport.js";
export type { MainPortLike, PortLike, PortTransportOptions } from "./adapters/port/transport.js";
// The W3C trace context: one trace from the client to the handler (roadmap R16)
export { TRACEPARENT_METADATA_KEY, formatTraceparent, parseTraceparent, newTraceId, newSpanId, isW3cIds } from "./tracing/traceparent.js";
export type { TraceContext } from "./tracing/traceparent.js";
// The trace shape of a call edge, a parent, a link or a junction, by a policy as data
export { callShape, DEFAULT_CALL_SHAPE_POLICY } from "./tracing/call-shape.js";
export type { CallEdge, CallPlace, CallShape, CallShapeChoice, CallShapeCondition, CallShapeRule } from "./tracing/call-shape.js";
// Wire protocol v1: the version and the one list of error codes (roadmap R25)
// The retryable flag of an error that ends a call: the default of its code before the first item (CLI-68)
export { PROTOCOL_VERSION, PROTOCOL_HEADER, ERROR_CODES, isProtocolErrorCode, httpStatusOf, protocolVersionOf, retryableOf } from "./protocol.js";
export type { ProtocolErrorCode, ErrorCodeInfo } from "./protocol.js";
// The seq of the stream frames: the metadata key of an item after a gap, and the key of an item
// that the HTTP client read from an NDJSON stream (WIRE-PROTOCOL.md)
export { STREAM_GAP_METADATA_KEY, STREAM_ITEM_METADATA_KEY } from "./adapters/sequence.js";
// The deadline of a call: the remaining time goes as procedure-timeout (roadmap R10)
export { TIMEOUT_METADATA_KEY, DEADLINE_METADATA_KEY } from "./client/deadline.js";
// The narrowing key of a call: the call asks for a narrower capability on each face (CLI-30)
export { NARROWING_METADATA_KEY, NARROWING_HEADER, narrowingOf, narrowWithin, addNarrowing } from "./procedures/narrowing.js";
export type { NarrowingNote, WireNarrowing, NarrowedCapability } from "./procedures/narrowing.js";
export type { ServerDebugReport } from "./server/types.js";
// Typed durations: each public option that is a time takes a Duration (roadmap R11)
export { ms, seconds, minutes, hours, toMs, optionalMs, isDuration } from "./duration.js";
export type { Duration, TimeUnit } from "./duration.js";
// What the face of a call offers the procedure: the questions to the person at the caller, the
// progress, and the text from outside the host (CLI-10, CLI-12)
export {
  createElicit,
  elicitWithPolicy,
  operatorAnswer,
  elicitInput,
  elicitConfirmation,
  NO_ELICITATION_REASON,
} from "./procedures/elicit.js";
export type {
  Elicit,
  ElicitRequest,
  ElicitFormRequest,
  ElicitUrlRequest,
  ElicitMode,
  ElicitAction,
  ElicitResult,
  ElicitOptions,
  ElicitField,
  ElicitFieldBase,
  ElicitTextField,
  ElicitNumberField,
  ElicitBooleanField,
  ElicitChoiceField,
  ElicitChoicesField,
  ElicitValue,
  ElicitationPolicy,
  ConfirmationOptions,
  ConfirmationResult,
} from "./procedures/elicit.js";
export type { ProgressUpdate, ReportProgress } from "./procedures/progress.js";
// The objects with a state of a caller: handles with an owner and an end
export { HandleScope, HandleError, HANDLE_KEYWORD, DEFAULT_MAX_HANDLES, handleSchema, isHandleRef, handleScopeOf, closeValue } from "./procedures/handles.js";
export type { HandleRef, HandleInfo, HandleOpenOptions, HandleScopeOptions, HandleCloseFailure, HandleEndReport } from "./procedures/handles.js";
export { handleModule, handleListProcedure, handleCloseProcedure } from "./procedures/handle-procedures.js";
export type { HandleListInput, HandleListOutput, HandleCloseInput } from "./procedures/handle-procedures.js";
export { toolHintsOf, toolHintOverrideOf, toolHintOverrideRefusal } from "./procedures/hints.js";
export type { ToolHintOverride } from "./procedures/hints.js";
export { untrustedText, untrustedFieldsOf, untrustedTextsOf, markUntrusted, untrustedMarkOf } from "./procedures/untrusted.js";
export type { UntrustedText, UntrustedSource, UntrustedValue } from "./procedures/untrusted.js";
// One manifest type (roadmap R17)
export { MANIFEST_FORMAT, describeProcedure as describeProcedureEntry, describeRegistry, exposedProcedures, hashOf } from "./procedures/manifest.js";
export type { ProcedureEntry, ProcedureManifest, CliDescription, ToolDescription, DescribeOptions, DescribeRegistryOptions } from "./procedures/manifest.js";
// Idempotency of calls (roadmap R1)
export {
  IDEMPOTENCY_KEY_METADATA,
  MAX_IDEMPOTENCY_KEY_LENGTH,
  IdempotencyCache,
  idempotencyKeyOf,
  idempotentIn,
  effectsIn,
  isRepeatable,
  newIdempotencyKey,
} from "./procedures/idempotency.js";
export type { IdempotencyFailureReport, IdempotencyOptions, IdempotencyResults, KeyedRun } from "./procedures/idempotency.js";
export { durableResults } from "./procedures/idempotency-store.js";
export type { IdempotencyStore, IdempotencyStoreOperation, KeptResult } from "./procedures/idempotency-store.js";
export type { ToolHints, CapabilityRefusal, CapabilityRefusalReason, InvocationExplanation, EffectsViolation } from "./procedures/capability.js";
export type { CallPolicy, CallRefusal, HiddenCall } from "./procedures/policy.js";
export { timeoutInterceptor, tracingInterceptor, metricsInterceptor, makesApiSpans } from "./procedures/interceptors.js";
export type {
  TimeoutInterceptorOptions,
  TracingInterceptorOptions,
  InvocationSpan,
  ProcedureMetrics,
  RequestMetrics,
  ChainMetrics,
  MetricsInterceptor,
  MetricsInterceptorOptions,
} from "./procedures/interceptors.js";
// The failure of a stream after its first item, for an interceptor
export { watchFailure } from "./procedures/watch-failure.js";

// The policy of a host (roadmap 2.3): one builder for the MCP server, the server CLI and mark
export { hostPolicy, procedureServerOptions, exposePatterns, surfaceRule } from "./server/host-policy.js";
export type { HostPolicy, HostPolicyOptions, ToolSurface } from "./server/host-policy.js";
// The rules of one face (CLI-43): a narrowing and an expose rule for each call of the face
export { faceRules } from "./server/face-rules.js";
export type { FaceRules, FaceRulesOptions } from "./server/face-rules.js";

// ============================================================================
// Nested Route API - Batch calls with per-call middleware overrides
// ============================================================================
export type {
  Route,
  RouteNode,
  RouteLeaf,
  CallRequest,
  SingleCallRequest,
  CallResponse,
  ProcedureCallResult,
  StreamingCallResponse,
  BatchConfig,
  BatchStrategy,
  StreamConfig,
  MiddlewareOverrides,
  RetryOverride,
  TimeoutOverride,
  CacheOverride,
} from "./client/call-types.js";

export {
  flattenRoute,
  buildResponse,
  createRoute,
  mergeRoutes,
  isBatchRoute,
} from "./client/call-types.js";

export { RouteResolver, createRouteResolver, isValidRoute, getMissingPaths, matchPath } from "./client/route-resolver.js";
export type { ResolvedRoute, RouteResolutionResult, RouteResolutionError } from "./client/route-resolver.js";

export { BatchExecutor, createBatchExecutor, Semaphore, executeWithConcurrency } from "./client/batch-executor.js";
export type { ProcedureExecutor, ExecutionContext, BatchExecutionResult, BatchItem } from "./client/batch-executor.js";

// ============================================================================
// Events System - Pub/sub messaging and streaming coordination
// ============================================================================
export {
  DefaultEventBus as EventBus,
  createEventBus,
  createTypedEventBus,
  getGlobalEventBus,
  withEventBusSignal,
} from "./events/index.js";
export type {
  EventBus as IEventBus,
  TypedEventBus,
  EventHandler,
  EventBusOptions,
  EventFanOutOptions,
  EventListenOptions,
  EventWaitOptions,
  ChannelMap,
} from "./events/index.js";
// The remote events: a peer subscribes to the topics of the bus of another peer (EVENTS.md)
export { EventPublisher, topicMatcher, EVENTS_SUBSCRIBE_PATH, SubscriptionError, remoteEvents, subscribeRemote } from "./events/index.js";
// The live state: keyed values in memory on a topic (LIVE-STATE-2026-11.md)
export { LiveState, liveTopic, liveTopicTarget, liveView, LIVE_SET_PATH, LIVE_SNAPSHOT_PATH, LIVE_LEAVE_PATH, MAX_LIVE_KEY_LENGTH, DEFAULT_LIVE_KEYS, DEFAULT_LIVE_TOPICS, DEFAULT_LIVE_VALUE_BYTES, DEFAULT_LIVE_TOPIC_BYTES, DEFAULT_LIVE_BYTES } from "./events/index.js";
export type {
  AdmitLiveSet,
  AdmitLiveLeave,
  LiveLeaveCall,
  LiveAdmission,
  LiveClient,
  LiveEntry,
  LiveEvent,
  LiveGone,
  LiveGoneReason,
  LiveSetCall,
  LiveSetOptions,
  LiveStateHost,
  LiveStateOptions,
  LiveView,
  LiveViewOptions,
} from "./events/index.js";
export type {
  EventPublisherOptions,
  TopicRule,
  TopicCall,
  RightsChange,
  RightsScope,
  RightsScopes,
  SubscriptionRecheck,
  EventItem,
  RemoteEvent,
  RemoteEventHandler,
  RemoteEventsOptions,
  ResubscribeBackoff,
  SubscribeOptions,
  Subscription,
} from "./events/index.js";

// ============================================================================
// Components (serializable UI descriptors) moved to @procedures/splay, the UI package
// of the ecosystem (roadmap 3.4).
// ============================================================================

// ============================================================================
// Note: The unified middleware system (./middleware) is a foundation used by both
// collections and universal client. Access it directly:
// import { AsyncMiddleware, SyncMiddleware } from "client/middleware"
//
// Note: Universal client middleware is available for explicit import:
// import { createRetryMiddleware } from "client/client"
// import { createCacheMiddleware } from "client/client"
// etc.
// ============================================================================

// ============================================================================
// Schemas: Standard Schema v1, validation and JSON Schema (roadmap 2.1)
// ============================================================================
export {
  validateSchema,
  validateSchemaAsync,
  jsonSchemaOf,
  isStandardSchema,
  builtSchema,
  lazySchema,
  describeIssues,
  workspaceInput,
  WORKSPACE_KEYWORD,
} from "./procedures/index.js";
export type {
  StandardSchemaV1,
  StandardJSONSchemaConverter,
  ProcedureSchema,
  InferSchema,
  SchemaResult,
  JsonSchema,
  JsonSchemaTarget,
  JsonSchemaSource,
  WorkspaceAccess,
} from "./procedures/index.js";
