/**
 * http.sse procedure
 *
 * Read a stream of server-sent events. The procedure sends a GET, or a POST with a body of JSON or
 * text, with `accept: text/event-stream`. An LLM API sends its answer to a POST as such a stream.
 * Each event is one item: its type, its data and the last event ID. The procedure does not
 * connect again after the end of the stream. To continue, a caller sends the last ID in
 * `lastEventId`. The stream can run without an end (roadmap R15).
 *
 * The call waits for the status of the response. A refused host, a failed connection, a status
 * outside 200 to 299 and another content type fail the call itself, before the first item.
 */

import { HttpError } from "../../errors.js";
import { DEFAULT_ITEM_BYTES, DEFAULT_SETTINGS, headerText, type Exchange, type HttpSettings } from "../../exchange.js";
import { sseEvents } from "../../parsers.js";
import type { ScopeContext } from "../../scope.js";
import { openStream } from "../../stream.js";
import type { HttpSseInput, HttpSseOutput } from "../../types.js";

/** This function refuses a response that is not an event stream. */
function checkType({ response }: Exchange): void {
  const type = headerText(response.headers["content-type"]) ?? "";
  if (type.toLowerCase().startsWith("text/event-stream")) return;
  throw new HttpError("BAD_CONTENT_TYPE", `http.sse: the content type of the response is ${JSON.stringify(type)}, not text/event-stream`, response.statusCode);
}

/**
 * Read a stream of server-sent events
 */
export async function httpSse(input: HttpSseInput, ctx: ScopeContext = {}, settings: HttpSettings = DEFAULT_SETTINGS): Promise<AsyncGenerator<HttpSseOutput, void, undefined>> {
  const headers: Record<string, string> = { accept: "text/event-stream", "cache-control": "no-cache" };
  if (input.lastEventId !== undefined) headers["last-event-id"] = input.lastEventId;
  return openStream(input, ctx, settings, {
    path: ["http", "sse"],
    headers,
    check: checkType,
    parse: (chunks) => sseEvents(chunks, input.maxEventBytes ?? DEFAULT_ITEM_BYTES, "http.sse"),
  });
}
