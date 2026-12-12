/**
 * The procedures of @procedures/llm as data. Importing this file registers nothing.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/llm
 *
 * `llmModule` sends each request to the Anthropic Messages API with the key of the environment
 * variable `ANTHROPIC_API_KEY`. `createLlmModule()` gives the same procedures with another
 * variable, another default model, another base URL, another `fetch`, another number of new
 * tries or another backoff (roadmap R46).
 *
 * `llm.embed` sends the texts to an embeddings server of the OpenAI shape. The default server is
 * llama-server on this computer (`http://127.0.0.1:8080`), with no key. The option `embed` of
 * `createLlmModule()` gives another server, a key variable, a model and prefix rules.
 */

import * as z from "zod";
import { backoffProblems, type Backoff } from "@mark1russell7/service/backoff";
import {
  defineModule,
  registerModules,
  PROCEDURE_REGISTRY,
  createProcedure,
  markDataDriven,
  type AnyProcedure,
  type Effects,
  type ProcedureContext,
  type ProcedureHandler,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client";
import { llmComplete } from "./procedures/llm/complete.js";
import { llmStructured, MAX_RETRIES } from "./procedures/llm/structured.js";
import { llmStream } from "./procedures/llm/stream.js";
import { DEFAULT_EMBED_SETTINGS, MAX_EMBED_BATCH, llmEmbed, type EmbedSettings } from "./procedures/llm/embed.js";
import type { Pace } from "polite-crawler/api";
import { DEFAULT_LLM_SETTINGS, type EnvSource, type FetchFunction, type LlmSettings } from "./anthropic.js";
import { DEFAULT_EMBED_PREFIXES, prefixRuleProblem } from "./embeddings.js";
import { MAX_REQUEST_RETRIES } from "./retry.js";
import type {
  LlmCompleteInput,
  LlmCompleteOutput,
  LlmEmbedInput,
  LlmEmbedOutput,
  LlmEmbedPrefixRule,
  LlmStreamInput,
  LlmStreamOutput,
  LlmStructuredInput,
  LlmStructuredOutput,
} from "./types.js";

// =============================================================================
// Schemas
// =============================================================================

const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:@/-]*$/;

const requestFields = {
  prompt: z.string().min(1).max(4_000_000).describe("The text of the user"),
  system: z.string().max(4_000_000).optional().describe("The system text: the instructions to the model"),
  model: z
    .string()
    .min(1)
    .max(200)
    .regex(MODEL_ID, "A model ID")
    .optional()
    .describe("The model (default: the model of the module, claude-sonnet-5-5)"),
  maxTokens: z.number().int().min(1).max(64_000).optional().describe("The most tokens of the output, with the thinking (default 16000)"),
  temperature: z.number().min(0).max(1).optional().describe("The temperature, 0 to 1. Some models accept only the default"),
  effort: z.enum(["low", "medium", "high", "xhigh", "max"]).optional().describe("The effort of the model (default: the default of the model)"),
  timeoutMs: z.number().int().positive().max(3_600_000).optional().describe("The time limit of each request, in milliseconds (default 600000)"),
  fallback: z.boolean().optional().describe("True: the API runs a declined request again on its fallback model (default: the option of the module, true)"),
};

const usage = z
  .object({
    inputTokens: z.number().int().describe("The tokens of the input that the cache did not have"),
    outputTokens: z.number().int().describe("The tokens of the output, with the thinking"),
    cacheReadInputTokens: z.number().int().describe("The tokens of the input from the cache"),
    cacheCreationInputTokens: z.number().int().describe("The tokens of the input that went into the cache"),
  })
  .describe("The tokens of the call");

const TOOL_NAME = /^[a-zA-Z0-9_-]{1,128}$/;

const tool = z.object({
  name: z.string().regex(TOOL_NAME, "1 to 128 letters, digits, _ and -").describe("The name of the tool"),
  description: z.string().max(100_000).optional().describe("What the tool does and when the model uses it"),
  inputSchema: z.record(z.string(), z.unknown()).describe("The JSON Schema of the input of the tool, with type object"),
  strict: z.boolean().optional().describe("True: the API makes each input agree with the schema (strict tool use)"),
});

const parallel = z.boolean().optional().describe("True: the model uses at most one tool in an answer");

const toolChoice = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("auto"), disableParallelToolUse: parallel }),
    z.object({ type: z.literal("any"), disableParallelToolUse: parallel }),
    z.object({ type: z.literal("tool"), name: z.string().regex(TOOL_NAME).describe("The tool that the model uses"), disableParallelToolUse: parallel }),
    z.object({ type: z.literal("none") }),
  ])
  .describe("How the model uses the tools: auto (default), any, tool or none. Some models refuse any and tool");

