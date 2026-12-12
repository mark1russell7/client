/**
 * The entry `/browser` of `@procedures/llm`: local language models on the device of the reader, with no server.
 *
 * - The records of the models: the search model (25.0 MB, no tap) and the answer model (491.4 MB, only after a tap).
 * - The rule of the download: `fetchStep` gives the next step of a model file from the facts of the connection.
 *   No model file comes on mobile data or with the save-data wish.
 * - The kept files: the device gets a file one time from the folder of the site, checks its size and its SHA-256, and keeps it.
 * - The runs with wllama, the WebAssembly build of llama.cpp: a vector for each text, and an answer to messages.
 *   The host gives the class of wllama, so the code of wllama loads only for a model.
 * - Each keep, load and run gives a span and a duration histogram through `@opentelemetry/api`.
 *
 * The entry has no Node built-in and needs no DOM types.
 */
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
export {
  fileOf,
  keepStream,
  keptFile,
  memoryStore,
  modelStep,
  modelUrl,
  modelsFolder,
  type FileCheck,
  type FileFetch,
  type FileStore,
  type KeptFileOptions,
  type Sink,
} from "./local/keep.js";
export {
  connectionOf,
  hasFileStore,
  originStore,
  pageNavigator,
  pageStore,
  pageWindow,
  watchConnection,
  type ConnectionLike,
  type DirectoryLike,
  type FileHandleLike,
  type NavigatorLike,
  type StorageLike,
  type WindowLike,
  type WritableLike,
} from "./local/store.js";
export {
  ANSWER_TOKENS,
  loadChat,
  loadEmbedder,
  workerWasm,
  type Chat,
  type ChatMessage,
  type ChatOptions,
  type Embed,
  type LocalChat,
  type LocalEmbedder,
  type WllamaClass,
  type WllamaEngine,
  type WllamaHost,
  type WllamaLoadParams,
} from "./local/wllama.js";
export {
  KEEP_DURATION_METRIC,
  KEEP_SPAN,
  LOAD_DURATION_METRIC,
  LOAD_SPAN,
  LOCAL_PROVIDER,
  LOCAL_SCOPE,
  OPERATION_DURATION_METRIC,
} from "./local/telemetry.js";
