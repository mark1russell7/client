/**
 * The telemetry of each request of `llm.embed`, with the names of the semantic conventions of OpenTelemetry for
 * generative AI. With no SDK in the process, the API of OpenTelemetry does nothing.
 *
 * - A span of kind `CLIENT` for each request, with the name `embeddings {model}`.
 * - A point of the histogram `gen_ai.client.operation.duration` for each request. The points with `error.type` give
 *   the errors.
 * - A point of the histogram `gen_ai.client.token.usage` with the tokens of the input of each request.
 * - A log record of severity ERROR for each failed request, in the context of its span.
 *
 * No span, point or record holds a text, a vector, a key or the query of the URL.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Context, type Histogram, type MeterProvider } from "@opentelemetry/api";
import { LlmError } from "./errors.js";
import type { LlmEmbedEncoding, LlmEmbedRole, LlmEmbedUsage } from "./types.js";

/** The name of the tracer, the meter and the logger of `llm.embed`. */
export const EMBED_SCOPE = "@procedures/llm";

/**
 * The names of the attributes. The `gen_ai.*`, `server.*` and `error.type` names are the names of the semantic
 * conventions. The conventions have no name for the role and the count of the texts, so these two are names of this
 * package. They are only on the span.
 */
export const EMBED_ATTRIBUTES = {
  operation: "gen_ai.operation.name",
  provider: "gen_ai.provider.name",
  requestModel: "gen_ai.request.model",
  responseModel: "gen_ai.response.model",
  encodingFormats: "gen_ai.request.encoding_formats",
  dimensionCount: "gen_ai.embeddings.dimension.count",
  inputTokens: "gen_ai.usage.input_tokens",
  tokenType: "gen_ai.token.type",
  serverAddress: "server.address",
  serverPort: "server.port",
  errorType: "error.type",
  role: "procedure.llm.embed.role",
  inputs: "procedure.llm.embed.inputs",
} as const;

/** The value of `gen_ai.operation.name` for an embeddings request. */
export const EMBED_OPERATION = "embeddings";

/** The value of `gen_ai.provider.name`: the format of the API. A server of the OpenAI shape gets this value also. */
export const EMBED_PROVIDER = "openai";

/** The name of the histogram of the durations of the requests, in seconds. */
export const EMBED_DURATION = "gen_ai.client.operation.duration";

/** The name of the histogram of the tokens of the requests. */
export const EMBED_TOKENS = "gen_ai.client.token.usage";

/** The event name of the log record of a failed request. */
export const EMBED_FAILURE_EVENT = "procedure.llm.embed.failure";

/** The bucket boundaries of the durations, in seconds, as the semantic conventions advise. */
export const EMBED_DURATION_BUCKETS: readonly number[] = [0.01, 0.02, 0.04, 0.08, 0.16, 0.32, 0.64, 1.28, 2.56, 5.12, 10.24, 20.48, 40.96, 81.92];

/** The bucket boundaries of the tokens, as the semantic conventions advise. */
export const EMBED_TOKEN_BUCKETS: readonly number[] = [1, 4, 16, 64, 256, 1024, 4096, 16384, 65536, 262144, 1048576, 4194304, 16777216, 67108864];

/** The value of `error.type` for an error with no status, no code and no class name. */
const OTHER_ERROR_TYPE = "_OTHER";

interface Instruments {
  readonly duration: Histogram;
  readonly tokens: Histogram;
}

/** The histograms of each meter provider. A test or a host can replace the global provider. */
const instruments = new WeakMap<MeterProvider, Instruments>();

/** This function gives the histograms from the global meter provider. */
function histograms(): Instruments {
  const provider = metrics.getMeterProvider();
  let found = instruments.get(provider);
  if (found === undefined) {
    const meter = provider.getMeter(EMBED_SCOPE);
    found = {
      duration: meter.createHistogram(EMBED_DURATION, {
        unit: "s",
        description: "The duration of each request to a generative AI server. The count gives the rate, and the points with error.type give the errors.",
        advice: { explicitBucketBoundaries: [...EMBED_DURATION_BUCKETS] },
      }),
      tokens: meter.createHistogram(EMBED_TOKENS, {
        unit: "{token}",
        description: "The tokens of each request to a generative AI server.",
        advice: { explicitBucketBoundaries: [...EMBED_TOKEN_BUCKETS] },
      }),
    };
    instruments.set(provider, found);
  }
  return found;
}

/**
 * This function gives the value of `error.type` of an error. It is the HTTP status of an `API_ERROR`. Else it is the
 * code of the error, else the name of its class, else `_OTHER`.
 */
export function embedErrorType(error: unknown): string {
  if (error instanceof LlmError && error.status !== undefined) return String(error.status);
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string" && code !== "") return code;
  if (error instanceof Error && error.name !== "") return error.name;
  return OTHER_ERROR_TYPE;
}

