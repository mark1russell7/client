/**
 * The open response of a stream procedure (`http.ndjson`, `http.sse`): the exchange, the check of the status, the time limits
 * and the close of the connection. Each procedure gives only its headers, its check and its parser.
 *
 * The call waits for the status of the response. A refused host, a failed connection and a status
 * outside 200 to 299 fail the call itself, before the first item.
 */

import type { ProcedurePath } from "@procedures/client";
import { checkEncoding, exchange, isOk, prepareStream, statusError, touching, type Exchange, type HttpSettings, type StreamRequestParts } from "./exchange.js";
import { CallScope, type ScopeContext } from "./scope.js";

/** The parts of a stream procedure that are its own. */
export interface StreamReader<T> {
  readonly path: ProcedurePath;
  /** The headers of the request. A header of the input replaces them. */
  readonly headers: Record<string, string>;
  /** This function throws for a response that the procedure cannot read. The status of the response is good. */
  readonly check?: ((opened: Exchange) => void) | undefined;
  /** This function gives the items of the chunks of the body. */
  readonly parse: (chunks: AsyncIterable<Uint8Array | string>, opened: Exchange) => AsyncIterable<T>;
}

/** The input of a stream procedure: the request and the time limits. */
export interface StreamInput extends StreamRequestParts {
  readonly timeoutMs?: number | undefined;
  readonly idleTimeoutMs?: number | undefined;
}

/** This function sends the request of a stream procedure, and gives its items after the status. The end of the items closes the connection. */
export async function openStream<T>(input: StreamInput, ctx: ScopeContext, settings: HttpSettings, reader: StreamReader<T>): Promise<AsyncGenerator<T, void, undefined>> {
  const { path } = reader;
  const prepared = prepareStream(input, path, settings, reader.headers);
  const scope = new CallScope(path, ctx, { timeoutMs: input.timeoutMs, idleTimeoutMs: input.idleTimeoutMs });
  let opened: Exchange | undefined;
  try {
    opened = await exchange(prepared, settings.policy, scope);
    if (!isOk(opened.response.statusCode ?? 0)) throw await statusError(opened, scope);
    checkEncoding(opened, path);
    reader.check?.(opened);
  } catch (error) {
    opened?.close();
    scope.dispose();
    throw scope.translate(error);
  }
  // The idle time starts again when the reader asks for the first item
  scope.pause();
  return itemsOf(opened, scope, reader);
}

/** The items of an open response. The end of the generator closes the connection, also when the reader never asks for an item. */
function itemsOf<T>(opened: Exchange, scope: CallScope, reader: StreamReader<T>): AsyncGenerator<T, void, undefined> {
  const close = (): void => {
    opened.body.destroy();
    opened.close();
    scope.dispose();
  };
  let started = false;
  const items = (async function* (): AsyncGenerator<T, void, undefined> {
    started = true;
    try {
      scope.touch();
      for await (const item of reader.parse(touching(opened, scope), opened)) {
        // The idle time does not run while the reader holds the item
        scope.pause();
        yield item;
        scope.touch();
      }
    } catch (error) {
      throw scope.translate(error);
    } finally {
      close();
    }
  })();
  // A generator that did not start ignores its finally block
  const end = items.return.bind(items);
  items.return = (value) => {
    if (!started) close();
    return end(value);
  };
  return items;
}
