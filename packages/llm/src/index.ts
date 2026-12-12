// The root registers nothing: import "<package>/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
export { llmComplete, llmStream, llmStructured, MAX_RETRIES } from "./procedures/llm/index.js";
// The embeddings of texts, from a server of the OpenAI shape
export {
  createEmbedPace,
  DEFAULT_EMBED_BASE_URL,
  DEFAULT_EMBED_BATCH,
  DEFAULT_EMBED_SETTINGS,
  EMBED_POLICY,
  embedPace,
  llmEmbed,
  MAX_EMBED_BATCH,
  type EmbedSettings,
} from "./procedures/llm/index.js";
export {
  decodeFloat32Base64,
  DEFAULT_EMBED_PREFIXES,
  embeddingsError,
  embeddingsExchange,
  embeddingsUrl,
  embedPrefix,
  MAX_EMBEDDINGS_RESPONSE_CHARS,
  prefixRuleProblem,
  readEmbeddings,
  type EmbeddingsBatch,
  type EmbeddingsRequest,
} from "./embeddings.js";
export {
  EMBED_ATTRIBUTES,
  EMBED_DURATION,
  EMBED_DURATION_BUCKETS,
  EMBED_FAILURE_EVENT,
  EMBED_OPERATION,
  EMBED_PROVIDER,
  EMBED_SCOPE,
  EMBED_TOKEN_BUCKETS,
  EMBED_TOKENS,
  embedErrorType,
  startEmbedRequest,
  type EmbedRequestFacts,
  type EmbedRequestResult,
  type EmbedRequestTelemetry,
} from "./embed-telemetry.js";
// The provider (roadmap R46)
export {
  ANTHROPIC_VERSION,
  DEFAULT_API_KEY_ENV,
  DEFAULT_BASE_URL,
  DEFAULT_LLM_SETTINGS,
  DEFAULT_MAX_TOKENS,
  DEFAULT_MODEL,
  DEFAULT_TIMEOUT_MS,
  FALLBACK_BETA,
  type EnvSource,
  type FetchFunction,
  type LlmSettings,
} from "./anthropic.js";
export { LlmError, type LlmErrorCode, type LlmErrorOptions } from "./errors.js";
// The output of llama-bench of llama.cpp, for the speed of a local model
export { type LlamaBenchTest, parseLlamaBench } from "./llama-bench.js";
export { constrainedSchema, parseAnswer, UNSUPPORTED_KEYWORDS } from "./schema.js";
// The retry of a request, the procedure tools
export { DEFAULT_BACKOFF, DEFAULT_REQUEST_RETRIES, MAX_REQUEST_RETRIES, MAX_RETRY_AFTER_MS, retryAfterMs } from "./retry.js";
export { DEFAULT_MAX_ROUNDS, MAX_TOOL_RESULT_CHARS, toolNameOf, type ToolContext } from "./tools.js";