const toolFields = {
  tools: z.array(tool).max(128).optional().describe("The tools that the model can use. The output gives each tool_use block"),
  toolChoice: toolChoice.optional(),
  retries: z
    .number()
    .int()
    .min(0)
    .max(MAX_REQUEST_RETRIES)
    .optional()
    .describe("The new tries after a retryable error (429, 529, 5xx, a connection error), 0 to 10 (default: the option of the module, 2)"),
};

const toolUse = z.object({
  id: z.string().describe("The ID of the tool_use block"),
  name: z.string().describe("The name of the tool"),
  input: z.unknown().describe("The input of the call"),
});

const toolCall = z.object({
  id: z.string().describe("The ID of the tool_use block"),
  name: z.string().describe("The name of the tool"),
  procedure: z.string().describe("The key of the procedure"),
  input: z.unknown().describe("The input that the model gave"),
  isError: z.boolean().describe("True when the procedure failed: the model got the error"),
  output: z.unknown().optional().describe("The output of the procedure"),
  error: z.string().optional().describe("The error of the procedure"),
});

/** The fields of procedures as tools, for `llm.complete` and `llm.stream`. */
const procedureFields = {
  procedures: z
    .array(z.string().regex(/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/, "A procedure key, for example weather.current"))
    .max(64)
    .optional()
    .describe("The procedures that the model can use as tools: the procedure calls them and sends the results back"),
  maxRounds: z.number().int().min(1).max(64).optional().describe("The most requests to the model in one call, 1 to 64 (default 8)"),
};

const LlmCompleteInputSchema = z.object({ ...requestFields, ...toolFields, ...procedureFields });

const LlmCompleteOutputSchema = z.object({
  text: z.string().describe("The text of the last answer"),
  model: z.string().describe("The model that answered"),
  stopReason: z.string().describe("Why the model stopped: end_turn, max_tokens, stop_sequence, tool_use or another reason"),
  usage,
  toolUses: z.array(toolUse).describe("The tool_use blocks of the last answer that no procedure ran"),
  toolCalls: z.array(toolCall).describe("The calls of the procedure tools, in their sequence"),
  rounds: z.number().int().describe("The number of requests to the model"),
  roundLimit: z.boolean().describe("True when maxRounds stopped the loop before the model stopped"),
});

const LlmStructuredInputSchema = z.object({
  ...requestFields,
  schema: z.record(z.string(), z.unknown()).describe("The JSON Schema of the value"),
  constrained: z.boolean().optional().describe("True (default): the API constrains the output to the schema. False: the system text gives the schema"),
  retries: z.number().int().min(0).max(MAX_RETRIES).optional().describe("The new tries after an answer that is not valid, 0 to 2 (default 2)"),
  requestRetries: toolFields.retries,
});

const LlmStructuredOutputSchema = z.object({
  value: z.unknown().describe("The value: the schema accepts it"),
  model: z.string().describe("The model that gave the value"),
  attempts: z.number().int().describe("The number of calls to the model"),
  usage,
  unchecked: z.array(z.string()).describe("The keywords of the schema that the check does not examine fully"),
});

const LlmStreamInputSchema = z.object({ ...requestFields, ...toolFields, ...procedureFields });

const index = z.number().int().describe("The index of the content block");

const round = z.number().int().describe("The number of the request whose answer asked for the tool");

const LlmStreamOutputSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("start"), id: z.string().describe("The ID of the message"), model: z.string().describe("The model that answers"), usage }),
    z.object({ type: z.literal("text"), index, text: z.string().describe("The new text") }),
    z.object({
      type: z.literal("tool_use"),
      index,
      id: z.string().describe("The ID of the tool_use block"),
      name: z.string().describe("The name of the tool"),
      input: z.unknown().describe("The input of the call, or null when its JSON is not complete"),
      partialJson: z.string().optional().describe("The JSON text of an input that does not parse"),
    }),
    z.object({
      type: z.literal("tool_call"),
      round,
      id: z.string().describe("The ID of the tool_use block"),
      name: z.string().describe("The name of the tool"),
      procedure: z.string().describe("The key of the procedure"),
      input: z.unknown().describe("The input that the model gave"),
    }),
    toolCall.extend({ type: z.literal("tool_result"), round }),
    z.object({
      type: z.literal("stop"),
      model: z.string().describe("The model of the last answer"),
      stopReason: z.string().describe("Why the model stopped in the last answer"),
      usage: usage.describe("The tokens of all the requests, added together"),
      text: z.string().describe("The text of all the answers: all the text deltas, joined"),
      toolUses: z.array(toolUse).describe("The tool_use blocks of the last answer that no procedure ran"),
      toolCalls: z.array(toolCall).optional().describe("The calls of the procedure tools, in their sequence. Only with procedures"),
      rounds: z.number().int().optional().describe("The number of requests to the model. Only with procedures"),
      roundLimit: z.boolean().optional().describe("True when maxRounds stopped the loop before the model stopped. Only with procedures"),
    }),
  ])
  .describe("One item of the stream: start, text, tool_use, tool_call, tool_result or stop");

