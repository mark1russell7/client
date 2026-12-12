/**
 * The embeddings API of the OpenAI shape (`POST /v1/embeddings`), as pure functions. The OpenAI API, llama-server of
 * llama.cpp and many other servers give this route.
 *
 * - `embeddingsExchange` builds the request as an `Exchange` of `polite-crawler/api`. It sends nothing.
 * - `readEmbeddings` reads the reply into vectors in the order of the texts, or throws an `LlmError`.
 * - `embedPrefix` gives the text before each text, from the model and the role.
 *
 * No function here reads the environment or a clock, so a test gives each input.
 */

import type { Exchange, Reply } from "polite-crawler/api";
import { redactSecrets } from "@mark1russell7/text/redact";
import { LlmError } from "./errors.js";
import { retryAfterMs } from "./retry.js";
import type { LlmEmbedEncoding, LlmEmbedPrefixRule, LlmEmbedRole, LlmEmbedUsage } from "./types.js";

/** The query prefix of the models that want an instruction before a query. */
const SEARCH_INSTRUCTION = "Represent this sentence for searching relevant passages: ";

/**
 * The prefix rules of known models, from their model cards. A rule of the module comes before these rules. A model
 * with no rule gets no prefix.
 */
export const DEFAULT_EMBED_PREFIXES: readonly LlmEmbedPrefixRule[] = Object.freeze([
  Object.freeze({ model: "nomic-embed-text", query: "search_query: ", document: "search_document: " }),
  // E5 v1 and v2. The instruct models and e5-mistral want an instruction of the task instead.
  Object.freeze({ model: "^(?!.*(instruct|mistral)).*\\be5-(small|base|large)", query: "query: ", document: "passage: " }),
  Object.freeze({ model: "bge-(small|base|large)-en-v1\\.5", query: SEARCH_INSTRUCTION, document: "" }),
  Object.freeze({ model: "mxbai-embed-large", query: SEARCH_INSTRUCTION, document: "" }),
]);

/** The largest answer that `readEmbeddings` reads, in characters. */
export const MAX_EMBEDDINGS_RESPONSE_CHARS: number = 256 * 1024 * 1024;

/** The request of one batch. */
export interface EmbeddingsRequest {
  /** The texts, each with its prefix. */
  readonly input: readonly string[];
  readonly model?: string | undefined;
  readonly dimensions?: number | undefined;
  readonly encoding: LlmEmbedEncoding;
}

/** The vectors of one batch, in the order of its texts. */
export interface EmbeddingsBatch {
  readonly vectors: number[][];
  /** The model that the server names in its answer, or undefined. */
  readonly model: string | undefined;
  readonly usage: LlmEmbedUsage;
}

/**
 * This function gives the URL of the embeddings route of a base URL. It removes each slash at the end of the base URL
 * with a loop, so a long base URL takes linear time.
 */
export function embeddingsUrl(baseUrl: string): string {
  let end = baseUrl.length;
  while (end > 0 && baseUrl[end - 1] === "/") end--;
  return `${baseUrl.slice(0, end)}/v1/embeddings`;
}

/**
 * This function gives the request of one batch as an exchange. The names of `headers` become lowercase. The body has
 * the fields of the OpenAI shape: `input`, `model`, `dimensions` and `encoding_format`.
 *
 * @param baseUrl - The base URL of the server, with no `/v1`.
 * @param request - The texts and the options of the batch.
 * @param headers - More headers, for example `authorization` and `traceparent`.
 */
export function embeddingsExchange(baseUrl: string, request: EmbeddingsRequest, headers: Readonly<Record<string, string>> = {}): Exchange {
  const all: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  for (const [name, value] of Object.entries(headers)) all[name.toLowerCase()] = value;
  const body: Record<string, unknown> = { input: [...request.input] };
  if (request.model !== undefined) body["model"] = request.model;
  if (request.dimensions !== undefined) body["dimensions"] = request.dimensions;
  body["encoding_format"] = request.encoding;
  return { method: "POST", url: embeddingsUrl(baseUrl), headers: all, body: JSON.stringify(body) };
}

/**
 * This function gives the text before each text. It is the query or the document text of the first rule that matches
 * the model ID, with no difference between upper and lower case. A model that no rule matches, and no model, give an empty text.
 */
export function embedPrefix(model: string | undefined, role: LlmEmbedRole, rules: readonly LlmEmbedPrefixRule[]): string {
  if (model === undefined) return "";
  for (const rule of rules) {
    if (new RegExp(rule.model, "i").test(model)) return role === "query" ? rule.query : rule.document;
  }
  return "";
}

/** This function gives the problem of a prefix rule, or undefined for a valid rule. */
export function prefixRuleProblem(rule: LlmEmbedPrefixRule): string | undefined {
  if (typeof rule.model !== "string" || rule.model === "") return "the model pattern is not a text";
  if (typeof rule.query !== "string" || typeof rule.document !== "string") return `the prefixes of ${rule.model} are not texts`;
  try {
    new RegExp(rule.model, "i");
  } catch {
    return `the model pattern ${JSON.stringify(rule.model)} is not a regular expression`;
  }
  return undefined;
}

/**
 * This function reads the float32 values of a vector in base64, in little-endian order. It throws `BAD_RESPONSE` for
 * text that is not base64 and for a length that is not a multiple of 4 bytes. A value that is not finite also gives
 * `BAD_RESPONSE`.
 */
