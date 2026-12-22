/**
 * The compression of the JSON answers of `procedureHandler` (HTTP content coding, RFC 9110).
 *
 * A JSON answer of `minBytes` or more goes compressed with `br` or `gzip` when the `Accept-Encoding`
 * header of the request accepts one of them. The answer then has `Content-Encoding`, the length of
 * the compressed body in `Content-Length`, and `Vary: Accept-Encoding`. The compression operates on the
 * thread pool of libuv (the callback API of `node:zlib`), so a large body does not stop the event
 * loop. An NDJSON stream does not go through this module: each line must arrive at once.
 */

/** The range of the brotli quality (RFC 7932), the same numbers as in the constants of `node:zlib`. */
const BROTLI_QUALITY = { low: 0, high: 11 } as const;

/** A content coding that the handler can send. */
export type ContentCoding = "br" | "gzip";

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
   * @default ["br", "gzip"]
   */
  readonly codings?: readonly ContentCoding[] | undefined;
  /**
   * The quality of Brotli, from 0 to 11. A low quality is fast, as an answer of each request needs.
   * @default 4
   */
  readonly brotliQuality?: number | undefined;
  /**
   * The level of gzip, from 1 to 9.
   * @default 6
   */
  readonly gzipLevel?: number | undefined;
}

/** The compression settings with their defaults. */
export interface CompressionPolicy {
  readonly minBytes: number;
  readonly codings: readonly ContentCoding[];
  readonly brotliQuality: number;
  readonly gzipLevel: number;
}

/** The smallest JSON body that goes compressed by default, in bytes. */
export const COMPRESSION_MIN_BYTES = 1024;

const CODINGS: readonly ContentCoding[] = ["br", "gzip"];

function integerIn(name: string, value: number | undefined, min: number, max: number, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`The compression option ${name} must be an integer from ${min} to ${max}, not ${String(value)}`);
  }
  return value;
}

/**
 * This function gives the compression policy of the option `compression`, or undefined when the
 * compression is off. A value that is not valid throws a `RangeError` at once, not at the first answer.
 */
export function compressionPolicyOf(option: boolean | CompressionOptions | undefined): CompressionPolicy | undefined {
  if (option === false) return undefined;
  const given: CompressionOptions = option === true || option === undefined ? {} : option;
  const minBytes = given.minBytes ?? COMPRESSION_MIN_BYTES;
  if (typeof minBytes !== "number" || !Number.isFinite(minBytes) || minBytes < 0) {
    throw new RangeError(`The compression option minBytes must be a number of 0 or more, not ${String(minBytes)}`);
  }
  const codings = given.codings ?? CODINGS;
  if (codings.length === 0 || codings.some((coding) => !CODINGS.includes(coding))) {
    throw new RangeError(`The compression option codings must name one or more of br and gzip, not ${JSON.stringify(codings)}`);
  }
  return {
    minBytes,
    codings: [...new Set(codings)],
    brotliQuality: integerIn("brotliQuality", given.brotliQuality, BROTLI_QUALITY.low, BROTLI_QUALITY.high, 4),
    gzipLevel: integerIn("gzipLevel", given.gzipLevel, 1, 9, 6),
  };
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

/**
 * This function compresses a body with a coding. The work operates on the thread pool of libuv, so the
 * event loop continues while a large body is compressed.
 */
export async function compressBody(body: Buffer, coding: ContentCoding, policy: Pick<CompressionPolicy, "brotliQuality" | "gzipLevel">): Promise<Buffer> {
  // The import is at the call: the module of the handler then loads no Node module (CLI-3)
  const { brotliCompress, constants, gzip } = await import("node:zlib");
  return new Promise<Buffer>((resolve, reject) => {
    const done = (error: Error | null, out: Buffer): void => (error ? reject(error) : resolve(out));
    if (coding === "br") {
      brotliCompress(
        body,
        {
          params: {
            [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
            [constants.BROTLI_PARAM_QUALITY]: policy.brotliQuality,
            [constants.BROTLI_PARAM_SIZE_HINT]: body.length,
          },
        },
        done
      );
    } else {
      gzip(body, { level: policy.gzipLevel }, done);
    }
  });
}
