/**
 * The runs of a local model with wllama, the WebAssembly build of llama.cpp: a vector for each text, and an answer to messages.
 *
 * - The host gives the class `Wllama` of `@wllama/wllama` and the URL of its WebAssembly file. Thus this package has no dependency on wllama,
 *   and the code of wllama loads only when the host loads a model.
 * - Each load gives a span `llm.model.load` and a point of `llm.model.load.duration`. Each run gives a span `{operation} {model}`
 *   and a point of `gen_ai.client.operation.duration`. The counts of tokens go only to the span.
 * - The run keeps each layer on the CPU (`n_gpu_layers: 0`). The browser runs one thread when the page is not cross-origin isolated.
 */
import type { Attributes } from "@opentelemetry/api";
import { LocalModelError } from "./errors.js";
import { ANSWER_MODEL, SEARCH_MODEL, type LocalModel } from "./models.js";
import { LOAD_DURATION_METRIC, LOAD_SPAN, LOCAL_PROVIDER, OPERATION_DURATION_METRIC, observed } from "./telemetry.js";

/** The parameters of a load that this package gives to wllama. */
export interface WllamaLoadParams {
  readonly n_ctx?: number;
  readonly n_gpu_layers?: number;
  readonly embeddings?: boolean;
  readonly pooling_type?: "mean" | "cls" | "last" | "none";
}

