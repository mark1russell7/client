/**
 * Universal Client System
 *
 * Protocol-agnostic RPC client with middleware composition.
 * Works with HTTP, gRPC, WebSocket, and local transports.
 */

// Core Client
export { Client } from "./client.js";

// The module of a running peer over HTTP (d40-tool-surface)
export { peerModule } from "./peer-module.js";
export type { PeerAddress, PeerModuleOptions } from "./peer-module.js";

// Universal Error System
export type { ErrorMetadata, ErrorRegistry, ErrorContext, RichError } from "./errors/index.js";
export { ErrorSeverity, ErrorCategory } from "./errors/index.js";
export {
  ERROR_REGISTRY,
  getErrorMetadata,
  isKnownError,
  isKnownErrorCode,
  createError,
  createErrorFromHTTPStatus,
  createErrorFromException,
  formatError,
} from "./errors/index.js";

// Transport Adapters
export { HttpTransport, defaultUrlPattern, restfulHttpMethodStrategy, postOnlyStrategy } from "../adapters/http/client/index.js";
export type { HttpTransportOptions, HttpBatchOptions, UrlStrategy, HttpMethodStrategy } from "../adapters/http/client/index.js";

export { LocalTransport } from "../adapters/local/client/index.js";
export type { LocalTransportOptions, Handler } from "../adapters/local/client/index.js";

export { WebSocketTransport } from "../adapters/websocket/client/index.js";
export type { WebSocketTransportOptions, WebSocketClass } from "../adapters/websocket/client/index.js";
// WebSocketState is a runtime enum — export as a value (not type-only) so consumers can compare
// transport.getState() === WebSocketState.CONNECTED. See documentation/BUGS-2026-07.md (L1).
export { WebSocketState } from "../adapters/websocket/client/index.js";

export { MockTransport, mockBuilder } from "../adapters/mock/client/index.js";
export type {
  MockTransportOptions,
  MockResponse,
  ResponseMatcher,
  CallHistoryEntry,
} from "../adapters/mock/client//index.js";

// Middleware
export { createRetryMiddleware } from "./middleware/retry.js";
// The delivery of a failed try: it did not leave, or its outcome is indeterminate (roadmap R1)
export { DELIVERY_METADATA_KEY, deliveryOf, isNotSentError } from "./middleware/items.js";
export type { Delivery } from "./middleware/items.js";
export type { RetryOptions } from "./middleware/retry.js";

export { createCacheMiddleware, invalidateCache } from "./middleware/cache.js";
export type { CacheOptions, CacheStats } from "./middleware/cache.js";

export {
  createTimeoutMiddleware,
  createOverallTimeoutMiddleware,
  createCombinedTimeoutMiddleware,
} from "./middleware/timeout.js";
export type { TimeoutOptions } from "./middleware/timeout.js";
// Typed durations (roadmap R11)
export { ms, seconds, minutes, hours, toMs, isDuration } from "../duration.js";
export type { Duration } from "../duration.js";
// The resilience preset and the deadline of a call (roadmap R10)
export { resilience } from "./middleware/resilience.js";
export type { ResilienceOptions, ResilienceContext } from "./middleware/resilience.js";
export {
  TIMEOUT_METADATA_KEY,
  DEADLINE_METADATA_KEY,
  deadlineOf,
  narrowDeadline,
  restoreDeadline,
  absorbTimeout,
  writeRemainingTime,
} from "./deadline.js";

export { createPaginationMiddleware, paginateAll } from "./middleware/pagination.js";
export type { PaginationOptions } from "./middleware/pagination.js";
export { createCircuitBreakerMiddleware, CircuitBreakerError } from "./middleware/circuit-breaker.js";
export type { CircuitBreakerOptions, CircuitBreakerStats, CircuitState } from "./middleware/circuit-breaker.js";

export { createRateLimitMiddleware, createPerServiceRateLimiter, RateLimitError } from "./middleware/rate-limit.js";
export type { RateLimitOptions, RateLimitStats } from "./middleware/rate-limit.js";

export {
  createAuthMiddleware,
  createBearerAuthMiddleware,
  createApiKeyAuthMiddleware,
} from "./middleware/auth.js";
export type { AuthOptions } from "./middleware/auth.js";

export {
  createTracingMiddleware,
  createSimpleTracingMiddleware,
  extractTracingInfo,
} from "./middleware/tracing.js";
export type { TracingOptions } from "./middleware/tracing.js";

// Zod Validation Middleware
export { createZodMiddleware, ValidationError, methodToKey, keyToMethod } from "./validation/index.js";
export type {
  ZodMiddlewareOptions,
  ValidationMode,
  ZodLike,
  ZodErrorLike,
  SchemaDefinition,
  ValidationPhase,
  ZodValidationContext,
} from "./validation/index.js";

// Context System
export { mergeContext, normalizeCallOptions, isCallOptions } from "./context.js";
export type { CallOptions, ClientContextInput, MiddlewareContextFields, SchemaOverride } from "./context.js";

// Core Types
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
} from "./types.js";

export { ClientError } from "./types.js";

// Typed Caller
export { createTypedCaller } from "./typed.js";
export type {
  TypedCaller,
  BaseCaller,
  ProcedureDef,
  ProcedureNamespace,
  ProcedurePaths,
  PathInput,
  PathOutput,
  MergeProcedures,
} from "./typed.js";