export function decodeFloat32Base64(text: string): number[] {
  let binary: string;
  try {
    binary = atob(text);
  } catch {
    throw new LlmError("BAD_RESPONSE", "llm: a vector of the embeddings answer is not base64");
  }
  if (binary.length % 4 !== 0) throw new LlmError("BAD_RESPONSE", `llm: a vector of the embeddings answer has ${binary.length} bytes, not a multiple of 4`);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const values: number[] = new Array<number>(binary.length / 4);
  for (let i = 0; i < values.length; i++) {
    const value = view.getFloat32(i * 4, true);
    if (!Number.isFinite(value)) throw new LlmError("BAD_RESPONSE", "llm: a vector of the embeddings answer has a value that is not finite");
    values[i] = value;
  }
  return values;
}

/** True for a status that the same request can pass later: 408, 409, 429 and 5xx. */
function retryableStatus(status: number): boolean {
  return status === 408 || status === 409 || status === 429 || status >= 500;
}

/**
 * This function gives the error of a reply with an error status. The message has the message of the server, with no
 * secret. The error is retryable for 408, 409, 429 and 5xx, with the wait of `retry-after-ms` or `retry-after`.
 */
export function embeddingsError(reply: Reply, secrets: readonly string[] = []): LlmError {
  const { status } = reply;
  let detail = reply.body.slice(0, 500);
  try {
    const error = (JSON.parse(reply.body) as { error?: { type?: unknown; message?: unknown } | string }).error;
    if (typeof error === "string") detail = error;
    else if (error && typeof error.message === "string") detail = `${typeof error.type === "string" ? `${error.type}: ` : ""}${error.message}`;
  } catch {
    // The text of the reply stays the detail
  }
  const safe = redactSecrets(detail.slice(0, 500), secrets, { mark: "[key]" });
  const headers = { get: (name: string): string | null => reply.headers[name] ?? null };
  return new LlmError("API_ERROR", `llm: the embeddings server answered ${status}: ${safe}`, { status, retryable: retryableStatus(status), retryAfterMs: retryAfterMs(headers) });
}

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0);

/** This function gives the numbers of one vector of the answer: a list of numbers, or float32 values in base64. */
function vectorOf(raw: unknown, index: number): number[] {
  if (typeof raw === "string") return decodeFloat32Base64(raw);
  if (!Array.isArray(raw)) throw new LlmError("BAD_RESPONSE", `llm: the embedding of text ${index} is not a list of numbers or base64 text`);
  for (const value of raw) {
    if (typeof value !== "number" || !Number.isFinite(value)) throw new LlmError("BAD_RESPONSE", `llm: the embedding of text ${index} has a value that is not a finite number`);
  }
  return raw as number[];
}

/**
 * This function reads the reply of one batch of `expected` texts. It puts the vectors in the order of the `index` of
 * each item, so the order of the items in the answer does not count.
 *
 * @throws LlmError `API_ERROR` for a status that is not 2xx.
 * @throws LlmError `BAD_RESPONSE` for an answer that is not JSON, and for a count or an index that does not agree with
 * the texts. A vector that is not numbers, and two vectors with different counts of numbers, also give it.
 */
export function readEmbeddings(reply: Reply, expected: number, secrets: readonly string[] = []): EmbeddingsBatch {
  if (reply.status < 200 || reply.status > 299) throw embeddingsError(reply, secrets);
  if (reply.body.length > MAX_EMBEDDINGS_RESPONSE_CHARS) throw new LlmError("BAD_RESPONSE", `llm: the embeddings answer is larger than ${MAX_EMBEDDINGS_RESPONSE_CHARS} characters`);
  let body: unknown;
  try {
    body = JSON.parse(reply.body);
  } catch {
    throw new LlmError("BAD_RESPONSE", "llm: the embeddings answer is not JSON");
  }
  const record = body !== null && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : undefined;
  const data = record?.["data"];
  if (record === undefined || !Array.isArray(data)) throw new LlmError("BAD_RESPONSE", "llm: the embeddings answer has no data list");
  if (data.length !== expected) throw new LlmError("BAD_RESPONSE", `llm: the embeddings answer has ${data.length} vectors for ${expected} texts`);
  const vectors: number[][] = new Array<number[]>(expected);
  let dims: number | undefined;
  for (const item of data as unknown[]) {
    const entry = item !== null && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const index = entry["index"];
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= expected) {
      throw new LlmError("BAD_RESPONSE", `llm: an item of the embeddings answer has the index ${JSON.stringify(index) ?? "undefined"}, not 0 to ${expected - 1}`);
    }
    if (vectors[index] !== undefined) throw new LlmError("BAD_RESPONSE", `llm: two items of the embeddings answer have the index ${index}`);
    const vector = vectorOf(entry["embedding"], index);
    if (vector.length === 0) throw new LlmError("BAD_RESPONSE", `llm: the embedding of text ${index} is empty`);
    if (dims !== undefined && vector.length !== dims) throw new LlmError("BAD_RESPONSE", `llm: the embeddings answer has vectors of ${dims} and of ${vector.length} numbers`);
    dims = vector.length;
    vectors[index] = vector;
  }
  const usage = record["usage"] !== null && typeof record["usage"] === "object" ? (record["usage"] as Record<string, unknown>) : {};
  const promptTokens = count(usage["prompt_tokens"]);
  return {
    vectors,
    model: typeof record["model"] === "string" && record["model"] !== "" ? record["model"] : undefined,
    usage: { promptTokens, totalTokens: Math.max(count(usage["total_tokens"]), promptTokens) },
  };
}
