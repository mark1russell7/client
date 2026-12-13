/**
 * The compression of the JSON answers of `procedureHandler` (HTTP content coding, RFC 9110).
 *
 * A JSON answer of `minBytes` or more goes compressed with `br` or `gzip` when the `Accept-Encoding`
 * header of the request accepts one of them. The answer then has `Content-Encoding`, the length of
 * the compressed body in `Content-Length`, and `Vary: Accept-Encoding`. An NDJSON stream does not
 * go through this module: each line must arrive at once.
 *
 * This module loads no Node module, as the handler (CLI-3). A `Compressor` does the work: the
 * Node entry gives the compressor of `node:zlib` (`zlib-compressor.ts`), and another runtime
 * gives its own compressor.
 *
 * Each JSON answer of `minBytes` or more records its compression ratio (the bytes on the wire
 * divided by the bytes of the JSON) in the histogram `procedure.http.response.compression_ratio`,
 * with its coding: `br`, `gzip` or `identity`. The histogram uses the global meter provider of
 * `@opentelemetry/api`, so it records nothing until a program registers an SDK.
 */

import { metrics, type Attributes, type Histogram, type MeterProvider } from "@opentelemetry/api";
import { TRACER_NAME } from "../../../tracing/otel.js";

/** A content coding that the handler can send. */
export type ContentCoding = "br" | "gzip";

/**
 * A compressor of the bodies of the JSON answers. The compression must not stop the event loop
 * for a large body: the compressor of `node:zlib` operates on the thread pool of libuv.
 */
export interface Compressor {
  /** The codings that the compressor can make. */
  readonly codings: readonly ContentCoding[];
  /** This function gives the body in a coding of `codings`. */
  compress(body: Uint8Array, coding: ContentCoding): Promise<Uint8Array>;
}

/** The options of the compression of the JSON answers. */
export interface CompressionOptions {
  /**
   * The smallest JSON body, in bytes, that goes compressed. A smaller body goes as it is: below
   * this size, the gain is less than the cost.
   * @default 1024
   */
  readonly minBytes?: number | undefined;
  /**
   * The codings that the handler can send, in the order of preference of the server. The request
   * chooses with its q values. When two codings have the same q value, the first one wins.
   * @default the codings of the compressor: ["br", "gzip"] for `node:zlib`
   */
  readonly codings?: readonly ContentCoding[] | undefined;
  /**
   * The compressor. `procedureHandler` of `@procedures/client/node` gives `zlibCompressor()` by
   * default (Brotli quality 4, gzip level 6).
   */
  readonly compressor?: Compressor | undefined;
}

/** The compression settings with their defaults. */
export interface CompressionPolicy {
  readonly minBytes: number;
  readonly codings: readonly ContentCoding[];
  readonly compressor: Compressor;
}

/** The smallest JSON body that goes compressed by default, in bytes. */
export const COMPRESSION_MIN_BYTES = 1024;

/** The name of the histogram of the compression ratio of the JSON answers. */
export const COMPRESSION_RATIO_METRIC = "procedure.http.response.compression_ratio";

/** The attribute of the coding of an answer in the histogram: `br`, `gzip` or `identity`. */
export const CONTENT_CODING_ATTRIBUTE = "procedure.http.response.content_coding";

const CODINGS: readonly ContentCoding[] = ["br", "gzip"];

/**
 * This function gives the compression policy of the option `compression`, or undefined when the
 * compression is off. `fallback` is the compressor of the runtime. With no compressor, the default
 * is off, and an explicit option throws a `TypeError`. A value that is not valid throws a
 * `RangeError` at once, not at the first answer.
 */
