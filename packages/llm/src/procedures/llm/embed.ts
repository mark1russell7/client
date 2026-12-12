/**
 * llm.embed procedure
 *
 * This procedure gives the embedding vector of each text, from a server of the OpenAI shape. Examples are llama-server
 * of llama.cpp, the OpenAI API and other servers with the route `POST /v1/embeddings`. The procedure sends the texts in batches, at the pace
 * of the host (`polite-crawler/api`). It gives the vectors in the order of the texts, with the model, the count of
 * numbers and the role.
 *
 * Many models want one prefix before a query and a different prefix before a document. The procedure puts the prefix
 * of the model and the role before each text (`DEFAULT_EMBED_PREFIXES`), unless the input gives its own prefix.
 *
 * A request that fails with a retryable error (429, 5xx, no answer) gets new tries, as the other procedures of this
 * package do. The pace of the host also rests after such an answer.
 */

import { propagation } from "@opentelemetry/api";
import { redactSecrets } from "@mark1russell7/text/redact";
import { fetchTransport, isApiError, send, type Answer, type Pace } from "polite-crawler/api";
import { HostScheduler, realClock, type Clock, type PolicyOptions } from "polite-crawler/politeness";
import { DEFAULT_LLM_SETTINGS, DEFAULT_TIMEOUT_MS, openLimits, type CallLimits, type LlmSettings } from "../../anthropic.js";
import { startEmbedRequest } from "../../embed-telemetry.js";
import { DEFAULT_EMBED_PREFIXES, embeddingsExchange, embedPrefix, readEmbeddings, type EmbeddingsBatch, type EmbeddingsRequest } from "../../embeddings.js";
import { LlmError } from "../../errors.js";
import { retriesOf } from "../../request.js";
import { withRetries } from "../../retry.js";
import type { ToolContext } from "../../tools.js";
import type { LlmEmbedInput, LlmEmbedOutput, LlmEmbedPrefixRule, LlmEmbedRole } from "../../types.js";

const PATH = ["llm", "embed"];

/** The default base URL of the embeddings server: llama-server on this computer, on its default port. */
export const DEFAULT_EMBED_BASE_URL = "http://127.0.0.1:8080";

/** The default number of texts in one request. */
export const DEFAULT_EMBED_BATCH = 32;

/** The most texts in one request: the limit of the OpenAI API. */
export const MAX_EMBED_BATCH = 2048;

/** The User-Agent of each request. */
const USER_AGENT = "@procedures/llm";

/** The name of the server in the errors of the pace. */
const SOURCE = "embeddings server";

/**
 * The politeness policy of the default pace. The backoff after a busy answer is the backoff of the module (500 ms to
 * 8 s), not the backoff of a web crawler. A failure stops the host for 1 minute, not 1 hour, because the default server
 * is on this computer and can start again soon.
 */
export const EMBED_POLICY: PolicyOptions = Object.freeze({ backoffBaseMs: 500, backoffCapMs: 8_000, failureStopMs: 60_000, blockedStopMs: 60_000 });

/** What `llm.embed` uses, next to the settings of the module. */
export interface EmbedSettings {
  /** The base URL of the server, with no `/v1`. */
  readonly baseUrl: string;
  /** The environment variable of the key, or undefined for a server with no key. */
  readonly apiKeyEnv: string | undefined;
  /** The model of an input without `model`, or undefined. */
  readonly model: string | undefined;
  /** The prefix rules: the rules of the module, then `DEFAULT_EMBED_PREFIXES`. */
  readonly prefixes: readonly LlmEmbedPrefixRule[];
  /** The shortest time between two requests to the host, in milliseconds. */
  readonly minIntervalMs: number;
  /** This function gives the pace of the requests. */
  readonly pace: () => Pace;
}

/**
 * This function makes a pace for the embeddings requests: one request in progress for each host, and a rest after a
 * busy answer. A test gives a test clock or a policy.
 */
export function createEmbedPace(clock: Clock = realClock, policy: PolicyOptions = EMBED_POLICY): Pace {
  return { scheduler: new HostScheduler(clock, 4), now: () => clock.now(), policy };
}

let processPace: Pace | undefined;

/** This function gives the pace of the process (`createEmbedPace()`). The first call makes it. */
export function embedPace(): Pace {
  processPace ??= createEmbedPace();
  return processPace;
}

/** The embeddings settings of the default module: llama-server on this computer, with no key and no model. */
export const DEFAULT_EMBED_SETTINGS: EmbedSettings = Object.freeze({
  baseUrl: DEFAULT_EMBED_BASE_URL,
  apiKeyEnv: undefined,
  model: undefined,
  prefixes: DEFAULT_EMBED_PREFIXES,
  minIntervalMs: 0,
  pace: embedPace,
});