const LlmEmbedInputSchema = z.object({
  texts: z.array(z.string().min(1).max(1_000_000)).min(1).max(100_000).describe("The texts, in order. Split a long text first"),
  role: z.enum(["query", "document"]).optional().describe("The role of the texts: query or document (default document). It selects the prefix"),
  model: z.string().min(1).max(200).regex(MODEL_ID, "A model ID").optional().describe("The model (default: the embedding model of the module)"),
  prefix: z.string().max(1_000).optional().describe("The text before each text. It replaces the prefix of the model and the role"),
  dimensions: z.number().int().min(1).max(65_536).optional().describe("The count of numbers of each vector, for a model that can give shorter vectors"),
  batchSize: z.number().int().min(1).max(MAX_EMBED_BATCH).optional().describe("The most texts in one request, 1 to 2048 (default 32)"),
  encoding: z.enum(["float", "base64"]).optional().describe("The form of the numbers in the answer of the server (default float)"),
  timeoutMs: requestFields.timeoutMs,
  retries: toolFields.retries,
});

const LlmEmbedOutputSchema = z.object({
  model: z.string().describe("The model of the vectors"),
  role: z.enum(["query", "document"]).describe("The role of the texts"),
  dims: z.number().int().describe("The count of numbers of each vector"),
  prefix: z.string().describe("The text before each text, or an empty text"),
  vectors: z.array(z.array(z.number())).describe("One vector for each text, in the order of the texts"),
  usage: z
    .object({
      promptTokens: z.number().int().describe("The tokens of the texts, with the prefixes"),
      totalTokens: z.number().int().describe("All the tokens that the server counted"),
    })
    .describe("The tokens of the call"),
  batches: z.number().int().describe("The number of requests to the server"),
});

// =============================================================================
// Procedures
// =============================================================================

/**
 * The effects of each procedure: it sends data to a system outside the host and gets an answer.
 * A call costs money and can change the state of an account, so it declares a write. It deletes
 * nothing and a second call is a new call. The procedure tools of `llm.complete` and `llm.stream`
 * are nested calls: the admission of the host examines each one.
 */
const SENDS_TO_MODEL: Effects = Object.freeze({ reads: Object.freeze(["network"]), writes: Object.freeze(["network"]), destructive: false, idempotent: false });

/**
 * The effects of `llm.embed`: it sends the texts to a server outside the host. A call can cost
 * money, so it declares a write. The same texts give the same vectors, so it is idempotent.
 */
const SENDS_TO_EMBEDDER: Effects = Object.freeze({ reads: Object.freeze(["network"]), writes: Object.freeze(["network"]), destructive: false, idempotent: true });

