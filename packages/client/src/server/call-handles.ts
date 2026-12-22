/**
 * The handle scope of one call. A face without a session (an HTTP request, a command of a CLI)
 * gives each call a scope of its own, and the scope ends with the call. Thus a program can open an
 * object, use it and end in one call, and no object stays open after the response.
 */

import { HandleScope, type HandleCloseFailure, type HandleScopeOptions } from "../procedures/handles.js";
import { writeLog, type Logger } from "../logger.js";
import type { RequestHandler, ServerRequest, ServerResponse } from "./types.js";

/** The options of `handleInCallScope()`. */
export interface CallScopeOptions {
  /** The options of the scope of each call. The lifetime is always `"call"`. */
  readonly handles?: Omit<HandleScopeOptions, "lifetime"> | undefined;
  /** The name of the face, for the log records. */
  readonly transport: string;
  /** The logger of the objects that did not close. The default is the logger of the handler. */
  readonly logger?: Logger | undefined;
}

/**
 * This function gives the items of a stream, and calls `end` when the stream ends: after the last
 * item, after an error, or after a `return()` of the reader. The `return()` calls `end` also
 * before the first item, where a generator does not run its `finally` block.
 */
function withEnd(items: AsyncIterable<unknown>, end: () => Promise<void>): AsyncIterable<unknown> {
  return {
    [Symbol.asyncIterator](): AsyncIterator<unknown> {
      const iterator = items[Symbol.asyncIterator]();
      return {
        async next() {
          let result: IteratorResult<unknown>;
          try {
            result = await iterator.next();
          } catch (error) {
            await end();
            throw error;
          }
          if (result.done) await end();
          return result;
        },
        async return(value?: unknown) {
          try {
            await iterator.return?.();
          } finally {
            await end();
          }
          return { done: true, value };
        },
      };
    },
  };
}

/**
 * This function handles a request with a handle scope of its own (`request.handles`). The scope ends
 * before the caller gets a value or an error, and at the end of a stream. An object that does
 * not close gives a log record with the level `error`, and the response does not change.
 */
export async function handleInCallScope(handler: RequestHandler, request: ServerRequest, options: CallScopeOptions): Promise<ServerResponse> {
  const scope = new HandleScope({ ...options.handles, lifetime: "call" });
  const logger = options.logger ?? handler.logger;
  const report = (failure: HandleCloseFailure): void => {
    writeLog(
      logger,
      "error",
      "A handle did not close",
      { transport: options.transport, requestId: request.id, handle: failure.handle, kind: failure.kind, error: failure.error },
      `[${options.transport}] The handle ${failure.handle} (${failure.kind}) did not close:`,
      failure.error,
    );
  };
  const end = async (): Promise<void> => {
    if (scope.ended) return;
    for (const failure of (await scope.end()).failed) report(failure);
  };
  request.handles = scope;
  let response: ServerResponse;
  try {
    response = await handler.handle(request);
  } catch (error) {
    await end();
    throw error;
  }
  if (response.stream) return { ...response, stream: withEnd(response.stream, end) };
  await end();
  return response;
}
