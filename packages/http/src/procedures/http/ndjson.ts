/**
 * http.ndjson procedure
 *
 * Read an NDJSON response as a stream of parsed lines. The procedure sends a GET, or a POST with a
 * body of JSON or text. Each line that is not blank is one item: its JSON value. The stream can
 * run without an end, so the procedure declares an unbounded stream (roadmap R15). When the reader
 * stops, the connection closes.
 *
 * The call waits for the status of the response. A refused host, a failed connection and a status
 * outside 200 to 299 fail the call itself, before the first item.
 */

import { HttpError } from "../../errors.js";
import { DEFAULT_ITEM_BYTES, DEFAULT_SETTINGS, excerpt, type HttpSettings } from "../../exchange.js";
import { ndjsonLines } from "../../parsers.js";
import type { ScopeContext } from "../../scope.js";
import { openStream } from "../../stream.js";
import type { HttpNdjsonInput, HttpNdjsonOutput } from "../../types.js";

/** The JSON value of each line. */
async function* valuesOf(chunks: AsyncIterable<Uint8Array | string>, maxLineBytes: number, status: number | undefined): AsyncGenerator<HttpNdjsonOutput, void, undefined> {
  for await (const line of ndjsonLines(chunks, maxLineBytes, "http.ndjson")) {
    let value: unknown;
    try {
      value = JSON.parse(line.text) as unknown;
    } catch {
      throw new HttpError("BAD_JSON", `http.ndjson: line ${line.line} is not JSON: ${excerpt(line.text, 80)}`, status);
    }
    yield value;
  }
}

/**
 * Read an NDJSON response as a stream of parsed lines
 */
export async function httpNdjson(input: HttpNdjsonInput, ctx: ScopeContext = {}, settings: HttpSettings = DEFAULT_SETTINGS): Promise<AsyncGenerator<HttpNdjsonOutput, void, undefined>> {
  return openStream(input, ctx, settings, {
    path: ["http", "ndjson"],
    headers: { accept: "application/x-ndjson, application/jsonl;q=0.9, application/json;q=0.8" },
    parse: (chunks, opened) => valuesOf(chunks, input.maxLineBytes ?? DEFAULT_ITEM_BYTES, opened.response.statusCode),
  });
}
