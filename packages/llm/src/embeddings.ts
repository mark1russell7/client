/**
 * `llm.embed`: one vector for each text, from the embeddings route of an OpenAI-shape API
 * (`POST /v1/embeddings`). The OpenAI API and `llama-server` have this route.
 *
 * The texts go in batches, one request for each batch. A request has the time limit, the stop and
 * the new tries of the other requests of the package. The key comes from an environment variable
 * of the module. An input cannot give a key.
 *
 * The key of the OpenAI API never goes to a different server: a module with another base URL sends
 * no key, unless it names a variable for it.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { SpanKind } from "@opentelemetry/api";
import type { ProcedureContext } from "@procedures/client";
import { apiError, apiKey, DEFAULT_TIMEOUT_MS, openScope, readText, routeUrl, safeMessage, type CallLimits, type LlmSettings } from "./anthropic.js";
import { LlmError } from "./errors.js";
import { observed, OPERATION_DURATION_METRIC } from "./local/telemetry.js";
import { withRetries } from "./retry.js";

/** The default server of `llm.embed`. */
export const DEFAULT_EMBEDDINGS_BASE_URL = "https://api.openai.com";
/** The default variable of the key of the default server. */
export const DEFAULT_EMBEDDINGS_KEY_ENV = "OPENAI_API_KEY";
/** The default model of the default server. */
export const DEFAULT_EMBEDDINGS_MODEL = "text-embedding-3-small";
/** The most texts of one call. */
export const MAX_TEXTS = 4096;
/** The most texts of one request. The OpenAI API takes no more. */
export const MAX_BATCH = 2048;
/** The default number of texts of one request. */
const DEFAULT_BATCH = 64;

/** The server of `llm.embed`, as a host gives it to the module. */
export interface EmbeddingOptions {
  /** The base URL of the server. The default is `https://api.openai.com`. */
  readonly baseUrl?: string | undefined;
  /** The variable of the key. With the default server, the default is `OPENAI_API_KEY`. With another server, the default is no key. */
  readonly apiKeyEnv?: string | undefined;
  /** The model of an input without `model`. */
  readonly model?: string | undefined;
}

/** The checked server of `llm.embed`. */
export interface EmbeddingSettings {
  readonly baseUrl: string;
  readonly apiKeyEnv: string | undefined;
  readonly model: string | undefined;
}

/** This function gives the settings of the options. A bad option throws here. */
export function embeddingSettings(options: EmbeddingOptions = {}): EmbeddingSettings {
  const baseUrl = options.baseUrl ?? DEFAULT_EMBEDDINGS_BASE_URL;
  if (!/^https?:\/\//.test(baseUrl)) throw new TypeError("createLlmModule: embeddings.baseUrl must be an http or https URL");
  const isDefault = baseUrl === DEFAULT_EMBEDDINGS_BASE_URL;
  const apiKeyEnv = options.apiKeyEnv ?? (isDefault ? DEFAULT_EMBEDDINGS_KEY_ENV : undefined);
  if (apiKeyEnv !== undefined && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(apiKeyEnv)) {
    throw new TypeError(`createLlmModule: embeddings.apiKeyEnv must be the name of a variable, not ${JSON.stringify(apiKeyEnv)}`);
  }
  return { baseUrl, apiKeyEnv, model: options.model ?? (isDefault ? DEFAULT_EMBEDDINGS_MODEL : undefined) };
}

/** The input of `llm.embed`. */
export interface LlmEmbedInput {
  readonly texts: readonly string[];
  readonly role: "query" | "document";
  readonly prefix?: string | undefined;
  readonly model?: string | undefined;
  readonly dimensions?: number | undefined;
  readonly batchSize?: number | undefined;
  readonly timeoutMs?: number | undefined;
  readonly retries?: number | undefined;
}

/** The output of `llm.embed`. */
export interface LlmEmbedOutput {
  readonly model: string;
  readonly role: "query" | "document";
  readonly dimensions: number;
  readonly vectors: number[][];
  readonly inputTokens: number;
  readonly requests: number;
}

/** The answer of one request: the vectors in the sequence of its texts. */
export interface EmbeddingBatch {
  readonly model: string | undefined;
  readonly vectors: number[][];
  readonly inputTokens: number;
}

const bad = (reason: string): LlmError => new LlmError("BAD_RESPONSE", `llm: the answer of the embeddings API ${reason}`);

/**
 * This function reads the answer of one request. It puts each vector at the `index` of its item.
 *
 * @throws LlmError with the code `BAD_RESPONSE` when the answer is not one vector for each of `count` texts.
 */
export function readEmbeddings(text: string, count: number): EmbeddingBatch {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw bad("is not JSON");
  }
  if (!isRecord(body) || !Array.isArray(body["data"])) throw bad("has no list data");
  const data = body["data"] as unknown[];
  if (data.length !== count) throw bad(`has ${data.length} vectors for ${count} texts`);
  const vectors: number[][] = new Array<number[]>(count);
  for (const item of data) {
    const index = isRecord(item) ? item["index"] : undefined;
    const vector = isRecord(item) ? item["embedding"] : undefined;
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= count || vectors[index] !== undefined) throw bad("has a bad index");
    if (!Array.isArray(vector) || vector.length === 0 || !vector.every((value) => typeof value === "number" && Number.isFinite(value))) {
      throw bad("has a vector that is not a list of numbers");
    }
    vectors[index] = vector as number[];
  }
  const usage = isRecord(body["usage"]) ? body["usage"] : {};
  const tokens = usage["prompt_tokens"];
  return {
    model: typeof body["model"] === "string" && body["model"] !== "" ? body["model"] : undefined,
    vectors,
    inputTokens: typeof tokens === "number" && Number.isInteger(tokens) && tokens >= 0 ? tokens : 0,
  };
}