export function compressionPolicyOf(option: boolean | CompressionOptions | undefined, fallback?: Compressor): CompressionPolicy | undefined {
  if (option === false) return undefined;
  const given: CompressionOptions = option === true || option === undefined ? {} : option;
  const compressor = given.compressor ?? fallback;
  if (compressor === undefined) {
    if (option === undefined) return undefined;
    throw new TypeError("The option compression needs a compressor: give compression.compressor, or use procedureHandler of @procedures/client/node");
  }
  if (typeof compressor.compress !== "function" || !Array.isArray(compressor.codings)) {
    throw new TypeError("The compressor must have a list of codings and a compress function");
  }
  const minBytes = given.minBytes ?? COMPRESSION_MIN_BYTES;
  if (typeof minBytes !== "number" || !Number.isFinite(minBytes) || minBytes < 0) {
    throw new RangeError(`The compression option minBytes must be a number of 0 or more, not ${String(minBytes)}`);
  }
  const codings = given.codings ?? compressor.codings;
  if (codings.length === 0 || codings.some((coding) => !CODINGS.includes(coding) || !compressor.codings.includes(coding))) {
    throw new RangeError(
      `The compression option codings must name one or more of the codings of the compressor (${compressor.codings.join(", ")}), not ${JSON.stringify(codings)}`
    );
  }
  return { minBytes, codings: [...new Set(codings)], compressor };
}

/** A q value of RFC 9110: 0 to 1, with three decimals at most. */
const Q_VALUE = /^q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/;

/**
 * This function gives the q value of each coding of an `Accept-Encoding` header, by its lower-case
 * name. A coding without a weight has the q value 1. A coding with a weight that is not valid has
 * the q value 0, so the server does not send it. `x-gzip` is the same coding as `gzip`.
 */
function qValuesOf(header: string | readonly string[] | undefined): Map<string, number> {
  const q = new Map<string, number>();
  const text = typeof header === "string" ? header : header === undefined ? "" : header.join(",");
  for (const part of text.split(",")) {
    const [rawName = "", ...params] = part.split(";").map((piece) => piece.trim().toLowerCase());
    if (rawName === "") continue;
    const name = rawName === "x-gzip" ? "gzip" : rawName;
    let weight = 1;
    for (const param of params) {
      const compact = param.replace(/\s+/g, "");
      if (!compact.startsWith("q=")) continue;
      const match = Q_VALUE.exec(compact);
      weight = match ? Number(match[1]) : 0;
    }
    // A coding that the header names two times keeps its larger weight
    q.set(name, Math.max(q.get(name) ?? 0, weight));
  }
  return q;
}

/**
 * This function gives the coding of an answer from the `Accept-Encoding` header of its request,
 * or null when the request accepts none of `codings`. The coding with the largest q value wins.
 * When two codings have the same q value, the first coding of `codings` wins. A coding with
 * `q=0` is refused, and `*` gives its q value to each coding that the header does not name.
 *
 * @example
 * ```typescript
 * contentCodingOf("gzip, deflate, br"); // "br"
 * contentCodingOf("br;q=0, gzip"); // "gzip"
 * contentCodingOf(undefined); // null
 * ```
 */
export function contentCodingOf(header: string | readonly string[] | undefined, codings: readonly ContentCoding[] = CODINGS): ContentCoding | null {
  const q = qValuesOf(header);
  let best: ContentCoding | null = null;
  let bestQ = 0;
  for (const coding of codings) {
    const weight = q.get(coding) ?? q.get("*") ?? 0;
    if (weight > bestQ) {
      best = coding;
      bestQ = weight;
    }
  }
  return best;
}

/** The bucket bounds of the ratio: JSON compresses to 5 % to 30 % of its size, and identity is 1. */
const RATIO_BUCKETS = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75, 1];

/** The histogram of the ratio, for the meter provider that made it */
let ratioHistogram: { readonly provider: MeterProvider; readonly histogram: Histogram } | undefined;

/**
 * This function records the compression ratio of one JSON answer of `minBytes` or more. The
 * histogram comes again from the global meter provider when a program registers a new SDK.
 * `errorType` is the class of the error of a compression that failed.
 */
export function recordCompression(coding: ContentCoding | "identity", ratio: number, errorType?: string): void {
  const provider = metrics.getMeterProvider();
  if (ratioHistogram?.provider !== provider) {
    const histogram = provider.getMeter(TRACER_NAME).createHistogram(COMPRESSION_RATIO_METRIC, {
      description: "The bytes on the wire of a JSON answer divided by the bytes of its JSON",
      unit: "1",
      advice: { explicitBucketBoundaries: RATIO_BUCKETS },
    });
    ratioHistogram = { provider, histogram };
  }
  const attributes: Attributes = errorType === undefined ? { [CONTENT_CODING_ATTRIBUTE]: coding } : { [CONTENT_CODING_ATTRIBUTE]: coding, "error.type": errorType };
  ratioHistogram.histogram.record(ratio, attributes);
}
