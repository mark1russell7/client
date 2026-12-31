/**
 * The routes of a client: `route()` and `routeStream()` (`client.ts`). A route resolves its leaves
 * against the registry, runs them as one batch, and builds the mirrored response. The client loads
 * this module at its first route.
 */

import { errorMessage } from "@mark1russell7/text";
import { InvocationError } from "../procedures/invoke.js";
import type { ProcedureRegistry } from "../procedures/registry.js";
import type { ProcedurePath } from "../procedures/types.js";
import { BatchExecutor, type ExecutionContext } from "./batch-executor.js";
import { buildResponse, toMiddlewareContext } from "./call-types.js";
import type { CallRequest, CallResponse, ProcedureCallResult, Route, StreamingCallResponse } from "./call-types.js";
import { isHandlerConfig, isStreamConfig, type HandlerCallback, type OutputConfig } from "./consumption.js";
import { RouteResolver, type ResolvedRoute, type RouteResolutionResult } from "./route-resolver.js";
import { ClientError } from "./types.js";

/** The parts of a client that its routes use. */
export interface RouteHost {
  /**
   * This function gives the metadata of each call of a route: the metadata and the context of the
   * client, with the middleware keys of the request on top. No internal key goes in: a handler sees
   * the metadata as `ctx.metadata` (deep dive CORE-10, CORE-14).
   */
  metadata(overrides: object): Record<string, unknown>;
  /** The output items of a leaf: from the local handler, or from the transport. */
  items(resolved: ResolvedRoute, context: ExecutionContext): AsyncGenerator<unknown, void, undefined>;
  /** This function calls the procedure that a handler callback names. */
  exec(path: ProcedurePath, input: unknown): Promise<unknown>;
}

/** Each element of each array item: the stream form of an `outputMode: "batch"` procedure. */
async function* batchElements(items: AsyncIterable<unknown>): AsyncGenerator<unknown, void, undefined> {
  for await (const item of items) {
    if (Array.isArray(item)) {
      yield* item;
    } else {
      yield item;
    }
  }
}

/**
 * The items of a source, with up to `size` items read ahead of the reader. With size 0, the
 * source runs only when the reader reads (the source itself is returned).
 */
function readAhead<T>(source: AsyncIterable<T>, size: number): AsyncIterable<T> {
  if (size <= 0) return source;
  return (async function* () {
    const iterator = source[Symbol.asyncIterator]();
    const buffer: Array<Promise<IteratorResult<T>>> = [];
    let ended = false;
    const pull = (): void => {
      while (!ended && buffer.length < size + 1) {
        const next = iterator.next();
        buffer.push(next);
        // The handler marks the end, and keeps a failure from being unhandled until it is read
        next.then(
          (result) => {
            if (result.done) ended = true;
          },
          () => {
            ended = true;
          }
        );
      }
    };
    let finished = false;
    try {
      // Before each read: the item for the reader, and `size` items ahead
      for (pull(); buffer.length > 0; pull()) {
        const result = await buffer.shift()!;
        if (result.done) break;
        yield result.value;
      }
      finished = true;
    } finally {
      if (!finished) await iterator.return?.();
    }
  })();
}

/**
 * The results of a route that did not resolve: an error for each leaf that failed, and
 * `SKIPPED` for every other leaf, also the leaves after a validation error. (Before, the leaves
 * after a validation error were missing: deep dive CORE-14.)
 */
function resolutionFailure(resolution: RouteResolutionResult): Array<[ProcedurePath, ProcedureCallResult]> {
  const skipped = (path: ProcedurePath): ProcedureCallResult => ({
    success: false,
    error: { code: "SKIPPED", message: "Skipped due to other route errors", retryable: false, path },
  });
  const results: Array<[ProcedurePath, ProcedureCallResult]> = resolution.errors.map((error) => [
    error.path,
    {
      success: false,
      error: {
        code: error.type === "not_found" ? "NOT_FOUND" : "VALIDATION_ERROR",
        message: error.message,
        retryable: false,
        path: error.path,
      },
    },
  ]);
  for (const resolved of resolution.resolved) results.push([resolved.path, skipped(resolved.path)]);
  for (const path of resolution.skipped) results.push([path, skipped(path)]);
  return results;
}

/** The sponge mode: the last item, or `accumulate` of all items. */
async function sponge(items: AsyncIterable<unknown>, config: OutputConfig, path: ProcedurePath): Promise<unknown> {
  const accumulate = "type" in config && config.type === "sponge" ? config.accumulate : undefined;
  const all: unknown[] = [];
  let last: { value: unknown } | undefined;
  for await (const item of items) {
    last = { value: item };
    if (accumulate) all.push(item);
  }
  if (!last) {
    throw new InvocationError("NO_OUTPUT", `Procedure gave no output: ${path.join(".")}`, path);
  }
  return accumulate ? accumulate(all.slice(0, -1), last.value) : last.value;
}

