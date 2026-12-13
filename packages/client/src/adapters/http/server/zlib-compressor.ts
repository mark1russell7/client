/**
 * The compressor of `node:zlib` for the JSON answers of `procedureHandler`: `br` and `gzip`.
 *
 * The compression uses the callback API of `node:zlib`, so it operates on the thread pool of
 * libuv. Thus the event loop continues while a large body is compressed. The handler of
 * `handler.ts` loads no Node module (CLI-3): `procedureHandler` of `@procedures/client/node`
 * gives it this compressor.
 */

import { brotliCompress, constants, gzip } from "node:zlib";
import type { Compressor, ContentCoding } from "./compression.js";

/** The options of `zlibCompressor`. */
export interface ZlibCompressorOptions {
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

function integerIn(name: string, value: number | undefined, min: number, max: number, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`The compressor option ${name} must be an integer from ${min} to ${max}, not ${String(value)}`);
  }
  return value;
}

/**
 * This function makes the compressor of `node:zlib`. A value that is not valid throws a
 * `RangeError` at once.
 *
 * @example
 * ```typescript
 * const procedures = procedureHandler(server, { compression: { compressor: zlibCompressor({ brotliQuality: 5 }) } });
 * ```
 */
export function zlibCompressor(options: ZlibCompressorOptions = {}): Compressor {
  const brotliQuality = integerIn("brotliQuality", options.brotliQuality, constants.BROTLI_MIN_QUALITY, constants.BROTLI_MAX_QUALITY, 4);
  const gzipLevel = integerIn("gzipLevel", options.gzipLevel, 1, 9, 6);
  return {
    codings: ["br", "gzip"],
    compress(body: Uint8Array, coding: ContentCoding): Promise<Uint8Array> {
      return new Promise<Uint8Array>((resolve, reject) => {
        const done = (error: Error | null, out: Buffer): void => (error ? reject(error) : resolve(out));
        if (coding === "br") {
          brotliCompress(
            body,
            {
              params: {
                [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
                [constants.BROTLI_PARAM_QUALITY]: brotliQuality,
                [constants.BROTLI_PARAM_SIZE_HINT]: body.byteLength,
              },
            },
            done
          );
        } else if (coding === "gzip") {
          gzip(body, { level: gzipLevel }, done);
        } else {
          reject(new RangeError(`The compressor of node:zlib makes br and gzip, not ${String(coding)}`));
        }
      });
    },
  };
}
