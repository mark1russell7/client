/**
 * The telemetry of the local models: a span and a duration histogram for each keep, load and run of a model.
 *
 * - The spans and the metrics go through `@opentelemetry/api`. The host registers the providers, for example with `@mark1russell7/otel-ts`.
 *   With no provider, each call is a no-op.
 * - The names of a run follow the semantic conventions of generative AI: the span `{operation} {model}` and the histogram
 *   `gen_ai.client.operation.duration` in seconds.
 * - No attribute holds a text of the input or the output. An error gives `error.type`: the code of the error, or the name of the error.
 */
import { metrics, SpanStatusCode, trace, type Attributes, type Histogram, type MeterProvider, type Span, type SpanKind } from "@opentelemetry/api";
import { errorMessage } from "@mark1russell7/text";
import { LlmError } from "../errors.js";
import { LocalModelError } from "./errors.js";

/** The name of the tracer and of the meter of the local models. */
export const LOCAL_SCOPE = "@procedures/llm";

/** The provider of the runs: llama.cpp, in the WebAssembly build of wllama. */
export const LOCAL_PROVIDER = "llama.cpp";

/** The span of the keep of a model file. */
export const KEEP_SPAN = "llm.model.keep";

/** The span of the load of a model file into llama.cpp. */
export const LOAD_SPAN = "llm.model.load";

/** The histogram of the time to give a kept file: from the store of the device, or from the network with its check. */
export const KEEP_DURATION_METRIC = "llm.model.keep.duration";

/** The histogram of the time to load a model file into llama.cpp. */
export const LOAD_DURATION_METRIC = "llm.model.load.duration";

/** The histogram of the time of each run of a model, from the semantic conventions of generative AI. */
export const OPERATION_DURATION_METRIC = "gen_ai.client.operation.duration";

/** The histogram of the time of each HTTP request to an embeddings server, from the HTTP semantic conventions. */
export const HTTP_DURATION_METRIC = "http.client.request.duration";

/** The histogram of the tokens of each request to an embeddings server, from the semantic conventions of generative AI. */
export const TOKEN_USAGE_METRIC = "gen_ai.client.token.usage";

/** The bucket boundaries of the token histogram, as the semantic conventions advise: the powers of 4 from 1 to 4^13. */
export const TOKEN_BUCKETS: readonly number[] = Array.from({ length: 14 }, (_, power) => 4 ** power);

/**
 * The bucket boundaries of each duration histogram in seconds, as the semantic conventions of generative AI advise: 0.01 s, and then two times
 * the boundary before, up to 81.92 s. The default buckets of the SDK are for milliseconds: they put each run below 5 s in one bucket.
 */
export const DURATION_BUCKETS: readonly number[] = [0.01, 0.02, 0.04, 0.08, 0.16, 0.32, 0.64, 1.28, 2.56, 5.12, 10.24, 20.48, 40.96, 81.92];

/** The span of the exchange of an identity token for an access token of the API. */
export const TOKEN_EXCHANGE_SPAN = "llm.token.exchange";

/** The histogram of the time of an exchange of an identity token, with the read of the identity token. */
export const TOKEN_EXCHANGE_DURATION_METRIC = "llm.token.exchange.duration";

/** The description of each histogram. */
const DESCRIPTIONS: Readonly<Record<string, string>> = {
  [KEEP_DURATION_METRIC]: "The time to give a kept model file, from the device or from the network",
  [LOAD_DURATION_METRIC]: "The time to load a model file into llama.cpp",
  [OPERATION_DURATION_METRIC]: "The time of a run of a local model",
  [HTTP_DURATION_METRIC]: "The time of each HTTP request to an embeddings server",
  [TOKEN_USAGE_METRIC]: "The tokens of the input of each request to an embeddings server",
  [TOKEN_EXCHANGE_DURATION_METRIC]: "The time to exchange an identity token for an access token of the API",
};

/** This function gives the `error.type` of an error: the code of a `LocalModelError` or an `LlmError`, the name of an `Error`, or `_OTHER`. */
export function errorTypeOf(error: unknown): string {
  if (error instanceof LocalModelError || error instanceof LlmError) return error.code;
  return error instanceof Error ? error.name : "_OTHER";
}

/** The histograms of the meter provider of the last record. A new global provider gets new histograms. */
let cache: { provider: MeterProvider; histograms: Map<string, Histogram> } | undefined;

/** This function gives the histogram of a name from the global meter provider. The token histogram counts tokens, and each other histogram has seconds. */
export function histogramOf(name: string): Histogram {
  const provider = metrics.getMeterProvider();
  if (cache?.provider !== provider) cache = { provider, histograms: new Map() };
  let histogram = cache.histograms.get(name);
  if (histogram === undefined) {
    histogram = provider.getMeter(LOCAL_SCOPE).createHistogram(name, {
      unit: name === TOKEN_USAGE_METRIC ? "{token}" : "s",
      description: DESCRIPTIONS[name] ?? name,
      advice: { explicitBucketBoundaries: [...(name === TOKEN_USAGE_METRIC ? TOKEN_BUCKETS : DURATION_BUCKETS)] },
    });
    cache.histograms.set(name, histogram);
  }
  return histogram;
}

/** The span and the histogram of one observed step. */
export interface Observation {
  /** The name of the span. */
  readonly span: string;
  /** The kind of the span. The default is `INTERNAL`. A call of a server is `CLIENT`. */
  readonly kind?: SpanKind;
  /** The attributes of the span and of the point of the histogram. */
  readonly attributes: Attributes;
  /** The name of the histogram of the duration. */
  readonly metric: string;
  /** With true, a failure puts only the type of the error on the span. Use it when the message of an error can quote the input. */
  readonly privateErrors?: boolean;
}

/** A function that adds attributes to the span and to the point of the histogram of a step, for example the source of a file. */
export type Note = (attributes: Attributes) => void;

/**
 * This function runs a step in an active span, and records its duration in the histogram of the observation.
 * A failure sets the status ERROR, `error.type` and the exception event on the span, and `error.type` on the point.
 * Then the error goes to the caller.
 *
 * @param run - The step. `note` adds attributes to the span and to the point. An attribute of many values, for example a count of tokens,
 *   goes only to the span, through `span.setAttributes`.
 */
export async function observed<T>(observation: Observation, run: (note: Note, span: Span) => Promise<T>): Promise<T> {
  const started = performance.now();
  return trace.getTracer(LOCAL_SCOPE).startActiveSpan(observation.span, { attributes: observation.attributes, ...(observation.kind === undefined ? {} : { kind: observation.kind }) }, async (span) => {
    let point: Attributes = { ...observation.attributes };
    const note: Note = (attributes) => {
      span.setAttributes(attributes);
      point = { ...point, ...attributes };
    };
    try {
      return await run(note, span);
    } catch (error) {
      if (observation.privateErrors === true) {
        span.addEvent("exception", { "exception.type": errorTypeOf(error) });
        span.setStatus({ code: SpanStatusCode.ERROR });
      } else {
        span.recordException(error instanceof Error ? error : String(error));
        span.setStatus({ code: SpanStatusCode.ERROR, message: errorMessage(error) });
      }
      note({ "error.type": errorTypeOf(error) });
      throw error;
    } finally {
      span.end();
      histogramOf(observation.metric).record((performance.now() - started) / 1000, point);
    }
  });
}