/** The four procedures, with handlers that use the settings. */
function llmProcedures(settings: LlmSettings, embed: EmbedSettings): AnyProcedure[] {
  const llmCompleteProcedure = createProcedure()
    .path(["llm", "complete"])
    .input(LlmCompleteInputSchema)
    .output(LlmCompleteOutputSchema)
    .meta({
      description: "Send a prompt to a language model and give the text and the usage. The model can use tools and procedures",
      tags: ["llm", "anthropic", "tools"],
      args: ["prompt"],
      shorts: { model: "m", system: "s" },
      output: "json",
      effects: SENDS_TO_MODEL,
    })
    .handler(async (input: LlmCompleteInput, ctx: ProcedureContext): Promise<LlmCompleteOutput> => llmComplete(input, ctx, settings))
    .build();
  // The input names the procedures that the model can call, so the procedure is data-driven: the
  // host examines each nested call with its capability, and permits only the procedures that it
  // exposes. It is not "runs-refs": the refs of its input still run before the call.
  markDataDriven(llmCompleteProcedure);

  const llmStructuredProcedure = createProcedure()
    .path(["llm", "structured"])
    .input(LlmStructuredInputSchema)
    .output(LlmStructuredOutputSchema)
    .meta({
      description: "Send a prompt and a JSON Schema to a language model and give a value that the schema accepts",
      tags: ["llm", "anthropic", "json-schema"],
      args: ["prompt"],
      shorts: { model: "m", system: "s" },
      output: "json",
      effects: SENDS_TO_MODEL,
    })
    .handler(async (input: LlmStructuredInput, ctx: ProcedureContext): Promise<LlmStructuredOutput> => llmStructured(input, ctx, settings))
    .build();

  const llmStreamProcedure = createProcedure()
    .path(["llm", "stream"])
    .input(LlmStreamInputSchema)
    .output(LlmStreamOutputSchema)
    .meta({
      description: "Send a prompt to a language model and stream the events of the answer. The model can use tools and procedures",
      tags: ["llm", "anthropic", "stream", "tools"],
      args: ["prompt"],
      shorts: { model: "m", system: "s" },
      output: "json",
      streaming: true,
      // The stream ends with the answer: maxTokens and timeoutMs limit it (roadmap R15)
      stream: { unbounded: false },
      effects: SENDS_TO_MODEL,
    })
    .handler(((input: LlmStreamInput, ctx: ProcedureContext) => llmStream(input, ctx, settings)) as ProcedureHandler<LlmStreamInput, LlmStreamOutput>)
    .build();
  // The same rule as for llm.complete: the input names the procedures that the model can call
  markDataDriven(llmStreamProcedure);

  const llmEmbedProcedure = createProcedure()
    .path(["llm", "embed"])
    .input(LlmEmbedInputSchema)
    .output(LlmEmbedOutputSchema)
    .meta({
      description: "Give the embedding vector of each text from a server of the OpenAI shape, with the model, the count of numbers and the role",
      tags: ["llm", "embeddings", "openai", "llama-server"],
      shorts: { model: "m", role: "r" },
      output: "json",
      effects: SENDS_TO_EMBEDDER,
    })
    .handler(async (input: LlmEmbedInput, ctx: ProcedureContext): Promise<LlmEmbedOutput> => llmEmbed(input, ctx, settings, embed))
    .build();

  return [llmCompleteProcedure, llmStructuredProcedure, llmStreamProcedure, llmEmbedProcedure];
}

/**
 * The module of this package, for `createRegistry()`: its procedures as data. Each call reads the
 * key from `ANTHROPIC_API_KEY`. Importing this file registers nothing.
 */
export const llmModule: ProcedureModule = defineModule("@procedures/llm", llmProcedures(DEFAULT_LLM_SETTINGS, DEFAULT_EMBED_SETTINGS));

export default llmModule;

/** The options of the embeddings server of `createLlmModule()`. */
export interface LlmEmbedModuleOptions {
  /** The base URL of the server, with no `/v1`. The default is `http://127.0.0.1:8080`, the port of llama-server. */
  readonly baseUrl?: string | undefined;
  /** The environment variable of the key, for example `OPENAI_API_KEY`. The default is no key. */
  readonly apiKeyEnv?: string | undefined;
  /** The model of an input without `model`. The default is no model: the request has no model field. */
  readonly model?: string | undefined;
  /** More prefix rules. They come before `DEFAULT_EMBED_PREFIXES`. */
  readonly prefixes?: readonly LlmEmbedPrefixRule[] | undefined;
  /** The shortest time between two requests to the server, in milliseconds. The default is 0. */
  readonly minIntervalMs?: number | undefined;
  /** The pace of the requests. The default is the pace of the process. A test gives its own pace. */
  readonly pace?: Pace | undefined;
}

/** The options of `createLlmModule()`. */
export interface LlmModuleOptions {
  /** The environment variable of the API key. The default is `ANTHROPIC_API_KEY`. */
  readonly apiKeyEnv?: string | undefined;
  /** The model of an input without `model`. The default is `claude-sonnet-5-5`. */
  readonly defaultModel?: string | undefined;
  /** The base URL of the API. The default is `https://api.anthropic.com`. */
  readonly baseUrl?: string | undefined;
  /** The default of the `fallback` input. The default is true. */
  readonly fallback?: boolean | undefined;
  /** The `fetch` of the requests. The default is the global `fetch`. A test gives a fake one. */
  readonly fetch?: FetchFunction | undefined;
  /** The variables: a record, or a function that gives them at each call. The default is `process.env`. */
  readonly env?: EnvSource | (() => EnvSource) | undefined;
  /** The default number of new tries after a retryable error: 0 to 10. The default is 2. */
  readonly retries?: number | undefined;
  /** The backoff before a new try, in milliseconds. The default starts at 500 and stops at 8000. */
  readonly backoff?: Backoff | undefined;
  /** The embeddings server of `llm.embed`. */
  readonly embed?: LlmEmbedModuleOptions | undefined;
}