/** The key of the server, or undefined for a server with no key. A named variable with no value is a `NO_API_KEY`. */
function embedKey(embed: EmbedSettings, settings: LlmSettings): string | undefined {
  if (embed.apiKeyEnv === undefined) return undefined;
  const value = settings.env()[embed.apiKeyEnv];
  if (typeof value !== "string" || value.trim() === "") {
    throw new LlmError("NO_API_KEY", `llm: the environment variable ${embed.apiKeyEnv} has no key for the embeddings server`);
  }
  return value.trim();
}

/** The parts of one batch that do not change between its tries. */
interface Batch {
  readonly request: EmbeddingsRequest;
  readonly role: LlmEmbedRole;
}

/**
 * This function sends one batch at the pace of its host and gives its vectors. It throws `CONNECTION` when the server
 * gives no answer or the pace stopped the host, and the errors of `readEmbeddings`.
 */
async function sendBatch(batch: Batch, settings: LlmSettings, embed: EmbedSettings, limits: CallLimits): Promise<EmbeddingsBatch> {
  const key = embedKey(embed, settings);
  const secrets = key === undefined ? [] : [key];
  const scope = openLimits(limits);
  const plain = embeddingsExchange(embed.baseUrl, batch.request);
  const telemetry = startEmbedRequest({ model: batch.request.model, url: plain.url, encoding: batch.request.encoding, role: batch.role, inputs: batch.request.input.length });
  try {
    const headers: Record<string, string> = key === undefined ? {} : { authorization: `Bearer ${key}` };
    propagation.inject(telemetry.context, headers);
    const exchange = embeddingsExchange(embed.baseUrl, batch.request, headers);
    // The signal of the scope stops the request first. The time limit of the transport is only a guard.
    const transport = fetchTransport({ userAgent: USER_AGENT, timeoutMs: scope.timeoutMs + 1_000, fetch: settings.fetch });
    let answer: Answer;
    try {
      answer = await send(
        embed.pace(),
        transport,
        {
          source: SOURCE,
          host: new URL(exchange.url).host,
          minIntervalMs: embed.minIntervalMs,
          what: `the vectors of ${batch.request.input.length} texts`,
          exchange,
          secrets,
          redact: (text, values) => redactSecrets(text, values, { mark: "[key]" }),
        },
        scope.signal
      );
    } catch (error) {
      if (scope.stopped() === undefined && isApiError(error)) throw new LlmError("CONNECTION", `llm: ${error.message}`, { retryable: true });
      throw error;
    }
    const result = readEmbeddings(answer.reply, batch.request.input.length, secrets);
    telemetry.succeeded({ model: result.model, dims: result.vectors[0]?.length ?? 0, usage: result.usage });
    return result;
  } catch (error) {
    const translated = scope.translate(error);
    telemetry.failed(translated);
    throw translated;
  } finally {
    scope.close();
  }
}

/**
 * Give the embedding vector of each text, from a server of the OpenAI shape
 */
export async function llmEmbed(
  input: LlmEmbedInput,
  ctx?: ToolContext,
  settings: LlmSettings = DEFAULT_LLM_SETTINGS,
  embed: EmbedSettings = DEFAULT_EMBED_SETTINGS
): Promise<LlmEmbedOutput> {
  const role = input.role ?? "document";
  const model = input.model ?? embed.model;
  const prefix = input.prefix ?? embedPrefix(model, role, embed.prefixes);
  const encoding = input.encoding ?? "float";
  const size = input.batchSize ?? DEFAULT_EMBED_BATCH;
  const limits: CallLimits = { path: PATH, ctx, timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS };
  const policy = { backoff: settings.backoff, retries: retriesOf(input.retries, settings) };

  const vectors: number[][] = [];
  let answerModel: string | undefined;
  let promptTokens = 0;
  let totalTokens = 0;
  let batches = 0;
  for (let start = 0; start < input.texts.length; start += size) {
    const texts = input.texts.slice(start, start + size).map((text) => prefix + text);
    const request: EmbeddingsRequest = { input: texts, model, dimensions: input.dimensions, encoding };
    const result = await withRetries(() => sendBatch({ request, role }, settings, embed, limits), policy, limits);
    batches += 1;
    const dims = result.vectors[0]?.length ?? 0;
    const first = vectors[0]?.length;
    if (first !== undefined && dims !== first) throw new LlmError("BAD_RESPONSE", `llm: the embeddings server gave vectors of ${first} and of ${dims} numbers`);
    if (input.dimensions !== undefined && dims !== input.dimensions) {
      throw new LlmError("BAD_RESPONSE", `llm: the embeddings server gave vectors of ${dims} numbers, not of the ${input.dimensions} of the input`);
    }
    vectors.push(...result.vectors);
    answerModel ??= result.model;
    promptTokens += result.usage.promptTokens;
    totalTokens += result.usage.totalTokens;
  }

  // The vectors must name their model: a vector index refuses a query vector of a different model
  const named = model ?? answerModel;
  if (named === undefined) throw new LlmError("BAD_RESPONSE", "llm: the input, the module and the embeddings answer name no model");
  return { model: named, role, dims: vectors[0]?.length ?? 0, prefix, vectors, usage: { promptTokens, totalTokens }, batches };
}