/** What the telemetry of a request knows before the request goes out. */
export interface EmbedRequestFacts {
  /** The model of the request, or undefined when the request has no model field. */
  readonly model: string | undefined;
  /** The URL of the route. Only its host name and its port go into the telemetry. */
  readonly url: string;
  readonly encoding: LlmEmbedEncoding;
  readonly role: LlmEmbedRole;
  /** The count of the texts of the request. */
  readonly inputs: number;
}

/** What the telemetry of a request records after a success. */
export interface EmbedRequestResult {
  readonly model: string | undefined;
  readonly dims: number;
  readonly usage: LlmEmbedUsage;
}

/** The telemetry of one request. */
export interface EmbedRequestTelemetry {
  /** The context of the span of the request. The trace headers of the request come from it. */
  readonly context: Context;
  /** This method ends the telemetry of a request that gave vectors. */
  succeeded(result: EmbedRequestResult): void;
  /** This method ends the telemetry of a request that failed. */
  failed(error: unknown): void;
}

/** The host name and the port of a URL, as the conventions name them. */
function serverOf(url: string): { address: string; port: number } | undefined {
  try {
    const parsed = new URL(url);
    const address = parsed.hostname.startsWith("[") ? parsed.hostname.slice(1, -1) : parsed.hostname;
    const port = parsed.port !== "" ? Number(parsed.port) : parsed.protocol === "https:" ? 443 : 80;
    return { address, port };
  } catch {
    return undefined;
  }
}

/**
 * This function starts the telemetry of one request in the active context. The caller sends the request with the
 * trace headers of `context`, then calls `succeeded()` or `failed()`. A second end does nothing.
 */
export function startEmbedRequest(facts: EmbedRequestFacts): EmbedRequestTelemetry {
  const parent = context.active();
  const common: Attributes = { [EMBED_ATTRIBUTES.operation]: EMBED_OPERATION, [EMBED_ATTRIBUTES.provider]: EMBED_PROVIDER };
  if (facts.model !== undefined) common[EMBED_ATTRIBUTES.requestModel] = facts.model;
  const server = serverOf(facts.url);
  if (server !== undefined) {
    common[EMBED_ATTRIBUTES.serverAddress] = server.address;
    common[EMBED_ATTRIBUTES.serverPort] = server.port;
  }
  const name = facts.model === undefined ? EMBED_OPERATION : `${EMBED_OPERATION} ${facts.model}`;
  const span = trace.getTracer(EMBED_SCOPE).startSpan(
    name,
    {
      kind: SpanKind.CLIENT,
      attributes: { ...common, [EMBED_ATTRIBUTES.encodingFormats]: [facts.encoding], [EMBED_ATTRIBUTES.role]: facts.role, [EMBED_ATTRIBUTES.inputs]: facts.inputs },
    },
    parent
  );
  const active = trace.setSpan(parent, span);
  const start = performance.now();
  let ended = false;

  const finish = (): { seconds: number; point: Attributes } => {
    ended = true;
    return { seconds: (performance.now() - start) / 1000, point: { ...common } };
  };

  return {
    context: active,
    succeeded(result) {
      if (ended) return;
      const { seconds, point } = finish();
      if (result.model !== undefined) {
        point[EMBED_ATTRIBUTES.responseModel] = result.model;
        span.setAttribute(EMBED_ATTRIBUTES.responseModel, result.model);
      }
      span.setAttribute(EMBED_ATTRIBUTES.dimensionCount, result.dims);
      span.setAttribute(EMBED_ATTRIBUTES.inputTokens, result.usage.promptTokens);
      span.end();
      const { duration, tokens } = histograms();
      duration.record(seconds, point);
      if (result.usage.promptTokens > 0) tokens.record(result.usage.promptTokens, { ...point, [EMBED_ATTRIBUTES.tokenType]: "input" });
    },
    failed(error) {
      if (ended) return;
      const { seconds, point } = finish();
      const errorType = embedErrorType(error);
      point[EMBED_ATTRIBUTES.errorType] = errorType;
      span.setAttribute(EMBED_ATTRIBUTES.errorType, errorType);
      // The status has no message: the text of a failure can hold a part of the input
      span.setStatus({ code: SpanStatusCode.ERROR });
      logs.getLogger(EMBED_SCOPE).emit({
        eventName: EMBED_FAILURE_EVENT,
        severityNumber: SeverityNumber.ERROR,
        severityText: "ERROR",
        body: `${name} failed: ${errorType}`,
        attributes: { ...point, ...(error instanceof LlmError ? { "procedure.llm.error.code": error.code, "procedure.llm.error.retryable": error.retryable } : {}) },
        context: active,
      });
      span.end();
      histograms().duration.record(seconds, point);
    },
  };
}