/** This function gives the embeddings settings of the options. A bad option throws. */
function embedSettings(options: LlmEmbedModuleOptions | undefined): EmbedSettings {
  if (options === undefined) return DEFAULT_EMBED_SETTINGS;
  const baseUrl = options.baseUrl ?? DEFAULT_EMBED_SETTINGS.baseUrl;
  if (!/^https?:\/\//.test(baseUrl)) throw new TypeError("createLlmModule: embed.baseUrl must be an http or https URL");
  const apiKeyEnv = options.apiKeyEnv;
  if (apiKeyEnv !== undefined && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(apiKeyEnv)) {
    throw new TypeError(`createLlmModule: embed.apiKeyEnv must be the name of a variable, not ${JSON.stringify(apiKeyEnv)}`);
  }
  const model = options.model;
  if (model !== undefined && (model.length > 200 || !MODEL_ID.test(model))) throw new TypeError(`createLlmModule: embed.model is not a model ID: ${JSON.stringify(model)}`);
  const rules = options.prefixes ?? [];
  for (const rule of rules) {
    const problem = prefixRuleProblem(rule);
    if (problem !== undefined) throw new TypeError(`createLlmModule: embed.prefixes: ${problem}`);
  }
  const minIntervalMs = options.minIntervalMs ?? DEFAULT_EMBED_SETTINGS.minIntervalMs;
  if (!Number.isFinite(minIntervalMs) || minIntervalMs < 0) throw new TypeError("createLlmModule: embed.minIntervalMs must be a number of 0 or more");
  const pace = options.pace;
  return Object.freeze({
    baseUrl,
    apiKeyEnv,
    model,
    prefixes: Object.freeze([...rules, ...DEFAULT_EMBED_PREFIXES]),
    minIntervalMs,
    pace: pace === undefined ? DEFAULT_EMBED_SETTINGS.pace : () => pace,
  });
}

/**
 * This function gives the module of this package with other settings. Without options, it gives
 * `llmModule`. A host gives it to `createRegistry()` before its bundles, so it replaces the
 * `llmModule` of a bundle (the first module of a name counts). A bad option throws here.
 *
 * ```ts
 * createRegistry(createLlmModule({ apiKeyEnv: "WORK_ANTHROPIC_KEY", defaultModel: "claude-haiku-5-5" }));
 * ```
 */
export function createLlmModule(options: LlmModuleOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return llmModule;
  const apiKeyEnv = options.apiKeyEnv ?? DEFAULT_LLM_SETTINGS.apiKeyEnv;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(apiKeyEnv)) throw new TypeError(`createLlmModule: apiKeyEnv must be the name of a variable, not ${JSON.stringify(apiKeyEnv)}`);
  const baseUrl = options.baseUrl ?? DEFAULT_LLM_SETTINGS.baseUrl;
  if (!/^https?:\/\//.test(baseUrl)) throw new TypeError("createLlmModule: baseUrl must be an http or https URL");
  const retries = options.retries ?? DEFAULT_LLM_SETTINGS.retries;
  if (!Number.isInteger(retries) || retries < 0 || retries > MAX_REQUEST_RETRIES) {
    throw new TypeError(`createLlmModule: retries must be a whole number from 0 to ${MAX_REQUEST_RETRIES}`);
  }
  const backoff = options.backoff ?? DEFAULT_LLM_SETTINGS.backoff;
  const problems = backoffProblems(backoff);
  if (problems.length > 0) throw new TypeError(`createLlmModule: the backoff is not valid: ${problems.join("; ")}`);
  const env = options.env;
  const settings: LlmSettings = {
    apiKeyEnv,
    env: env === undefined ? DEFAULT_LLM_SETTINGS.env : typeof env === "function" ? env : () => env,
    fetch: options.fetch ?? DEFAULT_LLM_SETTINGS.fetch,
    baseUrl,
    defaultModel: options.defaultModel ?? DEFAULT_LLM_SETTINGS.defaultModel,
    fallback: options.fallback ?? DEFAULT_LLM_SETTINGS.fallback,
    retries,
    backoff,
  };
  return defineModule("@procedures/llm", llmProcedures(settings, embedSettings(options.embed)));
}

/**
 * This function registers the procedures of @procedures/llm in a registry. The default is the
 * global registry. The options are the options of `createLlmModule()`.
 */
export function registerLlmProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY, options: LlmModuleOptions = {}): void {
  registerModules(registry, [createLlmModule(options)]);
}