/** This function sends one batch one time, and gives the checked answer. */
async function sendBatch(body: object, count: number, key: string, settings: LlmSettings, url: string, limits: CallLimits): Promise<EmbeddingBatch> {
  const scope = openScope(settings, limits, key);
  try {
    const headers: Record<string, string> = { "content-type": "application/json", ...(key === "" ? {} : { authorization: `Bearer ${key}` }) };
    let response: Response;
    try {
      response = await settings.fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: scope.signal });
    } catch (error) {
      if (scope.stopped() !== undefined) throw error;
      throw new LlmError("CONNECTION", `llm: the connection to the embeddings API failed: ${safeMessage(error, key)}`, { retryable: true });
    }
    const text = await readText(response);
    if (!response.ok) throw apiError(response, text, key);
    return readEmbeddings(text, count);
  } catch (error) {
    throw scope.translate(error);
  } finally {
    scope.close();
  }
}

/**
 * This function gives one vector for each text of the input. It sends one request for each batch,
 * in sequence.
 *
 * @throws LlmError when the key is absent, a request fails or an answer does not fit its batch.
 */
export async function llmEmbed(
  input: LlmEmbedInput,
  ctx: Pick<ProcedureContext, "signal" | "capability"> | undefined,
  settings: LlmSettings,
  server: EmbeddingSettings,
): Promise<LlmEmbedOutput> {
  const model = input.model ?? server.model;
  if (model === undefined) throw new LlmError("NO_MODEL", "llm.embed: give a model: the module has no embeddings model for this server");
  const key = server.apiKeyEnv === undefined ? "" : apiKey({ ...settings, apiKeyEnv: server.apiKeyEnv });
  const url = routeUrl(server.baseUrl, "/v1/embeddings");
  const limits: CallLimits = { path: ["llm", "embed"], ctx, timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS };
  const policy = { backoff: settings.backoff, retries: input.retries ?? settings.retries };
  const size = input.batchSize ?? DEFAULT_BATCH;
  const texts = input.prefix === undefined ? input.texts : input.texts.map((text) => `${input.prefix}${text}`);

  const attributes = {
    "gen_ai.operation.name": "embeddings",
    "gen_ai.provider.name": server.baseUrl === DEFAULT_EMBEDDINGS_BASE_URL ? "openai" : "_OTHER",
    "gen_ai.request.model": model,
    "server.address": new URL(url).hostname,
  };
  return observed({ span: `embeddings ${model}`, kind: SpanKind.CLIENT, metric: OPERATION_DURATION_METRIC, attributes }, async (_note, span) => {
    const vectors: number[][] = [];
    let answered: string | undefined;
    let inputTokens = 0;
    let requests = 0;
    for (let start = 0; start < texts.length; start += size) {
      const batch = texts.slice(start, start + size);
      const body = { model, input: batch, encoding_format: "float", ...(input.dimensions === undefined ? {} : { dimensions: input.dimensions }) };
      const answer = await withRetries(() => sendBatch(body, batch.length, key, settings, url, limits), policy, limits);
      for (const vector of answer.vectors) {
        if (vector.length !== (vectors[0] ?? vector).length) throw bad("has vectors of different lengths");
        vectors.push(vector);
      }
      answered ??= answer.model;
      inputTokens += answer.inputTokens;
      requests += 1;
    }
    const dimensions = vectors[0]?.length ?? 0;
    span.setAttributes({ "gen_ai.embeddings.dimension.count": dimensions, "gen_ai.usage.input_tokens": inputTokens });
    return { model: answered ?? model, role: input.role, dimensions, vectors, inputTokens, requests };
  });
}