/** The routes of one client. */
export class RouteRunner {
  private readonly host: RouteHost;
  private readonly executor: BatchExecutor;
  private resolver: { readonly registry: ProcedureRegistry; readonly resolver: RouteResolver } | undefined;

  constructor(host: RouteHost) {
    this.host = host;
    this.executor = new BatchExecutor(this.executeProcedure.bind(this));
  }

  /** This method runs a route and gives its complete response. */
  async run<TRoute extends Route>(registry: ProcedureRegistry, request: CallRequest<TRoute>): Promise<CallResponse<TRoute>> {
    const resolution = this.resolve(registry, request.route);
    if (!resolution.success) return buildResponse<TRoute>(resolutionFailure(resolution));
    const context = this.contextOf(request, resolution.resolved.length);
    const result = await this.executor.executeBatch<TRoute>(resolution.resolved, context, request.batch ?? { strategy: "all" });
    return result.response;
  }

  /** This method starts the stream of a route. */
  stream<TRoute extends Route>(registry: ProcedureRegistry, request: CallRequest<TRoute>): StreamingCallResponse<TRoute> {
    const resolution = this.resolve(registry, request.route);
    if (!resolution.success) {
      const errorResults = resolutionFailure(resolution);
      return {
        results: (async function* () {
          for (const [path, result] of errorResults) yield { path, result };
        })(),
        complete: Promise.resolve(buildResponse<TRoute>(errorResults)),
      };
    }
    const context = this.contextOf(request, resolution.resolved.length);
    return this.executor.getStreamingResponse<TRoute>(resolution.resolved, context, request.batch ?? { strategy: "stream" });
  }

  /** This method resolves a route. The resolver stays for the next route, while the registry of the client is the same. */
  private resolve(registry: ProcedureRegistry, route: Route): RouteResolutionResult {
    if (this.resolver?.registry !== registry) this.resolver = { registry, resolver: new RouteResolver(registry) };
    return this.resolver.resolver.resolve(route);
  }

  /** The context of each call of a request. */
  private contextOf<TRoute extends Route>(request: CallRequest<TRoute>, fanOut: number): ExecutionContext {
    const context: ExecutionContext = { fanOut, metadata: this.host.metadata(toMiddlewareContext(request.middlewares)) };
    // The signal is set only when the request has one (exactOptionalPropertyTypes)
    if (request.signal) context.signal = request.signal;
    return context;
  }

  /**
   * Execute a single procedure call.
   *
   * The `out` config of the route leaf chooses the result (BUGS-2026-07 H8):
   * - sponge (the default): the value, or the last item of a stream (or `accumulate` of all items);
   * - stream: `data` is an AsyncIterable of the items. The procedure starts when the reader reads.
   *   With `bufferSize`, that many items are read ahead of the reader;
   * - handlers: `progress` gets each item but the last, `complete` gets the last, `error` gets the error.
   *
   * A procedure with `outputMode: "batch"` returns an array: sponge gives the array, and stream
   * gives each element.
   */
  private async executeProcedure(
    resolved: ResolvedRoute,
    context: ExecutionContext
  ): Promise<ProcedureCallResult> {
    const { path, outputConfig } = resolved;

    try {
      const items = this.host.items(resolved, context);
      if (isStreamConfig(outputConfig)) {
        const elements = resolved.procedure.outputMode === "batch" ? batchElements(items) : items;
        return { success: true, data: readAhead(elements, outputConfig.bufferSize ?? 0) };
      }
      if (isHandlerConfig(outputConfig)) {
        return { success: true, data: await this.consumeWithHandlers(items, outputConfig, path) };
      }
      return { success: true, data: await sponge(items, outputConfig, path) };
    } catch (error) {
      return {
        success: false,
        error: {
          code: error instanceof ClientError || error instanceof InvocationError ? error.code : "EXECUTION_ERROR",
          message: errorMessage(error),
          retryable: error instanceof ClientError ? error.retryable : false,
          path,
        },
      };
    }
  }

  /** The handlers mode: `progress` for each item but the last, then `complete`, or `error`. */
  private async consumeWithHandlers(
    items: AsyncIterable<unknown>,
    config: { progress?: HandlerCallback; complete?: HandlerCallback; error?: HandlerCallback<Error> },
    path: ProcedurePath
  ): Promise<unknown> {
    let previous: { value: unknown } | undefined;
    try {
      for await (const item of items) {
        if (previous) await this.deliver(config.progress, previous.value);
        previous = { value: item };
      }
    } catch (error) {
      await this.deliver(config.error, error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
    if (!previous) {
      throw new InvocationError("NO_OUTPUT", `Procedure gave no output: ${path.join(".")}`, path);
    }
    await this.deliver(config.complete, previous.value);
    return previous.value;
  }

  /** A handler callback gets the data: a function, or a procedure path (the data is its input). */
  private async deliver<T>(callback: HandlerCallback<T> | undefined, data: T): Promise<void> {
    if (callback === undefined) return;
    if (Array.isArray(callback)) {
      await this.host.exec(callback, data);
      return;
    }
    await callback(data);
  }
}
