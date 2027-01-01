/**
 * HTTP Client Transport Implementation
 *
 * Converts universal client protocol to HTTP requests using
 * shared utilities and injectable strategies.
 */

import type {
  Transport,
  Message,
  ResponseItem,
  ServerAddress,
} from "../../../client/types.js";
import { serverAddressOf } from "../../../tracing/otel.js";

import type { HttpTransportOptions } from "./types.js";
import { DELIVERY_METADATA_KEY, RETRY_AFTER_METADATA_KEY, capacityFieldsOf, isNotSentError } from "../../../client/middleware/items.js";
import { StreamSequence, streamItemMetadata } from "../../sequence.js";
import { HttpBatcher } from "./batch.js";

/**
 * The wait that an error response asks for, in milliseconds: `retryAfterMs` of the body of the
 * server transport, or else the Retry-After header (seconds, or an HTTP date).
 */
function retryAfterMsOf(header: string | null, body: unknown): number | undefined {
  const fromBody = (body as { retryAfterMs?: unknown } | null | undefined)?.retryAfterMs;
  if (typeof fromBody === "number" && Number.isFinite(fromBody) && fromBody >= 0) return fromBody;
  if (header === null || header.trim() === "") return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

/** The media type of a stream response: one JSON value on each line. */
const NDJSON = "application/x-ndjson";

import {
  HTTP,
  HTTPMethod,
  HTTPStatus,
  HTTPHeaders,
  type UrlStrategy,
  type HttpMethodStrategy,
  type HeaderConverter,
  defaultUrlPattern,
  postOnlyStrategy,
  createDefaultHeaderConverter,
  isSuccessStatus,
  createHTTPStatusError,
  createAbortError,
  createErrorFromException,
} from "../shared/index.js";
import { optionalMs } from "../../../duration.js";
import { realClock } from "../../../clock.js";
import { PRIVATE_MESSAGE_METADATA_KEY } from "../../../private-message.js";
import { PROTOCOL_HEADER, PROTOCOL_VERSION, foldedErrorCode } from "../../../protocol.js";

/**
 * HTTP Client Transport
 *
 * Simplified, protocol-focused transport that uses:
 * - Shared status code utilities
 * - Injectable header converter
 * - Injectable URL/method strategies
 * - Type-safe error handling
 *
 * Cross-cutting concerns (auth, tracing, timeout) are handled by middleware.
 *
 * @example
 * ```typescript
 * const transport = new HttpTransport({
 *   baseUrl: "https://api.example.com",
 *   urlStrategy: defaultUrlPattern.format,
 *   httpMethodStrategy: restfulHttpMethodStrategy,
 *   headerConverter: createDefaultHeaderConverter(),
 * });
 *
 * const client = new Client({ transport });
 * ```
 */
export class HttpTransport implements Transport {
  readonly name: typeof HTTP = HTTP;
  /** The host and the port of the base URL, or undefined for a relative base URL */
  readonly serverAddress: ServerAddress | undefined;

  private readonly baseUrl: string;
  private readonly urlStrategy: UrlStrategy;
  private readonly httpMethodStrategy: HttpMethodStrategy;
  private readonly headerConverter: HeaderConverter;
  private readonly defaultHeaders: Record<string, string>;
  private readonly timeout: number | undefined;
  /** The more options of each fetch call: the credentials mode and the others (CLI-18) */
  private readonly requestInit: Omit<RequestInit, "method" | "headers" | "body" | "signal">;
  /** The fetch function, or undefined for the global fetch at the time of each call */
  private readonly fetchFn: typeof fetch | undefined;

  constructor(options: HttpTransportOptions) {
    this.baseUrl = options.baseUrl;
    this.serverAddress = serverAddressOf(options.baseUrl);
    this.urlStrategy = options.urlStrategy || defaultUrlPattern.format;
    this.httpMethodStrategy =
      options.httpMethodStrategy || postOnlyStrategy;
    this.headerConverter =
      options.headerConverter || createDefaultHeaderConverter();
    this.defaultHeaders = options.defaultHeaders || {};
    this.timeout = optionalMs(options.timeout, "timeout");
    this.requestInit = {
      ...options.requestInit,
      ...(options.credentials !== undefined ? { credentials: options.credentials } : {}),
    };
    this.fetchFn = options.fetch;
    const batch = options.batch === true ? {} : options.batch || undefined;
    this.batcher = batch
      ? new HttpBatcher(
          {
            url: batch.url ?? this.baseUrl,
            timeoutMs: this.timeout,
            fetch: (url, init) => (this.fetchFn ?? fetch)(url, init),
            init: () => ({ headers: this.defaultHeaders, init: this.requestInit }),
            headersOf: (metadata) => this.headerConverter.metadataToHeaders(metadata),
            metadataOf: (headers) => this.headerConverter.headersToMetadata(headers),
            statusOf: (status, body) => this.httpStatusToUniversal(status as HTTPStatus, body),
            bodyOf: (response) => this.parseResponseBody(response),
            sendOne: <TRes>(message: Message) => this.sendOne<unknown, TRes>(message),
          },
          batch
        )
      : undefined;
  }

  /** The batches of the calls (CLI-32), or undefined without the option `batch` */
  private readonly batcher: HttpBatcher | undefined;

  /**
   * Send HTTP request and yield its response: one item, or the items of an NDJSON stream.
   *
   * The `timeout` option covers the time to the first item. Before, it covered a whole NDJSON
   * stream, so a long stream always failed (deep dive TRN-7).
   *
   * With the option `batch`, the `POST` calls that start in the same turn of the event loop go in
   * one request (CLI-32). Each call still gets its own items.
   */
  send<TReq, TRes>(message: Message<TReq>): AsyncIterable<ResponseItem<TRes>> {
    if (this.batcher && this.httpMethodStrategy(message.method) === HTTPMethod.POST) return this.batcher.send<TRes>(message);
    return this.sendOne<TReq, TRes>(message);
  }

  /** The request of one call. */
  private async *sendOne<TReq, TRes>(
    message: Message<TReq>
  ): AsyncIterable<ResponseItem<TRes>> {
    // Convert Method → URL
    const url = this.urlStrategy(message.method, this.baseUrl);

    // Convert Method → HTTP method
    const httpMethod = this.httpMethodStrategy(message.method);

    // One controller for the request: the message's signal, the timeout and an early stop of
    // the reader all abort it
    const controller = new AbortController();
    const onAbort = (): void => controller.abort();
    if (message.signal?.aborted) controller.abort();
    message.signal?.addEventListener("abort", onAbort, { once: true });
    let timedOut = false;
    // The clock arms a time above 2147483647 ms in steps. Infinity sets no timer.
    let cancelTimer =
      this.timeout && Number.isFinite(this.timeout)
        ? realClock.after(this.timeout, () => {
            timedOut = true;
            controller.abort();
          })
        : undefined;
    const firstItem = (): void => {
      cancelTimer?.();
      cancelTimer = undefined;
    };
    let finished = false;

    try {
      // Convert Metadata → Headers (using injected converter). It can throw, for metadata
      // that is too large for a header.
      const metadataHeaders = this.headerConverter.metadataToHeaders(message.metadata);

      // Build fetch options
      const fetchOptions: RequestInit = {
        ...this.requestInit,
        method: httpMethod,
        headers: {
          [HTTPHeaders.CONTENT_TYPE]: "application/json",
          // A streaming procedure answers with NDJSON; other procedures with JSON
          Accept: `${NDJSON}, application/json`,
          // The protocol version of this client (roadmap R25)
          [PROTOCOL_HEADER]: String(PROTOCOL_VERSION),
          ...this.defaultHeaders,
          ...metadataHeaders,
        },
        signal: controller.signal,
      };

      // Only add body for non-GET requests. Every JSON value goes: before, a number, a string,
      // a boolean or null was not sent, and the server got {} (deep dive TRN-10).
      if (httpMethod !== HTTPMethod.GET && message.payload !== undefined) {
        fetchOptions.body = JSON.stringify(message.payload);
      }

      // Execute HTTP request
      const response = await (this.fetchFn ?? fetch)(url, fetchOptions);
      const metadata = this.headerConverter.headersToMetadata(response.headers);

      if (response.headers.get(HTTPHeaders.CONTENT_TYPE)?.includes(NDJSON) && response.body) {
        yield* this.readNdjson<TRes>(message.id, response.body, metadata, () => (finished = true), firstItem);
        return;
      }

      // Parse response body
      const responseBody = await this.parseResponseBody(response);
      firstItem();

      // Convert HTTP status → Universal Status (using shared utilities). An error body of the
      // server transport ({ error, code, retryable }) gives the real code and message: before,
      // the client kept only the HTTP status ("HTTP 500").
      const status = this.httpStatusToUniversal(response.status as HTTPStatus, responseBody);
      finished = true;
      if (status.type === "error") {
        const retryAfter = retryAfterMsOf(response.headers.get(HTTPHeaders.RETRY_AFTER), responseBody);
        if (retryAfter !== undefined) metadata[RETRY_AFTER_METADATA_KEY] = retryAfter;
        // The reason of a FORBIDDEN error (roadmap R25). An older server gave the reason in its
        // code (CLI-4): FORBIDDEN_ORIGIN gives FORBIDDEN with the reason origin-not-allowed.
        const body = responseBody as { reason?: unknown; code?: unknown } | null | undefined;
        const reason = typeof body?.reason === "string" ? body.reason : typeof body?.code === "string" ? foldedErrorCode(body.code).reason : undefined;
        if (reason !== undefined) metadata["reason"] = reason;
        // The current items of a VERSION_CONFLICT error (roadmap CLI-16)
        const conflicts = (responseBody as { conflicts?: unknown } | null | undefined)?.conflicts;
        if (Array.isArray(conflicts)) metadata["conflicts"] = conflicts;
        // The message holds data of the caller, so the span of the call does not get it
        if ((responseBody as { privateMessage?: unknown } | null | undefined)?.privateMessage === true) metadata[PRIVATE_MESSAGE_METADATA_KEY] = true;
        // The units and the capacity of a refusal for its size (roadmap CLI-122)
        Object.assign(metadata, capacityFieldsOf(responseBody));
      }

      // Yield single response item
      yield {
        id: message.id,
        status,
        payload: responseBody as TRes,
        metadata,
      };
    } catch (error) {
      finished = true;
      // Handle fetch errors using shared error utilities
      const code = (error as { code?: unknown } | undefined)?.code;
      const errorDetails = timedOut
        ? // The transport's own timeout: the server can have the request, so no retry
          { code: "TIMEOUT", message: `Request timed out after ${this.timeout}ms`, retryable: false }
        : code === "METADATA_TOO_LARGE" && error instanceof Error
          ? { code, message: error.message, retryable: false }
          : error instanceof Error
            ? this.categorizeError(error)
            : createErrorFromException(new Error("Unknown error"));

      yield {
        id: message.id,
        status: {
          type: "error",
          code: errorDetails.code,
          message: errorDetails.message,
          retryable: errorDetails.retryable,
        },
        payload: null as TRes,
        // A refused connection sent nothing. After a reset or a timeout, the server can have
        // the request, so only an idempotent call can go again (R1).
        metadata: { [DELIVERY_METADATA_KEY]: isNotSentError(error) ? "not-sent" : "indeterminate" },
      };
    } finally {
      cancelTimer?.();
      message.signal?.removeEventListener("abort", onAbort);
      // The reader stopped before the end of a stream: the server stops it
      if (!finished) controller.abort();
    }
  }

  /**
   * The items of an NDJSON stream response: `{"type":"item"}` lines, then `{"type":"done"}`,
   * or an `{"type":"error"}` line. A stream that ends without one of the last two is an error
   * that a retry can repair (the connection broke). An `item` or a `done` line whose `seq` is not
   * above the last one gives nothing. The item after a gap has `stream-gap` in its metadata.
   *
   * A blank line is a keep-alive line of the server. The reader skips it: it has no `seq`, so the
   * check sees no gap, and the `timeout` of the first item continues. Each item of the stream,
   * also its error item, has the metadata key `stream` with the value `true`
   * (`STREAM_ITEM_METADATA_KEY`).
   */
  private async *readNdjson<TRes>(
    id: string,
    body: ReadableStream<Uint8Array>,
    metadata: ResponseItem<TRes>["metadata"],
    onEnd: () => void,
    onFirstItem: () => void
  ): AsyncGenerator<ResponseItem<TRes>, void, undefined> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const order = new StreamSequence();
    let buffer = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline: number;
        while ((newline = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          // A keep-alive line of the server (WIRE-PROTOCOL.md)
          if (!line) continue;
          const frame = JSON.parse(line) as {
            type: string;
            seq?: unknown;
            payload?: unknown;
            error?: { code?: string; message?: string; retryable?: boolean; privateMessage?: boolean };
          };
          onFirstItem();
          // A duplicate or a late line: its item came before, or the delivery is at most once
          const gap = frame.type === "item" || frame.type === "done" ? order.next(frame.seq, id) : 0;
          if (gap < 0) continue;
          if (frame.type === "item") {
            yield { id, status: { type: "success", code: 200 }, payload: frame.payload as TRes, metadata: streamItemMetadata(metadata, gap) };
          } else if (frame.type === "done") {
            onEnd();
            return;
          } else if (frame.type === "error") {
            onEnd();
            yield {
              id,
              status: {
                type: "error",
                code: foldedErrorCode(frame.error?.code ?? "HANDLER_ERROR").code,
                message: frame.error?.message ?? "Unknown error",
                retryable: frame.error?.retryable ?? false,
              },
              payload: null as TRes,
              metadata: { ...streamItemMetadata(metadata, 0), ...(frame.error?.privateMessage === true ? { [PRIVATE_MESSAGE_METADATA_KEY]: true } : {}) },
            };
            return;
          }
        }
      }
      onEnd();
      yield {
        id,
        status: { type: "error", code: "STREAM_ENDED", message: "The stream ended without its end line", retryable: true },
        payload: null as TRes,
        metadata: { ...streamItemMetadata(metadata, 0), [DELIVERY_METADATA_KEY]: "indeterminate" },
      };
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * Convert HTTP status code → Universal Status (using shared utilities)
   */
  private httpStatusToUniversal(
    httpStatus: HTTPStatus,
    body?: unknown
  ): ResponseItem<unknown>["status"] {
    // Success (2xx)
    if (isSuccessStatus(httpStatus)) {
      return {
        type: "success",
        code: httpStatus,
      };
    }

    // Error (4xx, 5xx) - use shared error creation
    const errorDetails = createHTTPStatusError(httpStatus);
    const serverError =
      body !== null && typeof body === "object" ? (body as { error?: unknown; code?: unknown; retryable?: unknown }) : undefined;

    return {
      type: "error",
      // A code of an older server becomes its code of wire v1 (CLI-4): SERVER_STOPPED is UNAVAILABLE
      code: typeof serverError?.code === "string" ? foldedErrorCode(serverError.code).code : errorDetails.code,
      message: typeof serverError?.error === "string" ? serverError.error : errorDetails.message,
      retryable: typeof serverError?.retryable === "boolean" ? serverError.retryable : errorDetails.retryable,
    };
  }


  /**
   * Categorize error from exception (using shared utilities)
   */
  private categorizeError(error: Error) {
    // Check for abort
    if (error.name === "AbortError") {
      return createAbortError();
    }

    // Use shared error categorization
    return createErrorFromException(error);
  }

  /**
   * Parse response body (handles JSON and text)
   */
  private async parseResponseBody(response: Response): Promise<unknown> {
    const contentType = response.headers.get(HTTPHeaders.CONTENT_TYPE);

    // A Response body can only be consumed once. The previous code called response.json() and,
    // on failure, response.text() — which throws "Body is unusable" because json() already read
    // it, masking the real error. Read as text once, then parse. See BUGS-2026-07.md (M6).
    const text = await response.text();

    // No body (204, a procedure that returned nothing): no result. Before, the result was ""
    // (deep dive TRN-10).
    if (text === "") {
      return undefined;
    }

    if (contentType?.includes("application/json")) {
      try {
        return JSON.parse(text);
      } catch {
        // Not valid JSON despite the content-type — fall back to the raw text.
        return text;
      }
    }

    return text;
  }

  /**
   * Close transport (no-op for HTTP)
   */
  async close(): Promise<void> {
    // HTTP connections are managed by fetch, nothing to close
  }
}
