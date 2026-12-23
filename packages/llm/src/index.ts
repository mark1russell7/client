// The root registers nothing: import "<package>/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
export { llmComplete, llmStream, llmStructured, MAX_RETRIES } from "./procedures/llm/index.js";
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
  type LlmCredential,
  type LlmSettings,
} from "./anthropic.js";
export { LlmError, type LlmErrorCode, type LlmErrorOptions } from "./errors.js";
// The output of llama-bench of llama.cpp, for the speed of a local model
export { type LlamaBenchTest, parseLlamaBench } from "./llama-bench.js";
// The local models: their records and the rule of their download. The entry "/browser" keeps the files and runs the models
export { ANSWER_MODEL, LOCAL_MODELS, SEARCH_MODEL, localModel, type FetchRule, type KeptFile, type LocalModel, type LocalModelRole } from "./local/models.js";
export {
  AUTO_FETCH_MAX_BYTES,
  METERED_TYPES,
  fetchStep,
  megabytes,
  metered,
  needsTap,
  offline,
  type ConnectionFacts,
  type FetchState,
  type FetchStep,
  type FetchStepKind,
} from "./local/fetch-step.js";
export { LocalModelError, type LocalModelErrorCode } from "./local/errors.js";
export { constrainedSchema, parseAnswer, UNSUPPORTED_KEYWORDS } from "./schema.js";
// The vectors of texts
export { DEFAULT_EMBEDDINGS_BASE_URL, DEFAULT_EMBEDDINGS_KEY_ENV, DEFAULT_EMBEDDINGS_MODEL, type EmbeddingOptions, type LlmEmbedInput, type LlmEmbedOutput } from "./embeddings.js";
export { DEFAULT_EMBED_PREFIXES, embedPrefix, type LlmEmbedPrefixRule, type LlmEmbedRole } from "./embed-prefixes.js";
export { createEmbedPace, EMBED_POLICY } from "./embed-pace.js";
// The retry of a request, the procedure tools
export { DEFAULT_BACKOFF, DEFAULT_REQUEST_RETRIES, MAX_REQUEST_RETRIES, MAX_RETRY_AFTER_MS, retryAfterMs } from "./retry.js";
export { DEFAULT_MAX_ROUNDS, MAX_TOOL_RESULT_CHARS, toolNameOf, type ToolContext } from "./tools.js";