/** A message of a chat. */
export interface ChatMessage {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

/** The part of a wllama engine that this package uses. The class `Wllama` of `@wllama/wllama` 3.x has it. */
export interface WllamaEngine {
  loadModel(blobs: Blob[], params?: WllamaLoadParams): Promise<void>;
  getModelMetadata(): { readonly hparams: { readonly nLayer: number } };
  createEmbedding(options: { input: string[]; embd_normalize?: number }): Promise<{ readonly data: readonly { readonly embedding: readonly number[] | string }[] }>;
  createChatCompletion(options: { messages: ChatMessage[]; max_tokens?: number; temperature?: number; stream?: false }): Promise<{
    readonly choices: readonly { readonly message: { readonly content?: string | null | undefined } }[];
    readonly usage?: { readonly prompt_tokens: number; readonly completion_tokens: number } | undefined;
  }>;
  exit(): Promise<void>;
}

/** The class `Wllama` of `@wllama/wllama`, or a fake in a test. */
export type WllamaClass = new (paths: { default: string }, config?: { suppressNativeLog?: boolean }) => WllamaEngine;

/** The facts of a load: the class of wllama and the URL of its WebAssembly file, from `workerWasm`. */
export interface WllamaHost {
  readonly Wllama: WllamaClass;
  readonly wasm: string;
}

/**
 * This function gives the full URL of the WebAssembly file of wllama for its worker.
 * The worker gets the file with a fetch. A site with `connect-src 'self'` refuses a blob URL or a data URL there.
 * Then wllama hangs and gives no error. Thus the function accepts only an http or https URL of the origin of the page.
 *
 * @throws LocalModelError `WASM_URL` when the URL is not of the origin of the page.
 */
export function workerWasm(url: string, page: string): string {
  const full = new URL(url, page);
  if (!/^https?:$/u.test(full.protocol) || full.origin !== new URL(page).origin) {
    throw new LocalModelError("WASM_URL", `The worker of wllama cannot get ${full.protocol} files: the file must come from the site.`);
  }
  return full.href;
}

/** The attributes of a model in each span and each point. */
function modelAttributes(model: LocalModel, operation?: string): Attributes {
  const attributes: Attributes = { "gen_ai.provider.name": LOCAL_PROVIDER, "gen_ai.request.model": model.id };
  return operation === undefined ? attributes : { "gen_ai.operation.name": operation, ...attributes };
}

/**
 * This function loads a model file into a new engine.
 *
 * @throws LocalModelError `LOAD` when llama.cpp refuses the file. wllama 3.13 resolves `loadModel` then, so a model with no layers tells the failure.
 */
async function loadEngine(model: LocalModel, file: Blob, host: WllamaHost, params: WllamaLoadParams): Promise<WllamaEngine> {
  return observed({ span: LOAD_SPAN, metric: LOAD_DURATION_METRIC, attributes: modelAttributes(model) }, async () => {
    const engine = new host.Wllama({ default: host.wasm }, { suppressNativeLog: true });
    let refused: unknown;
    try {
      await engine.loadModel([file], params);
      if (engine.getModelMetadata().hparams.nLayer > 0) return engine;
    } catch (error) {
      refused = error;
    }
    await engine.exit().catch(() => undefined);
    throw new LocalModelError("LOAD", `llama.cpp refused the model file ${model.file}.`, { cause: refused });
  });
}

/** A run of an embeddings model: one vector for each text, in the order of the texts. */
export type Embed = (texts: readonly string[]) => Promise<number[][]>;

/** A loaded embeddings model. */
export interface LocalEmbedder {
  readonly model: LocalModel;
  readonly embed: Embed;
  /** This function stops the engine and frees its memory. */
  readonly exit: () => Promise<void>;
}

/**
 * This function loads an embeddings model, and gives its run. Each vector has the length 1 (`embd_normalize: 2`), so a dot product is the cosine.
 *
 * @throws LocalModelError `LOAD` when llama.cpp refuses the file. A run throws `BAD_OUTPUT` when a vector has the wrong form.
 */
export async function loadEmbedder(file: Blob, host: WllamaHost, model: LocalModel = SEARCH_MODEL): Promise<LocalEmbedder> {
  const engine = await loadEngine(model, file, host, { n_ctx: model.context, embeddings: true, pooling_type: "mean", n_gpu_layers: 0 });
  const embed: Embed = async (texts) => {
    if (texts.length === 0) return [];
    return observed(
      { span: `embeddings ${model.id}`, metric: OPERATION_DURATION_METRIC, attributes: modelAttributes(model, "embeddings") },
      async (_note, span) => {
        const reply = await engine.createEmbedding({ input: [...texts], embd_normalize: 2 });
        if (reply.data.length !== texts.length) throw new LocalModelError("BAD_OUTPUT", `The model gave ${reply.data.length} vectors for ${texts.length} texts.`);
        const vectors = reply.data.map((item) => {
          if (typeof item.embedding === "string") throw new LocalModelError("BAD_OUTPUT", "The model gave a vector as text.");
          if (model.dims !== undefined && item.embedding.length !== model.dims) {
            throw new LocalModelError("BAD_OUTPUT", `The model gave a vector of ${item.embedding.length} numbers, not ${model.dims}.`);
          }
          return [...item.embedding];
        });
        const dims = vectors.reduce((most, vector) => Math.max(most, vector.length), 0);
        span.setAttributes({ "gen_ai.embeddings.dimension.count": dims, "llm.embeddings.input.count": texts.length });
        return vectors;
      },
    );
  };
  return { model, embed, exit: () => engine.exit() };
}

/** The largest count of tokens of an answer, when the call gives no other count. */
export const ANSWER_TOKENS = 256;

/** The options of a chat run. */
export interface ChatOptions {
  /** The largest count of tokens of the answer. The default is `ANSWER_TOKENS`. */
  readonly maxTokens?: number | undefined;
}

/** A run of a chat model: the text of the answer to the messages. */
export type Chat = (messages: readonly ChatMessage[], options?: ChatOptions) => Promise<string>;

/** A loaded chat model. */
export interface LocalChat {
  readonly model: LocalModel;
  readonly chat: Chat;
  /** This function stops the engine and frees its memory. */
  readonly exit: () => Promise<void>;
}

/**
 * This function loads a chat model, and gives its run. The temperature is 0, so the same messages give the same answer.
 *
 * @throws LocalModelError `LOAD` when llama.cpp refuses the file.
 */
export async function loadChat(file: Blob, host: WllamaHost, model: LocalModel = ANSWER_MODEL): Promise<LocalChat> {
  const engine = await loadEngine(model, file, host, { n_ctx: model.context, n_gpu_layers: 0 });
  const chat: Chat = async (messages, options = {}) => {
    const maxTokens = options.maxTokens ?? ANSWER_TOKENS;
    return observed(
      {
        span: `chat ${model.id}`,
        metric: OPERATION_DURATION_METRIC,
        attributes: modelAttributes(model, "chat"),
      },
      async (_note, span) => {
        span.setAttributes({ "gen_ai.request.max_tokens": maxTokens, "gen_ai.request.temperature": 0 });
        const reply = await engine.createChatCompletion({ messages: [...messages], max_tokens: maxTokens, temperature: 0 });
        if (reply.usage !== undefined) {
          span.setAttributes({ "gen_ai.usage.input_tokens": reply.usage.prompt_tokens, "gen_ai.usage.output_tokens": reply.usage.completion_tokens });
        }
        const content = reply.choices[0]?.message.content;
        return typeof content === "string" ? content : "";
      },
    );
  };
  return { model, chat, exit: () => engine.exit() };
}
