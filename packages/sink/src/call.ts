/**
 * One query of the sink through a given fetch: the request of `sinkRequest`, then the extractor `readSinkAnswer`.
 * The default fetch is `createHostFetch()` of `@procedures/http`, with only the loopback addresses of the sink.
 */

import { createHostFetch, isHostNotAllowed } from "@procedures/http";
import { readSinkAnswer, sinkRequest, type SinkAnswers, type SinkQuery, type SinkRoute, type SinkWindow } from "./api.js";
import { DEFAULT_SINK_URL, type SinkWindowInput } from "./types.js";

/** The part of `fetch` that the procedures use. `createHostFetch()` of `@procedures/http` fits this type. */
export type SinkFetch = (
  url: string,
  init: { readonly headers: Readonly<Record<string, string>>; readonly signal: AbortSignal },
) => Promise<{ readonly status: number; text(): Promise<string> }>;

/** The hosts of the default fetch: the sink on the loopback addresses of this computer, at its port 4328 */
export const SINK_HOSTS: readonly string[] = ["127.0.0.1:4328", "localhost:4328", "[::1]:4328"];

/**
 * This function gives the default fetch of the procedures. The host policy of `@procedures/http` lets it reach only
 * `SINK_HOSTS`, and no public host. Thus the input `baseUrl` cannot send a request to another server.
 */
export function defaultSinkFetch(): SinkFetch {
  return createHostFetch({ allow: SINK_HOSTS, publicHosts: false });
}

/** The context of a handler: the fetch of the host and the signal of the call */
export interface SinkContext {
  readonly fetch: SinkFetch;
  readonly signal?: AbortSignal | undefined;
}

/** This function gives the window of the input of a window procedure. */
export function windowOf(input: SinkWindowInput): SinkWindow {
  return { since: input.since, until: input.until, limit: input.limit, service: input.service };
}

/** The settings of one query: the base URL, the time limit and the signal of the caller */
export interface SinkCallOptions {
  readonly baseUrl?: string | undefined;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal | undefined;
}

/**
 * This function sends one query to the sink and reads its answer. The builder examines the input before the
 * request. A refusal of the host policy keeps its code and its reason.
 */
export async function querySink<R extends SinkRoute>(
  fetch: SinkFetch,
  query: SinkQuery & { readonly route: R },
  options: SinkCallOptions,
): Promise<SinkAnswers[R]> {
  const baseUrl = options.baseUrl ?? DEFAULT_SINK_URL;
  const request = sinkRequest(query, baseUrl);
  const signals = [AbortSignal.timeout(options.timeoutMs), ...(options.signal ? [options.signal] : [])];
  let status: number;
  let text: string;
  try {
    const response = await fetch(request.url, { headers: request.headers, signal: AbortSignal.any(signals) });
    status = response.status;
    text = await response.text();
  } catch (error) {
    if (isHostNotAllowed(error)) throw error;
    const reason = (error as { name?: string }).name === "TimeoutError" ? `no answer in ${options.timeoutMs} ms` : "the request failed";
    throw new Error(`The sink at ${baseUrl} did not answer: ${reason}. Is the sink started?`, { cause: error });
  }
  return readSinkAnswer(query.route, status, text);
}
